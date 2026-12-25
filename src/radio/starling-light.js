// One evening light for the sky and for all that stands under it.
export const light = /* glsl */ `
  uniform float glow_;
  uniform vec4 sunAt,day_,lamp_,core_,cove,ember_,moon_; // day_: how light, how much sun, dawn, how still the lake
  float bearing(vec3 ray){return acos(clamp(dot(ray,normalize(sunAt.xyz-cameraPosition)),-1.,1.));}
  vec3 air(vec3 ray){
    float up=max(ray.y,0.),far=bearing(ray);
    // A sore red over the water that goes through bruise to black.
    vec3 day=mix(dye[2]*vec3(.92,.62,.5),dye[1],smoothstep(0.,.17,up));
    day=mix(day,dye[0],smoothstep(.16,.62,up));
    // It goes out as the sun goes down.
    day*=mix(.55,1.,smoothstep(-1.,8.5,sunAt.y));
    // It is dark already on the side away from the sun.
    day*=.16+.84*exp(-far*far*2.8);
    // Morning is cooler and clearer than the evening was.
    day=mix(day,day*vec3(.72,.8,.95)+vec3(.0,.008,.02),day_.z);
    day+=vec3(.85,.25,.05)*day_.y*(.5*exp(-far*7.)+.17*exp(-far*3.));
    vec3 night=mix(vec3(.05,.105,.108),vec3(.022,.026,.052),smoothstep(0.,.24,up));
    night=mix(night,vec3(.008,.006,.018),smoothstep(.2,.6,up));
    return mix(night,day,day_.x);
  }
  // Seen through a mile of it, everything takes the color of the air.
  vec3 haze(vec3 c,vec3 p,float amount){
    vec3 to=p-cameraPosition;
    vec3 ray=normalize(vec3(to.x,.02*length(to.xz),to.z));
    return mix(c,air(ray),amount);
  }
  vec3 moonlit(vec3 n,vec3 p){
    vec3 to=normalize(moon_.xyz+vec3(0.,14.,30.)-p);
    return vec3(.62,.8,.86)*(1.-day_.x)*smoothstep(-6.,14.,moon_.y)*sat(dot(n,to));
  }
  // A surface that is rough by h, read off the picture itself.
  vec3 rough(vec3 n,vec3 p,float h){
    vec3 x=dFdx(p),y=dFdy(p),a=cross(y,n),b=cross(n,x);
    float d=dot(x,a);
    n*=dot(n,cameraPosition-p)<0.?-1.:1.;
    vec3 g=sign(d)*(dFdx(h)*a+dFdy(h)*b)/max(abs(d),1e-9);
    g/=max(1.,.5*length(g));
    return normalize(n-g);
  }
  vec3 daylight(vec3 base,vec3 n,vec3 p){
    vec3 to=normalize(sunAt.xyz-p),eye=normalize(cameraPosition-p);
    n*=dot(n,eye)<0.?-1.:1.;
    vec3 c=base*mix(vec3(.045,.06,.11),dye[1]*.3+vec3(.05,.05,.09),day_.x)*(.75+.25*n.y);
    c+=base*vec3(1.,.55,.25)*day_.x*(.7*sat(dot(n,to)*.8+.2)+.8*pow(1.-sat(dot(n,eye)),3.)*sat(dot(-eye,to)));
    vec3 lamp=lamp_.xyz-p;
    c+=base*vec3(1.,.55,.2)*(1.-day_.x)*ember_.w*sat(dot(n,normalize(lamp))+.3)*3./(2.+dot(lamp,lamp));
    // Wings of light on both sides.
    if(day_.x<1.){
      vec3 near_=normalize(lamp_.xyz-vec3(0.,2.5,0.)-p);
      c+=base*vec3(1.,.42,.26)*glow_*(1.-day_.x)*(.12+.62*sat(dot(n,near_)*.7+.3));
      // The moon has the other side.
      c+=base*moonlit(n,p);
    }
    vec3 core=core_.xyz-p;
    return c+base*vec3(1.,.45,.12)*core_.w*14./(30.+dot(core,core));
  }
  vec3 facet(vec3 p){return normalize(cross(dFdx(p),dFdy(p))+vec3(0.,1e-7,0.));}
`;
