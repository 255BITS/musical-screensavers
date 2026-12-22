import { backdrop, scatter } from './stage.js';
import { ground, solo } from './moonbell-cast.js';

// A shallow night sea: the surface far overhead, a floor of sand below with nets
// of light on it, and rocks and weed along the horizon.
export function sea(w) {
  backdrop(
    w,
    /* glsl */ `
    uniform vec4 acts,glow,seats[${solo + 1}];
    // The net of light that waves throw on the sand.
    float web(vec2 p){
      p=mod(p,tau)-250.;
      vec2 q=p;
      float sum=0.;
      for(int i=0;i<4;i++){
        float t=.55*clock*(1.-3.5/float(i+1));
        q=p+vec2(cos(t-q.x)+sin(t+q.y),sin(t-q.y)+cos(t+q.x));
        float s=sin(q.x+t),c=cos(q.y+t);
        sum+=abs(s*c)/(.005*length(vec2(p.x*c,p.y*s))+1e-6);
      }
      return .36*pow(abs(1.17-pow(.25*sum,1.4)),14.);
    }
    vec3 sky(vec3 ray,vec2 xy){
      vec3 eye=cameraPosition;
      vec3 deep=mix(vec3(.012,.012,.05),dye[0]*.035,.45),teal=mix(vec3(.01,.17,.24),dye[1]*.16,.4);
      float up=ray.y;
      vec3 haze=mix(deep*1.25,teal*.62,smoothstep(-.12,.75,up));
      // The violet of the deep, to one side.
      haze+=vec3(.05,.012,.085)*bell(2.1*(ray.x+.45))*bell(2.6*(up+.02));
      vec3 c=haze;
      float round_=atan(ray.x,-ray.z);
      if(up>.02){
        float d=(9.-eye.y)/up;
        vec2 q=eye.xz+ray.xz*d;
        float thin=exp(-.05*d);
        c+=(teal*1.6+dye[1]*.3*web(q*.42))*thin*(.35+.4*tone.y);
        c+=dye[1]*.42*exp(-.11*dot(q-vec2(2.5,-5.),q-vec2(2.5,-5.)));
      }
      // Shafts that lean with the long tail of a chord.
      float lean_=round_-.32*up+.03*reverb.x;
      float beam=.55*noise(vec2(9.*lean_+.13*clock,.17*clock))+.45*noise(vec2(23.*lean_-.09*clock,.21*clock+7.));
      beam=smoothstep(.42,.95,beam)*smoothstep(-.42,.6,up);
      c+=mix(teal,dye[1]*.2,.5)*beam*(.95+.7*lightLevel.x);
      // Rocks and weed, in two rows.
      for(int i=0;i<2;i++){
        float k=float(i),s=round_*(3.+3.*k)+7.*k+.3*salt;
        float h=-.17+.1*k*-1.+.26*(1.-.4*k)*pow(noise(vec2(s,1.7)),2.)+.03*noise(vec2(s*6.,3.));
        float weed=noise(vec2(s*13.+1.2*sin(.5*clock+9.*up),k));
        h+=.13*smoothstep(.6,.95,weed)*noise(vec2(s*2.1,9.));
        c=mix(c,haze*(.62-.26*k)+deep*.12,smoothstep(.012,-.012,up-h)*(.62+.25*k));
      }
      if(up<-.01){
        float d=(${ground.toFixed(1)}-eye.y)/up;
        vec2 q=eye.xz+ray.xz*d;
        float thin=exp(-.062*d);
        float ripple=.5+.5*sin(5.2*q.y+1.6*sin(.9*q.x)+2.2*noise(q*.7));
        vec3 sand=mix(vec3(.035,.05,.105),dye[0]*.06,.3)*(.62+.45*ripple+.5*noise(q*9.));
        sand+=(teal*.7+dye[1]*.09)*web(q*.7)*(.8+.6*lightLevel.z);
        // Everyone leaves a shadow in the cold light, the lamp a pool of gold.
        float shade=0.;
        for(int i=1;i<${solo + 1};i++){
          vec4 s=seats[i];
          vec2 e=(q-s.xz)/s.w;
          shade+=exp(-1.1*dot(e,e))*smoothstep(7.,1.,s.y-s.w-(${ground.toFixed(1)}));
        }
        sand*=1.-.55*min(1.,shade);
        vec2 e=q-glow.xz;
        sand+=vec3(1.,.5,.17)*(.3*glow.w*exp(-.085*dot(e,e)))*(.45+.4*ripple+.9*web(q*.7+3.));
        c=mix(c,sand,thin*smoothstep(-.01,-.09,up));
      }
      // The moon warms the water around it.
      float m=dot(ray,normalize(glow.xyz-eye));
      c+=vec3(1.,.46,.16)*(.028*glow.w*exp(-22.*(1.-m))+.13*acts.y*exp(-9.*(1.-m)));
      return c*(1.-.22*dot(xy,xy)*.3);
    }`,
  );
  // Plankton: fine grains, and a few large ones out of focus near the glass.
  scatter(
    w,
    1500,
    /* glsl */ `
    float k=fract(id*.0742+swift*.013+.05*C.y),big=pow(fract(id*.734),9.);
    p=vec3(24.*(fract(id*.85192)-.5),k*13.-5.,-13.+22.*fract(id*.17361));
    p+=.9*A.xyz+.5*D.xyz;
    p.xy+=falloff(k)*vec2(.3*partAt(1.,k,.07*p.x)*D.x,.3*partAt(0.,k,.07*p.x));
    size=(.012+.03*big)*(1.+.4*F.z);
    float d=length(p-glow.xyz);
    paint=mix(mix(dye[1],vec3(.8,1.,1.),.4),vec3(1.,.62,.28),exp(-.09*d*d)*glow.w);
    alpha=falloff(k)*(.16+.5*lightBand(idx)*fract(id*.37)+.5*exp(-.09*d*d));
    alpha*=smoothstep(1.2,3.,length(cameraPosition-p));
  `,
    { code: 'uniform vec4 glow;' },
  );
  // The light of the golden jelly in the water.
  scatter(
    w,
    1,
    /* glsl */ `
    p=glow.xyz;
    size=mix(3.1,7.5,acts.y);
    paint=vec3(1.,.5,.18);
    alpha=glow.w*(.2+.12*lightLevel.x+.1*exp(-3.*struck))*(1.-.3*acts.z);
  `,
    {
      code: 'uniform vec4 glow,acts;uniform float struck;',
      order: -7,
      fragment: `
    float r=length(st);
    gl_FragColor=vec4(paint,alpha*pow(sat(1.-r),2.2));
  `.replace('sat(1.-r)', 'max(0.,1.-r)'),
    },
  );
}
