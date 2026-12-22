import { each } from './calyx-tale.js';
import { pond } from './calyx-flight.js';

// It is evening. A light burns in the heart of the flower. It shines colored
// through the petals, and plain and warm through the gap a petal leaves.
export const light = /* glsl */ `
  uniform float gaps[${each}];
  uniform vec4 heart;
  uniform vec3 moonAt,dressA[3],dressB[3];
  const float water=${pond};
  const vec3 flame=vec3(0.,.12,0.),warm=vec3(1.,.58,.22);
  float leak(vec2 p){
    float x=atan(p.y,p.x)*${each}./tau,n=floor(x+.5),f=x-n;
    int i=int(n+${each * 2}.5)%${each};
    return sat(gaps[i]*exp(-f*f*15.)+gaps[(i+1)%${each}]*exp(-sq(1.-f)*15.)+gaps[(i+${each - 1})%${each}]*exp(-sq(1.+f)*15.));
  }
  // The same light where it lies on the water: a soft tongue before each gap.
  float spill(vec2 p){
    float sum=0.;
    for(int i=0;i<${each};i++){
      float a=float(i)*tau/${each}.,c=cos(a),s=sin(a),along=dot(p,vec2(c,s));
      sum+=gaps[i]*exp(-sq((p.y*c-p.x*s)/(.5+.2*max(0.,along))))*smoothstep(.2,2.6,along)*exp(-.11*along*along);
    }
    return 1.-exp(-1.1*sum);
  }
  vec3 through(){return mix(dressA[1],dressB[1],smoothstep(.2,.9,heart.w))*.42;}
  // What reaches a place outside the flower.
  vec3 lampAt(vec3 p){
    vec3 to=flame-p;
    float above=smoothstep(.45,1.5,(p.y+.25)/(length(p.xz)+.2));
    float open=max(leak(p.xz),max(above,.42*heart.y));
    return heart.x*3.4*mix(through(),warm,open)/(1.6+.27*dot(to,to));
  }
  // thin: how much light a leaf or a wing lets through.
  vec3 lit(vec3 base,vec3 n,vec3 p,vec3 lamp,float thin){
    vec3 l=normalize(flame-p);
    float key=dot(n,l),moon=dot(n,moonAt);
    vec3 c=base*(vec3(.075,.08,.15)*(1.+.45*n.y)+vec3(.3,.4,.72)*.62*(sat(moon*.75+.25)+.35*thin*sat(-moon)));
    c+=base*lamp*sat(key*.72+.28);
    return c+base*mix(vec3(1.),base,.6)*lamp*thin*sat(.35-.75*key);
  }
  vec3 facing(vec3 n,vec3 p){return dot(n,cameraPosition-p)<0.?-n:n;}
  #define facet(p) normalize(cross(dFdx(p),dFdy(p))+vec3(0.,1e-7,0.))
  // The mirror must not see what is under the water.
  bool sunk(vec3 p){return cameraPosition.y<water&&p.y<water;}
`;
