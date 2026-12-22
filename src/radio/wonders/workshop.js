// The light and the materials of the zoetrope's workshop, shared by the room,
// the lacquered table and everything that stands on it.
export const workshopGLSL = /* glsl */ `
uniform vec4 drum,spindle,spirit;
const float slotAngle=tau/24.;
// A window or a soft lamp, as something shiny sees it.
float pane(vec3 d,vec3 c,vec2 size,float soft){
  float t=dot(d,c);
  if(t<.05)return 0.;
  vec3 a=normalize(cross(c,vec3(0.,1.,0.))),b=cross(a,c);
  vec2 q=vec2(dot(d,a),dot(d,b))/t;
  vec2 e=smoothstep(size+soft,size-soft,abs(q));
  float bars=smoothstep(.02,.02+soft,abs(q.x))*smoothstep(.02,.02+soft,abs(abs(q.y)-.33*size.y));
  return e.x*e.y*mix(1.,bars,sat(1.4-4.*soft));
}
const vec3 northLight=vec3(-.742,.371,.557),keyLamp=vec3(.545,.672,.503),backLight=vec3(-.52,.46,-.72);
vec3 room(vec3 d,float soft){
  float up=d.y;
  vec3 c=mix(vec3(.021,.0125,.008),vec3(.05,.041,.042),smoothstep(-.3,.75,up));
  c+=vec3(.3,.13,.045)*bell(3.*(up-.06))*(.35+.65*sq(.5+.5*d.x));
  c+=vec3(.4,.68,1.1)*1.7*pane(d,northLight,vec2(.33,.55),soft);
  c+=vec3(1.5,1.,.56)*2.2*pane(d,keyLamp,vec2(.3,.2),soft);
  c+=mix(vec3(.45,.62,1.),dye[1],.3)*1.3*pane(d,backLight,vec2(.55,.5),.1+soft);
  return c;
}
const vec3 lampColor=vec3(1.24,.9,.56);
// The lamp has a shade: it lights the machine and little else.
float spot(vec3 at){return .5+.62*exp(-.2*dot(at-vec3(.9,1.5,1.3),at-vec3(.9,1.5,1.3)));}
float gloss(vec3 n,vec3 v,vec3 l,float power){return pow(sat(dot(n,normalize(l+v))),power);}
// light = how much of the strobe this exposure had.
vec3 shade(vec3 at,vec3 n,vec3 v,vec4 f,float gain){
  float nv=sat(dot(n,v)),edge=pow(1.-nv,4.);
  vec3 r=reflect(-v,n);
  vec3 toKey=normalize(vec3(3.6,6.2,4.2)-at),toRim=backLight,toNorth=northLight;
  float key=dot(n,toKey),rim=sat(dot(n,toRim)+.1),north=dot(n,toNorth);
  float open=f.y;
  // Tiers darken what is under them.
  float roof=at.y<1.08?smoothstep(1.55,2.5,length(at.xz)):at.y<1.5?smoothstep(.9,1.5,length(at.xz)):1.;
  float hollow=open*mix(.5,1.,roof);
  vec3 warm=lampColor*gain*spot(at),cool=vec3(.2,.34,.62)*.42;
  vec3 sky=mix(vec3(.05,.024,.013),vec3(.05,.058,.09),.5+.5*n.y);
  vec3 soul=vec3(0.);
  if(spirit.w>0.){
    vec3 d=spirit.xyz-at;
    float q=dot(d,d);
    soul=mix(vec3(1.,.66,.28),dye[1],.35)*spirit.w*2.6*sat(.4+.6*dot(n,d*inversesqrt(q)))/(.6+q);
  }
  vec3 light=warm*sat(key)*mix(.45,1.,open)+cool*sat(north*.7+.3)*open+sky*hollow+soul;
  int kind=int(f.x+.5);
  if(f.w>.5&&kind!=3)kind=1;
  vec3 c;
  if(kind==0){
    // Ivory: light goes in a little way and comes out warm.
    vec3 base=mix(vec3(.86,.75,.57),vec3(.4,.17,.065),.9*sat(f.z));
    // A saddle cloth in enamel, with a gilded hem.
    float cloth=smoothstep(-.45,-.55,f.z);
    base=mix(base,mix(dye[2],dye[1],.12)*.9,cloth);
    base=mix(base,vec3(1.,.62,.2),bell((f.z+.42)*14.));
    base=mix(base*vec3(.62,.36,.2),base,smoothstep(.15,.85,open));
    base*=.93+.1*noise(at.xy*vec2(23.,90.));
    float wrap=sat((key+.32)/1.32);
    vec3 through=vec3(1.,.42,.16)*sat(1.-abs(key)*2.6)*.17*gain;
    c=base*(light+warm*(wrap-sat(key))*vec3(.8,.5,.3)*.55+through);
    c+=.05*room(r,.25)*(.35+edge*5.)*open+.24*warm*gloss(n,v,toKey,46.)*open;
    c+=vec3(.5,.72,1.)*rim*pow(1.-nv,2.)*.95;
  }else if(kind==1){
    vec3 base=mix(vec3(.93,.6,.22),vec3(1.,.72,.3),f.w);
    c=base*(room(r,.11)*mix(.2,1.,open)*.72+light*.16);
    c+=base*warm*gloss(n,v,toKey,70.)*1.1;
    c+=vec3(.7,.75,.9)*rim*edge*.8+base*soul*.6;
  }else if(kind==2||kind==5){
    c=vec3(0.);
  }else if(kind==3){
    // Enamel petals and feathers, lit through from behind.
    vec3 deep=dye[2]*vec3(1.05,.8,.8),pale=mix(dye[2],vec3(1.,.93,.82),.72);
    vec3 base=f.z>.65?mix(vec3(.95,.86,.7),dye[1]*1.1,smoothstep(.68,.84,f.z)*.92):mix(pale,deep,smoothstep(.02,.6,f.z));
    if(f.w>.5)base=vec3(1.,.66,.2);
    float through=sat(-key)*.5+sat(-dot(n,toRim))*.3;
    c=base*(light+warm*through*.55);
    c+=.07*room(r,.12)*(.5+4.*edge)*open+.2*warm*gloss(n,v,toKey,60.);
    c+=base*rim*.22;
  }else if(kind==4){
    // Thick liquid: dark in the body, bright where it bends the room.
    vec3 bent=refract(-v,n,.7);
    vec3 body=mix(dye[0],dye[1],f.z);
    c=body*(.05+.45*sq(sat(dot(bent,-toKey)*.5+.5)))*(light+.25);
    c+=body*room(bent,.2)*.6;
    c+=room(r,.035)*(.09+.9*edge)+warm*gloss(n,v,toKey,220.)*1.6;
    c+=body*sat(.4+.6*dot(-v,toRim))*pow(nv,2.)*.12;
  }else{
    // The bloom: porcelain scales, tinted by age and gilded at the lip.
    float lip=smoothstep(.62,.96,open);
    vec3 base=ramp(1.05-1.05*f.z,.3);
    base=mix(base*mix(.3,1.15,open),vec3(1.,.9,.72),.55*lip);
    c=base*(light+(warm*.4+cool)*sat(.35-key)*open);
    c+=.09*room(r,.09)*(.5+2.*edge)*open+.3*warm*gloss(n,v,toKey,64.)*open;
    c+=vec3(.5,.72,1.)*rim*pow(1.-nv,2.)*.5;
    c*=mix(.12,1.,smoothstep(.08,.34,open));
  }
  return c;
}
`;
