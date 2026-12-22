import * as T from 'three';
import { studio, batch, scatter, additive } from './stage.js';
import { normals } from './ocean.js';
import { gradual } from '../gradual.js';
import { golden, ring, scarf, solo, veil } from './moonbell-cast.js';
import { Tale } from './moonbell-tale.js';
import { figure, maiden } from './moonbell-dancer.js';
import { sea } from './moonbell-sea.js';

// One moon jelly. Its bell is a gown, and a dancer of light rises out of its
// crown. A golden jelly comes down to be her parasol, then swims up behind her
// and is the moon she dances in front of. On a rare night all the others dance
// round her. Her bell widens until its rim lies in their hands, and out of that
// enormous jelly she rises once more, in a gown that fourteen dancers carry.

// The shape of a bell, a gown and a full moon, and how each animal carries it.
// Crown up: x and z across, y the axis.
const bellGLSL = /* glsl */ `
uniform vec4 seats[${solo + 1}],tilts[${solo + 1}],moods[${solo + 1}];
uniform vec4 acts,glow; // parasol, moon, formation, grand
uniform float struck;
int who;
float gown,moon,flex,breath,size,seat;
vec4 mood;
vec3 center,tilt;
int crew(float first,int i){return int(first+.5)+i;}
void animal(int n){
  who=n;
  readFields(24+who*61);
  seat=.381*float(who);
  mood=moods[who];
  center=seats[who].xyz;size=seats[who].w;
  tilt=tilts[who].xyz;gown=tilts[who].w;
  moon=who==${golden}?acts.y:0.;
  breath=mood.z;
  flex=.5+.5*cos(breath+.34*sin(breath));
}
vec3 turned(vec3 p){
  p.xz=turn(-tilt.z)*p.xz;
  p.yz=turn(tilt.x)*p.yz;
  p.xy=turn(tilt.y)*p.xy;
  return p;
}
vec3 place(vec3 p){return center+size*turned(p);}
// The rim rolls up on one side of a scallop and down on the other. The threads
// sample the same deformed edge.
float foldPhase(float a){
  return 8.*a+.48*breath+.83*strain().z;
}
float edgeR(float a){
  return 1.+.031*sin(foldPhase(a))+.014*cos(16.*a+breath)+.009*sin(37.*a-.87*swift);
}
float span(float q){return 1.-q*q*(.131*flex+.062*punch.x);}
vec3 shell(float a,float u){
  float r=sin(u*1.68)*span(u)*mix(1.,edgeR(a),u*u);
  // Dish in from crown to scalloped rim, by the note that reaches it.
  vec4 squeeze=excitationAt(0.,u*.59);
  float drawIn=.124*shareOf(squeeze,seat)+.054*squeeze.r;
  r*=1.-drawIn*u;
  float h=(.48+.164*flex+.08*punch.x+drawIn)*cos(1.68*u);
  h+=.046*u*u*sin(foldPhase(a)-.05*breath)+.021*sin(5.*a+swift)*u;
  vec3 bell_=vec3(r*cos(a),h,r*sin(a));
  if(gown<=0.&&moon<=0.)return bell_;
  // The gown falls from the waist in folds. In a turn it flies out, and its hem
  // comes after.
  float full=mix(.8,1.13,mood.x),long_=mix(1.02,.56,mood.x);
  full*=1.+.05*(1.-flex);
  float b=a+mood.y*u*u;
  float pleat=sin(9.*b+1.3*sin(3.*b+.6*swift))+.45*sin(17.*b-swift);
  float dome=sin(1.5*u);
  float g=.066+(full-.066)*mix(.24*smoothstep(0.,.2,u)+.76*pow(u,1.35),dome,.55);
  g*=1.+(.085-.03*mood.x)*pleat*smoothstep(.05,.8,u);
  float fall=-long_*mix(.12*u+.88*pow(u,mix(1.05,1.5,mood.x)),(1.-cos(1.45*u))/.88,.6);
  fall+=-.05*sin(4.*b-2.2*swift)*u*u+.03*pleat*u*u;
  // Each dancer of the ring holds up her own scallop of the great hem.
  if(who==${solo})fall-=.045*acts.w*u*u*u*u*cos(${ring}.*(b-tilt.z)+${(0.1 * ring).toFixed(1)}*swift);
  vec3 dress=vec3(g*cos(b),fall+.03,g*sin(b));
  // The moon is the bell, blown up until it is round.
  float c=1.8*u;
  vec3 full_=vec3(sin(c)*cos(a),cos(c),sin(c)*sin(a));
  return mix(mix(bell_,dress,gown),full_,moon);
}
// A ring of light runs from the crown to the hem on every beat.
float stroke(float u){return bell(6.*(u-1.1*struck))*exp(-1.3*struck);}
vec3 coat(float k){
  if(who==${golden})return mix(vec3(1.,.4,.1),vec3(1.,.78,.36),k);
  if(who==${solo})return mix(dye[0],dye[1],k);
  // The ring is the setting of the stone: of one color, and dimmer than she is.
  return mix(mix(dye[who%3],dye[(who+1)%3],.4*k)*1.1,mix(dye[0],dye[1],.3+.6*k)*.85,acts.z);
}
`;

const moonGLSL = /* glsl */ `
varying vec3 silk,nn,globe_;
flat varying int cast_;
uniform vec4 acts,glow;
uniform float struck;
uniform vec4 seats[${solo + 1}];
// The moon by its four seas, which are the four rings of the jelly.
vec3 moonlight(vec3 m){
  vec2 p=m.xz*1.02;
  float wash_=fbm(p*2.3+3.1);
  vec2 q=abs(turn(.42)*p)-.31;
  float rough=fbm(p*7.)-.5;
  float rings=smoothstep(.15,.03,abs(length(q)-.17-.3*(wash_-.5))+.22*rough);
  float seas=max(rings*(.55+.6*wash_),smoothstep(.55,.68,wash_)*.6);
  float light=1.1-.52*seas+.34*(fbm(p*13.)-.5);
  for(int i=0;i<12;i++){
    float k=float(i),s=sqrt((k+.4)/12.)*.93,t=2.39996*k+1.3;
    vec2 e=p-s*vec2(cos(t),sin(t));
    float size=.03+.075*pow(fract(k*.618),3.),d=length(e)/size;
    if(d<6.){
      light+=.3*bell(3.*(d-1.))*(.6+.6*e.y/max(size*d,.001))-.13*smoothstep(1.,.6,d);
      light+=.2*step(.06,size)*smoothstep(6.,1.,d)*smoothstep(.9,1.6,d)*pow(.5+.5*sin(9.*atan(e.x,e.y)+k),4.);
    }
  }
  return mix(vec3(1.,.77,.47),vec3(1.,.6,.38),.7*seas)*light;
}
`;

// A flat grid whose z says which animal the first one is, so one program
// serves the few that are seen near and the many that are small.
const cloth = (x, y, first) => {
  const g = new T.PlaneGeometry(1, 1, x, y);
  const { position } = g.attributes;
  for (let i = 0; i < position.count; i++) position.setZ(i, first);
  return g;
};
function bells(w) {
  const body = /* glsl */ `
    animal(int(position.z+.5)+idx);
    float a=tau*st.x;
    globe_=shell(a,st.y);
    p=place(globe_);
    paint=coat(sat(.5+.2*C.x+.43*st.y+.2*wash.x));
    alpha=mix(.36,who==${solo}?.62:.3,gown)+.5*stroke(st.y);
    if(who==${golden})alpha=mix(.62,1.,moon)+.4*stroke(st.y);
    silk=vec3(gown,moon,mood.x);
    // Silk has to be smooth, so the soloist gets true normals.
    nn=vec3(0.);
    if(who==${solo}&&gown>0.){
      float e=.012,v=min(st.y,.985);
      vec3 o=shell(a,v);
      nn=turned(normalize(cross(shell(a,v+e)-o,shell(a+e,v)-o)+1e-9));
    }
    cast_=who;
  `;
  const fragment = /* glsl */ `
    vec3 n=viewNormal(at),v=normalize(cameraPosition-at);
    if(dot(nn,nn)>.01){
      n=normalize(mix(n,normalize(nn)*(dot(nn,v)<0.?-1.:1.),silk.x));
    }
    float rim=pow(1.-sat(dot(n,v)),2.9);
    float a=tau*st.x,h=st.y;
    bool gold=cast_==${golden},star=cast_==${solo};
    float band=bell(53.*(h-.962))+.37*bell(74.*(h-.926));
    // Each canal carries color outward in counterpoint to the contraction.
    float pulse=sin(11.7*h-2.24*swift+inflect.z+.41*cos(8.*a));
    float radial=h*23.+.63*sin(8.*a)+.28*sin(swift*1.74+a*5.)+.174*inflect.y*pulse;
    float groove=pow(.5+.5*cos(radial*tau),5.);
    float canal=8.*a+.37*sin(19.*h+2.*sin(a*8.)+.37*swift+.69*inflect.y);
    float spokes=pow(.5+.5*cos(canal),23.);
    float branches=pow(.5+.5*cos(4.*canal+.57*sin(37.*h+canal)),14.);
    float veins=(.48*spokes+.28*branches)*smoothstep(.22,.63,h);
    float pearls=pow(.5+.5*sin(112.*a),6.);
    float flecks=bell((h-.82)*33.)*pearls+groove*.074;
    float crest=bell(14.*(h-fract(.42*swift+.03*tideIn.x)))*(.33+.93*lightLevel.w);
    crest*=smoothstep(0.,.13,h)*(1.-smoothstep(.88,1.,h));
    vec3 cool=gold?vec3(1.,.8,.42):dye[1],hot=gold?vec3(1.,.45,.2):dye[2];
    vec3 light=paint*(.056+.67*rim+veins*(.73+.83*crest)+band*(.93+pearls*.54)+flecks*.56);
    light+=cool*bell(9.*(h-.9))*(.16+.12*groove+.18*lightLevel.z)*(1.-.5*silk.x);
    light+=hot*(.31*spokes+.17*branches)*crest+.16*rim;
    light+=cool*band*pearls*.8*glintHit.z;
    // The canals of the bell are the lace of the gown, denser at the hem.
    float hem=bell(26.*(h-.9))*pow(.5+.5*cos(72.*a+3.*sin(60.*h)),2.)+bell(60.*(h-.975));
    light+=silk.x*(paint*.05+hot*.4*hem+cool*.2*pow(.5+.5*cos(36.*a),8.)*smoothstep(.3,1.,h));
    // The golden jelly lights whoever is under it.
    if(!gold){
      vec3 to=glow.xyz-at;
      float warm=glow.w*(.35+.65*abs(dot(n,normalize(to))))/(.55+.13*dot(to,to));
      light*=1.-.45*silk.x*min(1.,warm);
      warm*=1.-.25*acts.w;
      light+=vec3(1.,.42,.12)*warm*(.26+.6*groove+.9*veins+.6*rim+.6*band)*mix(.35,.8,silk.x);
    }
    float solid=.1*silk.x;
    if(star&&silk.x>0.){
      // The glass of the bell turns to silk: it takes the light, and stays half clear.
      float lit=pow(sat(.2+.8*dot(n,normalize(.6*v+vec3(-.6,.7,.1)))),1.9);
      float shine=pow(sat(dot(n,normalize(1.7*v+vec3(-.5,.8,.1)))),24.);
      vec3 satin=paint*(.04+.34*lit)*mix(.6,1.1,h)+mix(cool,vec3(1.),.5)*.3*shine;
      // On the rare night the golden jelly is a lantern inside.
      satin+=acts.w*vec3(1.,.44,.12)*.85*exp(-7.*sq(h-.12))*(.35+.65*sat(dot(n,v)));
      light=mix(light,mix(.95,.4,acts.w)*light+satin,.9*silk.x);
      solid=mix(solid,mix(.7,.9,acts.w),silk.x);
      // A ring of light where she comes through the crown.
      light+=vec3(1.,.8,.62)*silk.x*(1.-silk.x)*5.*exp(-90.*h*h)*(.6+.4*sin(40.*a));
    }
    if(star){
      // Before the moon her gown is smoke with a burning hem.
      float dusk=acts.y;
      light=mix(light,vec3(1.,.62,.3)*(.05+.8*rim+.75*band+.5*hem+.24*veins)+paint*.03,dusk);
      solid=mix(solid,.5+.25*groove+.25*rim,dusk*silk.x);
    }
    float shown=alpha;
    // The far side is gone by the time the near one hides it.
    if(star&&dot(nn,v)>0.)shown*=1.-smoothstep(.2,.5,silk.x)+smoothstep(.58,.8,silk.x);
    if(star)shown+=1.4*acts.w*silk.x*(1.-silk.x);
    if(gold&&silk.y>0.){
      vec3 face=moonlight(globe_)*(.62+.12*lightLevel.x+.16*exp(-3.*struck)*bell(3.*(h-.5-struck)));
      light=mix(light*(1.-silk.y),face,smoothstep(.35,1.,silk.y));
      solid=smoothstep(.45,1.,silk.y);
      // What lies behind its edge is no part of the moon.
      shown=mix(shown,1.,silk.y)*(1.-silk.y*step(globe_.y,-.05));
    }
    gl_FragColor=vec4(light*shown,solid*min(1.,shown*1.4));
  `;
  // Silk hides its own far folds, so its depth is drawn first. As glass it does not.
  const solid = {
    fragment: 'if(silk.x<.55)discard;gl_FragColor=vec4(0.);',
    material: { colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 },
  };
  for (const [x, y, first, n, order, how] of [
    [192, 48, golden, 1, -6],
    [56, 22, 1, ring, -1],
    [192, 48, solo, 1, -0.5, solid],
    [192, 48, solo, 1, 0],
  ]) {
    const mesh = batch(w, cloth(x, y, first), 1, body, {
      code: bellGLSL + 'varying vec3 silk,nn,globe_;flat varying int cast_;',
      fragmentCode: normals + moonGLSL,
      fragment,
      order,
      material: veil,
      ...how,
    });
    mesh.geometry.instanceCount = n;
  }
}

// The four rings under the glass of each jelly, embroidery on a gown.
function horseshoes(w) {
  batch(
    w,
    cloth(53, 7, 0),
    4 * (solo + 1),
    /* glsl */ `
    int lobe=idx%4;
    animal(idx/4);
    float theta=st.x*5.05-2.525;
    float a=.5*pi*float(lobe)+.42;
    float r=.162+st.y*.061+.017*cos(27.*theta)*sin(pi*st.y);
    vec2 h=turn(a)*vec2(.28+r*cos(theta),r*sin(theta))*span(.55);
    float lifted=.357+.12*flex-.036*cos(theta)+.026*sin(st.y*pi);
    vec3 sewn=shell(atan(h.y,h.x)-mood.y*.2,.2+.95*length(h));
    p=place(mix(vec3(h.x,lifted,h.y),sewn*1.02,max(smoothstep(0.,.3,gown),moon)));
    paint=mix(dye[2],dye[1],.06+.36*st.y+.068*D.y);
    if(who==${golden})paint=mix(vec3(1.,.36,.12),vec3(1.,.74,.4),st.y);
    alpha=(1.-.46*st.y)*(.72+.48*lightBand(lobe)+.28*lightLevel.y);
    alpha*=who==${golden}?.8*(1.-moon):who==${solo}?(.61+.5*stroke(.4))*(1.-.7*acts.y)*mood.w*(1.-.45*gown):.32*(1.-.6*acts.z);
  `,
    {
      code: bellGLSL,
      material: additive,
      fragment: /* glsl */ `
    float pearls=pow(.5+.5*cos(st.x*187.),4.);
    gl_FragColor=vec4(paint,alpha*(.45+.52*pearls+.43*bell(13.*(st.y-.12))));
  `,
    },
  );
}

// Eight rippled arms and a fringe of threads. The arms of the golden jelly
// twine into the stick of the parasol.
function fringe(w) {
  const shared = /* glsl */ `
    animal(int(position.z+.5));
    vec4 curl=A,drift=D,current=F;
    float k=st.y,side=2.*st.x-1.,lag=breath-k*(5.7+drift.y);
  `;
  const fragment = /* glsl */ `
    float edge=pow(abs(2.*st.x-1.),3.);
    gl_FragColor=vec4(paint,alpha*(.46+.91*edge+.39*bell(13.*(st.x-.27))));
  `;
  const tint = /* glsl */ `
    paint=mix(dye[1],dye[2],sat(.24+.67*fire+.084*A.a));
    if(who==${golden})paint=mix(vec3(1.,.5,.16),vec3(1.,.8,.45),fire);
  `;
  for (const first of [golden, solo])
    batch(
      w,
      cloth(7, 85, first),
      8,
      /* glsl */ `
    ${shared}
    float hold=who==${golden}?max(acts.x,acts.z):0.;
    float a=tau*id/8.,phase=a+k*(.95+.87*curl.y+.39*strain().y)+.18*k*sin(lag);
    float l=mix(1.099+.22*drift.x,.56,hold*(1.-acts.z)),fold=sin(27.*k+3.43*a-lag);
    float width=.069*(.83+.67*k+.22*fold)*(1.-.6*hold);
    float r=mix(.175+k*(.23+.038*fold),.175*pow(1.-k,3.)+.022,hold);
    phase+=9.*hold*k;
    vec3 line=vec3(r*cos(phase),.25-k*l,r*sin(phase));
    line.xz+=turn(phase+.4*fold)*vec2(side*width,(1.-hold)*k*.12*sin(1.2*lag+curl.z));
    line.y+=side*width*fold*.46-.42*smoothstep(0.,.5,gown);
    p=place(line);
    float loose=(1.-hold)*size/2.2;
    p.x+=loose*k*(.9*curl.z+.48*sin(4.*k+.83*lag)+.71*wash.w-.3);
    p.y-=loose*k*k*(.27+.26*l);
    float fire=bell(11.*(k-fract(swift*.43+drift.y*.11)))*falloff(k);
    ${tint}
    alpha=(.17+.3*hold)*(.77+.29*current.z+.52*lightBand(idx)+.66*fire)*(1.-(1.-hold)*smoothstep(.49,1.,k))*(1.-moon);
    // Under the gown they are what other dancers have legs for.
    if(who==${solo})alpha*=1.-(1.-.6*smoothstep(.2,.7,mood.x))*smoothstep(.05,.6,gown);
    alpha*=1.-acts.w;
  `,
      { code: bellGLSL, material: additive, fragment },
    );
  for (const [first, n] of [
    [golden, 96],
    [solo, 144],
  ])
    batch(
      w,
      cloth(1, 58, first),
      n,
      /* glsl */ `
    ${shared}
    float a=tau*id/${n}.,lot=fract(id*.618);
    float phase=a+k*(.95+.87*curl.y+.39*strain().y)+.18*k*sin(lag);
    float l=.54+.59*lot+.21*current.x;
    bool brolly=who==${golden};
    if(brolly)l*=1.-.62*acts.x;
    vec3 base=shell(a,.988),line=base;
    vec4 front=excitationAt(2.,.13+.87*k);
    float flare=shareOf(front,a/tau);
    phase+=(.47*front.g+.93*flare)*smoothstep(0.,.42,k);
    line.xz+=turn(phase)*vec2(.11*flare,.061*front.g)*smoothstep(0.,.42,k);
    line.xz+=vec2(cos(phase),sin(phase))*k*(.14+.1*sin(5.*a))*(brolly?1.-.8*acts.x:1.);
    // After the rim contracts the expelled water draws the threads together.
    // Each root stays on the rim.
    float jet=partAt(0.,.59+.41*k,seat);
    line.xz-=vec2(cos(a),sin(a))*jet*smoothstep(0.,.39,k)*.19*cos(3.7*k-.81);
    line.y-=k*(l+.151*jet);
    if(gown>0.){
      // Long fringes that fly after the hem.
      vec3 out_=normalize(vec3(base.x+1e-5,0.,base.z));
      vec3 fly=base+out_*k*(.14+.62*mood.x)-vec3(0.,k*(.3+.36*lot)*(1.-.62*mood.x),0.)+vec3(-out_.z,0.,out_.x)*k*(.6*mood.y+.09*sin(5.*k-lag));
      line=mix(line,fly,gown);
    }
    p=place(line);
    float loose=(1.-gown)*size/2.2*(brolly?1.-.9*acts.x:1.);
    p.x+=loose*k*(.7*curl.z+.48*sin(4.*k+.83*lag)+.71*wash.w+.2*sin(9.*a));
    p.y-=loose*k*k*(.27+.26*l);
    vec3 across=normalize(cross(cameraPosition-p,vec3(.2*sin(6.*k+a),-1.,.1)));
    p+=across*side*.0062*min(size,2.6);
    float fire=bell(11.*(k-fract(swift*.43+lot)))*falloff(k);
    ${tint}
    alpha=.36*(.77+.29*current.z+.52*lightBand(idx)+.66*fire+.5*stroke(1.+k))*(1.-smoothstep(.49,1.,k))*(1.-moon);
    // In the great jelly the dancers are the fringe.
    if(who==${solo}){alpha*=1.-.9*acts.w;paint=mix(paint,vec3(1.,.55,.24),.85*acts.y);}
  `,
      { code: bellGLSL, material: additive, fragment },
    );
}

// A scarf of the same rippled stuff follows the path of her free hand.
function veiled(w) {
  batch(
    w,
    new T.PlaneGeometry(1, 1, 8, 150),
    1,
    /* glsl */ `
    animal(${solo});
    float k=st.y,s=k*${scarf - 2}.,side=2.*st.x-1.;
    int i=int(s);
    float f=s-float(i);
    vec3 a=trail[max(i-1,0)],b=trail[i],c=trail[i+1],d=trail[min(i+2,${scarf - 1})];
    p=.5*(2.*b+f*(c-a+f*(2.*a-5.*b+4.*c-d+f*(3.*(b-c)+d-a))));
    vec3 along=normalize(.5*(c-a+f*(4.*a-10.*b+8.*c-2.*d+3.*f*(3.*(b-c)+d-a)))+vec3(0.,-.0001,0.));
    float wave=sin(9.*k-2.1*swift);
    vec3 across=cross(along,normalize(vec3(.4+.3*wave,.25,.8+.2*sin(4.*k+swift))));
    // Where it runs straight at the eye it narrows to a thread and turns over.
    float turned_=length(across);
    across/=max(turned_,.001);
    float wide=.3*smoothstep(.05,.65,turned_)*smoothstep(0.,.3,k)*(1.-.35*smoothstep(.6,1.,k))+.012;
    wide*=size/1.9;
    vec3 fold=normalize(cross(along,across));
    p+=across*side*wide+fold*wide*(.34*sin(3.*side+11.*k-1.6*swift)+.16*sin(17.*k+2.*side+swift));
    alpha=smoothstep(.7,1.,gown)*smoothstep(1.-.45*mood.x,.55-.4*mood.x,k);
    // Whatever would lie between her face and the camera is clear.
    vec3 sight=normalize(brow-cameraPosition),off=p-cameraPosition;
    alpha*=smoothstep(.11,.27,length(off-sight*dot(off,sight))/size);
    paint=vec3(k,side,wide);
  `,
    {
      code: bellGLSL + `uniform vec3 trail[${scarf}],brow;`,
      fragmentCode: normals + 'uniform vec4 acts,glow;uniform float struck;',
      material: veil,
      order: 2,
      fragment: /* glsl */ `
    vec3 n=viewNormal(at),v=normalize(cameraPosition-at);
    float rim=pow(1.-sat(dot(n,v)),2.),edge=pow(abs(paint.y),9.);
    float rib=pow(.5+.5*cos(paint.y*26.+2.*sin(9.*paint.x)),6.);
    vec3 to=glow.xyz-at;
    float warm=glow.w/(.6+.14*dot(to,to));
    vec3 tint=mix(dye[2],mix(dye[2],dye[0],.55),paint.x);
    vec3 c=tint*(.1+.5*rim+.75*edge+.2*rib+.6*bell(6.*(paint.x-.7*struck))*exp(-1.4*struck));
    c+=vec3(1.,.55,.22)*warm*(.12+.5*rim+.5*edge);
    c=mix(c,vec3(1.,.5,.2)*(.12+.5*rim+.7*edge),acts.y);
    gl_FragColor=vec4(c*alpha,alpha*mix(.12+.25*rim,.55,acts.y));
  `,
    },
  );
}

export const moonbell = gradual(function* (models, seed) {
  const w = studio(models, seed, 'moonbell', { bloom: 0.13, exposure: 0.95 });
  w.palette([0x3067ef, 0x36f7e7, 0xff8f7a], [0x6043f8, 0x4fe8ff, 0xff7fa8], [0x1d8ff7, 0xa9b8ff, 0xff6f9c]);
  const tale = new Tale(w);
  const parts = yield* maiden();
  yield;
  sea(w);
  figure(w, bellGLSL, parts);
  bells(w);
  horseshoes(w);
  yield;
  fringe(w);
  veiled(w);
  // Grains flow through the canals of the gown.
  scatter(
    w,
    1800,
    /* glsl */ `
    float x=fract(id*.23428+swift*.037),a=tau*fract(id*.71309+.004*D.x);
    vec4 seeds=A;
    animal(${solo});
    x+=.496*partAt(2.,x,a/tau)*x*(1.-x);
    p=place(shell(a,x)*(.971+.039*seeds.x));
    size=.02+.015*seeds.y;
    paint=mix(mix(dye[2],dye[1],.5+.45*seeds.w),vec3(1.,.7,.35),.8*acts.y);
    alpha=falloff(x)*(.188+.57*lightBand(idx)+.44*lightLevel.z)*(1.-.75*acts.y);
  `,
    { code: bellGLSL, points: true },
  );
  w.updates.push((_, fraction) => tale.show(fraction));
  w.hero = () => {
    const { seats, acts } = w.uniforms;
    const n = acts.value.y > 0.5 ? golden : solo;
    const { x, y, z, w: size } = seats.value[n];
    return { at: [x, y, z], radius: size * (n ? 0.95 : 1), turn: 0.153 * w.time };
  };
  return w;
});
