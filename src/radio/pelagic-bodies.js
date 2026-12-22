// Three animals of the open sea as closed, solid bodies: manta ray, humpback
// whale and green turtle. Each is about two units long, looks along +z and is a
// function of two numbers, so that the vertex shader can ask any point of it,
// also as the ground that a smaller animal flies over.
export const RAY = 0,
  WHALE = 1,
  TURTLE = 2;

// Stations along the whale: z, back, belly, half width.
export const stations = [
  [1.0, 0.0, 0.0, 0.0],
  [0.985, 0.026, -0.04, 0.056],
  [0.93, 0.045, -0.085, 0.095],
  [0.83, 0.066, -0.14, 0.137],
  [0.69, 0.1, -0.2, 0.18],
  [0.5, 0.142, -0.245, 0.215],
  [0.28, 0.168, -0.25, 0.225],
  [0.05, 0.165, -0.212, 0.205],
  [-0.18, 0.146, -0.16, 0.165],
  [-0.4, 0.118, -0.11, 0.115],
  [-0.58, 0.09, -0.075, 0.072],
  [-0.74, 0.063, -0.05, 0.041],
  [-0.86, 0.045, -0.035, 0.025],
];

export const bodiesGLSL = /* glsl */ `
uniform vec4 stations[13];
// Where each animal is (xyz, size), and: sand on it, eye open, stroke, how
// much it moves. Two of each kind, because the smallest and the largest in
// the picture can be the same animal.
uniform vec4 place[6],state[6];

vec4 station(float t){
  float x=clamp(t,0.,.9999)*12.;
  int i=int(x);
  float f=x-float(i);
  vec4 a=stations[max(i-1,0)],b=stations[i],c=stations[i+1],d=stations[min(i+2,12)];
  return b+.5*f*(c-a+f*(2.*a-5.*b+4.*c-d+f*(3.*(b-c)+d-a)));
}
float heave(float z,vec4 how){
  return how.w*.13*sin(how.z-2.4*(1.-z))*sq(sat((.35-z)/1.2));
}
vec3 whaleBody(vec2 uv,vec4 how,out vec3 q){
  vec4 r=station(uv.y);
  float a=tau*fract(uv.x),c=cos(a),s=sin(a);
  q=vec3(r.w*sign(c)*pow(abs(c),.86),s>0.?r.y*s:-r.z*s,r.x);
  // The brow over the eye, and the ridge down the middle of the head.
  q.x*=1.+.05*bell((q.z-.6)*9.)*bell((q.y-.05)*22.);
  q.y+=.014*bell(q.x*40.)*step(0.,s)*smoothstep(.5,.62,q.z)*smoothstep(1.,.9,q.z);
  return q+vec3(0.,heave(q.z,how),0.);
}
// A closed wing section: long axis dir, chord along back, thickness along up.
vec3 foil(vec3 root,vec3 dir,vec3 back,vec3 up,float along,float a,float chord,float thick){
  float c=cos(a);
  return root+dir*along-back*.5*chord*(c-1.)+up*thick*sin(a)*(1.+.4*c);
}
// n: two flippers, the flukes, the fin on the back.
vec3 whaleLimb(int n,vec2 uv,vec4 how,out vec3 q){
  float a=tau*fract(uv.x),k=uv.y;
  if(n<2){
    float side=n==0?1.:-1.;
    float tip=sqrt(max(0.,1.-pow(k,5.)));
    float chord=(.15-.055*k)*tip;
    float knob=.011*sq(sin(9.4*pi*k))*tip*(.4+.6*k);
    float bend=how.w*.34*sin(.5*how.z)*k;
    vec3 dir=normalize(vec3(.78,-.36-bend,-.42-.3*k));
    q=foil(vec3(.15,-.1,.43+knob),dir,vec3(0.,.1,-1.),vec3(.35,.94,0.),.66*k,a,chord+knob,.02*(1.-.5*k)*tip+.0005);
    q.x*=side;
    return q+vec3(0.,heave(q.z,how),0.);
  }
  if(n==2){
    float x=2.*k-1.,u=abs(x);
    float lead=-.8-.3*pow(u,1.35);
    float chord=.21*pow(max(0.,1.-u),.62)*(1.+.12*sin(5.*u))-.075*bell(u*11.)+.0004;
    q=vec3(.4*x,.005,lead-.5*chord*(1.-cos(a)));
    q.y+=(.02*(1.-u)+.0015)*sin(a)*(1.+.4*cos(a))*smoothstep(1.,.8,u)-.03*u*u;
    vec3 p=q;
    float tilt=how.w*.5*cos(how.z-4.4);
    p.yz=turn(tilt)*(p.yz-vec2(0.,-.82))+vec2(0.,-.82);
    return p+vec3(0.,heave(-.84,how),0.);
  }
  float chord=.17*(1.-k)*(1.-.3*k)+.0005;
  q=vec3(.011*sin(a)*(1.-k),.1+.105*k,-.27-.5*chord*(1.-cos(a))-.115*k*k);
  return q+vec3(0.,heave(q.z,how),0.);
}

float rayLead(float u){return .55-.8*pow(u,2.05)-.05*smoothstep(.15,.21,u);}
float rayTrail(float u){return -.27-.47*pow(1.-u,2.3);}
float flap(float u,float v,vec4 how){
  return how.w*(.62*pow(u,1.7)*sin(how.z-1.9*u-.7*v)+.13*u*u);
}
vec3 rayBody(vec2 uv,vec4 how,out vec3 q){
  float a=tau*fract(uv.x),x=2.*uv.y-1.,u=abs(x),c=cos(a),s=sin(a);
  float lead=rayLead(u),trail=min(rayTrail(u),lead-.003);
  float head=smoothstep(.2,.13,u);
  float cc=sign(c)*pow(abs(c),mix(.94,.6,head*step(0.,c)));
  float z=.5*(lead+trail)+.5*(lead-trail)*cc;
  float thick=.1*exp(-sq(u*3.7))+.034*(1.-u)+.0025;
  float y=thick*s*(1.+.45*cc)*(s>0.?1.:.72);
  y+=.018*head*step(0.,s)*smoothstep(.1,.45,z);
  q=vec3(1.32*x,y,z);
  float f=flap(u,.6-z,how);
  return vec3(1.32*x*(1.-.24*f*f),y+f,z);
}
// Two horns, the whip and a small fin.
vec3 rayLimb(int n,vec2 uv,vec4 how,out vec3 q){
  float a=tau*fract(uv.x),k=uv.y;
  if(n<2){
    float side=n==0?1.:-1.;
    float tip=sqrt(max(0.,1.-pow(k,6.)));
    float roll=1.15-.75*k+.16*how.w*sin(.6*how.z+float(n));
    vec2 across=vec2(cos(roll),sin(roll))*(.042+.012*sin(pi*k))*tip;
    vec2 mid=vec2(.2+.05*sin(pi*k)-.05*k*k,.005-.1*k*k);
    q=vec3(mid+across*cos(a)+vec2(-across.y,across.x)*.2*sin(a),.47+.34*k);
    q.x*=side;
  }else if(n==2){
    float r=.014*(1.-k)+.0016;
    q=vec3(r*cos(a)+.1*k*how.w*sin(.8*how.z-4.*k),.02+r*sin(a)+.13*k*how.w*cos(.7*how.z-3.6*k),-.7-1.25*k);
  }else{
    float chord=.09*(1.-k)+.002;
    q=vec3(.008*sin(a)*(1.-k),.035+.06*k,-.61-.5*chord*(1.-cos(a))-.05*k);
  }
  return q;
}

vec3 turtleBody(vec2 uv,vec4 how,out vec3 q){
  float a=tau*fract(uv.x),v=uv.y;
  float s=sin(a),c=cos(a);
  float round_=sin(pi*v);
  // A heart: broad shoulders and a point over the tail.
  float w=.62*(1.-.2*sat(-s)*sat(-s)),l=s>0.?.68:.76+.05*pow(sat(-s),14.);
  float r=pow(round_,.93)*(1.+.014*bell((v-.5)*9.)*cos(24.*a));
  float y=v<.5?.27*pow(cos(pi*v),1.55):-.1*pow(-cos(pi*v),.7);
  q=vec3(w*c*r,y+.035*s*step(v,.5)*(1.-r),l*s*r);
  q.y+=.016*bell((r-.97)*12.)*step(v,.5);
  return q;
}
// Head, two wings, two paddles, tail.
vec3 turtleLimb(int n,vec2 uv,vec4 how,out vec3 q){
  float a=tau*fract(uv.x),k=uv.y,c=cos(a),s=sin(a);
  if(n==0){
    float z=.5+.66*k;
    float neck=.115+.02*sin(3.*k);
    float skull=.142*sqrt(max(0.,1.-sq((k-.68)/.33)));
    float r=k<.62?mix(neck,.141,smoothstep(.3,.62,k)):skull;
    float beak=smoothstep(.8,1.,k);
    q=vec3(r*c*(1.-.24*beak),(s>0.?.98:.8)*r*s-.035*beak+.03,z);
    vec3 p=q;
    p.y+=.05*how.w*sin(how.z-.8)*k;
    return p;
  }
  if(n<3){
    float side=n==1?1.:-1.;
    float tip=sqrt(max(0.,1.-pow(k,4.)));
    float beat0=how.w*(.62*sin(how.z-1.3*k)+.1);
    float sweep=.12+1.05*k;
    vec3 dir=vec3(cos(sweep)*cos(beat0*k),sin(beat0*k),-sin(sweep));
    float chord=(.2+.08*sin(pi*k)-.13*k)*tip;
    q=foil(vec3(.42,-.01,.47),dir,normalize(vec3(-.25,.12*how.w*cos(how.z-1.3*k),-1.)),vec3(0.,1.,0.),.94*k,a,chord,.026*(1.-.6*k)*tip+.0006);
    q.x*=side;
    return q;
  }
  if(n<5){
    float side=n==3?1.:-1.;
    float tip=sqrt(max(0.,1.-pow(k,4.)));
    vec3 dir=normalize(vec3(.62,-.06+.2*how.w*sin(.5*how.z+float(n)),-.78));
    q=foil(vec3(.27,-.03,-.42),dir,vec3(-.6,0.,-.8),vec3(0.,1.,0.),.46*k,a,(.13+.07*sin(pi*k))*tip,.022*tip+.0006);
    q.x*=side;
    return q;
  }
  float r=.034*(1.-k)+.002;
  q=vec3(r*c,r*s-.03,-.68-.22*k);
  return q;
}
`;
