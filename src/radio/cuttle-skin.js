import { sheet } from './stage.js';
import { globe, normals } from './ocean.js';
import { sayGLSL } from './cuttle-words.js';
import { fins } from './cuttle-gait.js';

// Two performers, ten that nobody has seen yet, and the one that they
// all took for the ground.
export const cast = 13;
export const giant = cast - 1;
export const ground = -1.35;

// The shadow that one of them throws on the ground. Hidden, it keeps only the
// soft dark line where it touches down.
export const shade = /* glsl */ `
uniform vec4 places[${cast}],moods[${cast}],airs[${cast}];
const float GROUND=${ground.toFixed(2)};
float shadeOf(int i,vec2 q){
  vec4 a=places[i];
  if(a.y<-9.||a.w<=0.)return 1.;
  float yaw=moods[i].w,flat1=moods[i].z,high=max(0.,a.y-GROUND);
  vec2 d=q-a.xz-vec2(.35,-.3)*high*(1.-.55*flat1);
  d=vec2(cos(yaw)*d.x-sin(yaw)*d.y,sin(yaw)*d.x+cos(yaw)*d.y)/a.w;
  // A long back, and arms that taper away from it.
  float r=min(length((d-vec2(-.75,0.))/vec2(2.5,1.75)),length((d-vec2(1.7,0.))/vec2(1.75,1.)));
  return 1.-airs[i].z*mix(.74,.5,flat1)*smoothstep(1.12+.1*flat1,.45+.32*flat1,r);
}
`;

const swim = /* glsl */ `
uniform vec4 places[${cast}],wasAt[${cast}],moods[${cast}],airs[${cast}],poses[${cast}],stroke[${cast}];
uniform mat4 wasView;
varying vec4 seen,under,worn,wornUnder,mood,air;
varying float firm;
varying vec3 kin,spot;
uniform sampler2D finTable;
uniform float finBeat;
int who;

// Every mesh is drawn once for each animal. Its own number is id.
void role(int parts){who=idx/parts;idx=idx%parts;id=float(idx);}
float girth(float x){return 1.62*pow(max(x,0.),.52)*pow(max(1.-x,0.),.27);}
varying vec3 facing;
// Turned as the body is turned.
vec3 posed(vec3 q){
  float yaw=moods[who].w,lag=float(who)*1.7,alive=1.-.85*moods[who].z;
  q.yz=turn(alive*.1*sin(.5*swift+lag)-.16-poses[who].y)*q.yz;
  q.xy=turn(-.05-.12*airs[who].w-poses[who].x)*q.xy;
  return vec3(cos(yaw)*q.x+sin(yaw)*q.z,q.y,-sin(yaw)*q.x+cos(yaw)*q.z);
}
vec3 carry(vec3 q,vec4 at0){
  float lag=float(who)*1.7,alive=1.-.85*moods[who].z;
  q.y+=alive*(.05*sin(1.1*swift+1.1*q.x+lag)+.05*airs[who].w*sin(9.*swift+q.x));
  return at0.xyz+at0.w*posed(q);
}
vec3 cruise(vec3 q){
  mood=moods[who];
  air=airs[who];
  // Which one it is, where a glimpse of color crosses it, how big it is.
  kin=vec3(float(who),poses[who].w,places[who].w);
  vec3 p=carry(q,places[who]);
  // Where the ground lies behind it from here, and right below it; then the
  // same for the place that it came from.
  mat4 eye=projectionMatrix*viewMatrix;
  spot=p;
  seen=eye*vec4(p,1.);
  under=eye*vec4(p.x,${ground.toFixed(2)},p.z,1.);
  vec3 o=carry(q,wasAt[who]);
  worn=wasView*vec4(o,1.);
  wornUnder=wasView*vec4(o.x,${ground.toFixed(2)},o.z,1.);
  if(places[who].y<-9.)p=vec3(0.,-90.,0.);
  return p;
}
// The side fins' wave as the network of a filmed giant cuttlefish paints it (two
// fins to choose from: rows 0 and 32), neck to tail, at its own slow beat and
// quicker over the water it covers. side: 1 or -1.
float finWave(float x,float side){
  float wide=1.-.72*mood.z;
  float at=fract(swift/finBeat+.48*stroke[who].x+.37*float(who)+.02*inflect.z),row=at*32.;
  float s=clamp((x-.08)/.7,0.,1.)*14.;
  int i=int(min(s,13.)),a=int(row)%32,b=(a+1)%32,half_=side>0.?0:32;
  float f=s-float(i);
  float wave=mix(mix(texelFetch(finTable,ivec2(i,half_+a),0).r,texelFetch(finTable,ivec2(i+1,half_+a),0).r,f),
                 mix(texelFetch(finTable,ivec2(i,half_+b),0).r,texelFetch(finTable,ivec2(i+1,half_+b),0).r,f),fract(row));
  return wide*1.7*tanh(.68*wave);
}
// Broad and low, blunt at the shoulders.
vec3 mantle(float x,float a){
  float r=girth(x)*(1.+.02*sin(1.7*swift+float(who)));
  return vec3(-2.62+3.3*x,.55*r*cos(a)+.08*sin(3.*x),1.08*r*sin(a));
}
`;

// The skin has three coats: the ground as it is here and now, the ground it
// brought along from the last place, and its own colors. One wave runs over the
// whole animal and changes the one for the other.
const coat = /* glsl */ `
${normals}
${shade}
uniform sampler2D reefNow,reefWas;
varying vec4 seen,under,worn,wornUnder,mood,air;
varying float firm;
varying vec3 kin,facing,spot;
vec3 warp(vec3 c){return min(c,vec3(3.));}
// Beyond the edge of the picture the ground goes on as in a mirror.
vec2 spotOn(vec4 p){
  vec2 q=.5+.5*p.xy/p.w;
  q=.998-abs(.996-abs(q-.002));
  return clamp(q,.002,.998);
}
// It paints on its back the ground that lies under it. Flat on the ground, it
// paints nearly what is behind it from here: a swelling in the tiles that comes
// and goes with its breath, and runs out smoothly toward the edge.
vec3 groundOn(float open){
  float swell=air.z*(.18+.07*sin(1.1*swift+1.7*kin.x));
  float drape=mix(1.,swell*firm*smoothstep(0.,.75,open),mood.z);
  vec3 old=warp(1.6*texture2D(reefWas,spotOn(mix(worn,wornUnder,drape))).rgb);
  if(mood.y<.004)return old;
  // Its own shadow is not part of the pattern, except where it thins out.
  vec3 ray=vec3(spot.x,mix(spot.y,GROUND,drape),spot.z)-cameraPosition;
  vec2 q=cameraPosition.xz+ray.xz*(GROUND-cameraPosition.y)/min(ray.y,-.01);
  float dark=mix(shadeOf(int(kin.x+.5),q),1.,mood.z*(1.-.7*firm));
  return mix(old,warp(texture2D(reefNow,spotOn(mix(seen,under,drape))).rgb/max(.3,dark)),mood.y);
}
float zebra(vec2 b,float sharp){
  float v=sin(8.5*b.x+1.1*sin(2.6*b.y)+3.4*noise(b*vec2(1.3,2.1)+salt));
  return smoothstep(-sharp,sharp,v);
}
// What it has to say. b: along the body, across it. wide: half its width there.
vec3 display(vec2 b,float wide,float part){
  int kind=int(air.x+.5);
  // Each has its own moment, so that a signal travels through the crowd.
  float T=swift-.37*kin.x;
  float mottle=fbm(b*2.3+salt);
  vec3 warm=mix(dye[0],dye[1],smoothstep(.3,.62,mottle));
  // Bone, not white; and no color as clean as paint.
  vec3 pale=mix(.55*dye[2],vec3(.5,.4,.27),.68);
  vec3 ink=dye[0]*vec3(.13,.08,.16);
  warm=mix(warm,mix(dye[1],dye[2],.45),.5*fract(kin.x*.381));
  vec3 c;
  if(kind==0){
    // Passing clouds. It is how they hypnotize a crab.
    float w=.5+.5*sin(2.3*b.x+.8*abs(b.y)+.9*mottle-3.1*T);
    float cloud=smoothstep(.22,.72,w);
    c=mix(ink,mix(warm,dye[1],.4)*1.25,cloud);
    c=mix(c,pale,(1.-zebra(b,.25))*cloud*.8);
    c+=dye[2]*.9*bell((w-.47)*9.);
  }else if(kind==1){
    // Rings that open from the middle of its back.
    float r=length((b-vec2(-.95,0.))*vec2(.8,1.15));
    float w=5.6*r-3.*T-1.7*travel+.35*sin(6.*atan(b.y,b.x+.95));
    float s=sin(w);
    c=mix(ink,warm*1.2,smoothstep(-.5,.1,s));
    c=mix(c,pale,smoothstep(.55,.8,s));
    c+=dye[1]*.7*bell((s-.45)*7.);
  }else if(kind==2){
    // Twelve stripes across the back: the song, as it is played.
    float n=(b.x+2.45+.12*b.y*b.y)/3.*12.;
    int lane=int(clamp(floor(n),0.,11.));
    float level=.08+1.*beat(lane);
    float y=abs(b.y)/max(wide,.1),across=fract(n)-.5;
    // Rounded ends, and a bright drop that rides on each of them.
    float d=length(vec2(across*.13,max(0.,y-level+.06)));
    float on=smoothstep(.062,.045,d);
    vec3 bar=mix(dye[1],dye[2],smoothstep(.1,.8,y))*(.85+.5*bell(3.*across));
    c=ink*1.6+.07*warm;
    if(part<.5){
      c+=bar*(1.35*on+.5*bell(d*9.));
      c+=pale*bell((y-level)*13.)*bell(across*3.2)*.9;
    }else c=mix(ink*2.,mix(dye[1],dye[2],.5+.5*sin(5.*b.x-3.*T)),.25+.75*lightBand(int(6.+3.*abs(b.x))));
  }else{
    // Two faces: soft to the one it courts, fierce to its rival.
    float side=smoothstep(-.03,.03,b.y+.04*sin(5.*b.x));
    float throb=.5+.5*sin(3.*b.x+2.2*T);
    vec2 g=b*4.2;
    g.x+=.5*mod(floor(g.y),2.);
    float dots=smoothstep(.34,.22,length(fract(g)-.5));
    // Velvet, marbled darker, with rings of light on it.
    vec3 love=mix(dye[0]*.3+dye[1]*.16,mix(dye[1]*.7,pale,.4),smoothstep(.3,.72,mottle+.16*throb));
    love=mix(love,ink,.75*smoothstep(.3,.62,fbm(b*vec2(3.2,4.4)+9.)-.14*throb));
    love=mix(love,mix(dye[1],dye[2],.5)*1.15,dots*(.35+.65*throb));
    vec3 war=mix(vec3(.02,.012,.03),pale*1.05,zebra(b*1.15+vec2(-.35*T,0.),.18));
    war=mix(war,dye[0]*1.5,.5*bell(3.*(fract(.3*b.x-.42*T)-.5)));
    c=mix(war,love,side);
    c+=dye[2]*bell((b.y+.04*sin(5.*b.x))*26.)*.9;
  }
  c=mix(vec3(dot(c,vec3(.3,.6,.1))),c,.72);
  // No magenta: it goes to dark crimson, as flesh does.
  float pink=max(0.,min(c.r,c.b)-c.g);
  c-=pink*vec3(.18,-.06,.62);
  // Old scars and dark blood under the skin.
  float stain=fbm(turn(.5)*b*vec2(1.7,2.6)+7.+salt);
  c*=mix(vec3(.2,.1,.13),vec3(1.),smoothstep(.34,.6,stain));
  return c;
}
// How much of the ground it wears here.
float painted;
vec3 skin(vec2 b,float wide,float part,float thin){
  vec3 n=dot(facing,facing)>.1?normalize(facing):viewNormal(at),v=normalize(cameraPosition-at);
  vec3 key=normalize(vec3(-.42,.82,.38));
  // The outline is that of the body, not of every crease on it.
  float rim=1.-sat(dot(n,v));
  // Fine folds and warts, in the light and not only in the color.
  vec2 pore=b*vec2(9.,11.)*(1.+.8*step(1.6,kin.z));
  float far=1.-smoothstep(.2,.6,fwidth(pore.x)+fwidth(pore.y));
  float w0=0.,w1=0.,w2=0.;
  if(far>.01&&thin<.05){w0=noise(pore);w1=noise(pore+vec2(.35,0.));w2=noise(pore+vec2(0.,.35));}
  float wart=smoothstep(.55,.85,w0);
  n=normalize(n+far*(1.-.85*mood.z)*(1.-thin)*1.5*vec3(w0-w1,.12*(w0-.5),w0-w2));
  // Deep creases between leathery plates, on the body and not on thin parts.
  float fold=0.;
  if(thin<.05&&mood.z<.99){
    vec2 k0=b*vec2(2.1,6.4)+noise(b*3.7);
    float f0=abs(noise(k0)-.5),f1=abs(noise(k0+vec2(.14,0.))-.5),f2=abs(noise(k0+vec2(0.,.14))-.5);
    fold=smoothstep(.1,.0,f0)*(1.-mood.z);
    n=normalize(n-(1.-mood.z)*3.2*vec3(smoothstep(0.,.16,f1)-smoothstep(0.,.16,f0),0.,smoothstep(0.,.16,f2)-smoothstep(0.,.16,f0))*.35);
  }
  // Pigment cells.
  float fine=1.+1.3*step(1.6,kin.z);
  vec2 cell=b*17.*fine+1.5*vec2(noise(b*7.),noise(b.yx*7.+4.));
  cell.x+=.5*mod(floor(cell.y),2.);
  float own=hash21(floor(cell)+floor(part*7.)+salt);
  float dot0=length(fract(cell)-.5);
  // The wave runs from the tail to the tips of the arms: ground behind it,
  // color before it, a bright line between them.
  float along=(b.x+2.75)/6.1+.022*sin(3.4*b.y+1.3*swift)+.05*(noise(b*1.6+salt)-.5);
  float ahead=along-mix(-.16,1.2,mood.x);
  // Over one that lies flat it creeps like damp, with no edge to cut it in two.
  float creep=mix(.006,.13,mood.z*mood.z);
  float cloak=1.-smoothstep(-creep,creep,ahead);
  vec3 ground=groundOn(1.-rim);
  float d=sat(.3+.75*dot(n,key));
  // Painted on a body it catches the light. Hidden, it does not.
  float grain=noise(turn(.9)*b*31.);
  vec3 body=ground*(.42+1.05*d*d)*(.9+.2*grain)*(1.-.3*rim*rim)+.09*pow(rim,3.)*vec3(.5,.9,1.);
  // Lying still it is only a little rounder than the ground.
  vec3 dress=mix(body,ground*mix(1.,(.5+.66*d)*(1.-(.45-.3*step(.5,part))*rim*rim),.72*air.z*max(firm,.25)),mood.z);
  // What would lie under the ground is not there.
  if(cloak*mood.z>.5&&at.y<GROUND)discard;
  // A strong beat lets a band of its colors slip through.
  cloak*=1.-.8*bell((along-kin.y)*11.);
  // Where nothing but the ground shows, its own colors need no working out.
  vec3 c=vec3(0.);
  if(cloak<.996){
  c=display(b,wide,part);
  float talk=mix(.34,1.,air.y);
  c=mix(dye[0]*.22+.25*c,c,talk);
  c*=.9+.2*grain;
  // Fine freckles, and a pale belly.
  c*=.76+.4*fbm(turn(.6)*b*21.);
  c=mix(c,vec3(.5,.56,.54)*(.3+.7*c),.6*smoothstep(-.1,-.75,n.y));
  c+=dye[2]*.24*smoothstep(.22,.05,dot0)*step(.72,own)*(.4+punch.z);
  c*=(.8+.45*wart*far)*(1.-.62*fold);
  c*=.05+.86*d*d;
  c+=c*.25*rim;
  c+=mix(vec3(.2,.6,1.),dye[2],.3)*rim*rim*.4*(.5+.5*n.y);
  c+=ground*.35*thin*rim;
  }
  c=mix(c,dress,cloak);
  float wet=pow(sat(dot(n,normalize(v+key))),24.)*smoothstep(.25,.8,noise(turn(.7)*b*vec2(9.,14.)));
  c+=wet*vec3(.8,.95,1.)*.24*(1.-.75*step(.5,part))*(1.-fold)*(1.-mood.z)*(1.-.75*cloak);
  painted=cloak;
  // The front: a white hot thread with a rainbow of thin film in its wake.
  float live=smoothstep(0.,.04,mood.x)*smoothstep(1.,.96,mood.x)*(1.-.85*mood.z);
  ahead*=mix(1.,2.2,step(1.6,kin.z));
  float wake=sat(1.+ahead*8.)*step(ahead,0.),before=sat(1.-ahead*11.)*step(0.,ahead);
  vec3 film=.5+.5*cos(tau*(-ahead*6.5+vec3(0.,.33,.67))+.8);
  c+=live*(wake*wake*(.04*film+.26*film*mix(dye[1],dye[2],.5))+.35*before*before*before*dye[2]);
  c=mix(c,mix(dye[2],vec3(1.,.97,.86),.6)*1.5,live*bell(ahead*110.));
  // Lying down, it has no edge: skin gives way to the very ground behind it,
  // low down where sand has drifted against it, at the brim of its back, and
  // toward the hem of its fins.
  float hid=mood.z*cloak;
  if(hid>.01){
    float low=(at.y-GROUND)/kin.z+.12*(noise(at.xz*5.)-.5);
    float sunk=1.-smoothstep(.03,.3,low);
    sunk=max(sunk,smoothstep(.34,.76,rim));
    // The arms sink in toward their tips.
    // At last they are gone, or they would cut pieces out of the head.
    if(thin>.1&&thin<.5){
      sunk=1.;
      hid=cloak*smoothstep(0.,.72,mood.z);
      if(mood.z*cloak>.9)discard;
    }
    if(thin>.5)sunk=max(sunk,smoothstep(.1,.8,alpha));
    c=mix(c,texture2D(reefNow,spotOn(seen)).rgb,hid*sunk);
  }
  return c;
}
`;

export function dress(w) {
  Object.assign(w.uniforms, fins(w));
  const look = { code: swim + globe, fragmentCode: coat };
  sheet(
    w,
    cast,
    112,
    56,
    `
    role(1);
    float x=st.x,a=tau*st.y;
    // The tiles swell on the back only, and are true again where the fins begin.
    firm=smoothstep(.05,.6,cos(a))*smoothstep(1.,.68,x)*smoothstep(0.,.2,x);
    vec3 q=mantle(x,a);
    vec4 cells=fieldAt(neuralA,field1,16,vec2(q.x*2.3,q.z*2.+.05*swift));
    // The skin can raise itself in points, to be as rough as the reef.
    q.y+=(.02+.03*mood.x)*cells.x*sin(pi*x)*step(0.,cos(a));
    p=cruise(q);
    float e=.01,slope=(girth(min(x+e,.995))-girth(max(x-e,.005)))/(3.3*2.*e);
    facing=posed(normalize(vec3(-clamp(slope,-3.,3.)*.75,cos(a)/.55,sin(a)/1.08)));
    paint=vec3(q.x,q.z,1.08*girth(x));
    alpha=a;
  `,
    {
      ...look,
      fragmentCode: coat + sayGLSL,
      fragment: 'gl_FragColor=vec4(spoken(skin(paint.xy,paint.z,0.,0.),paint.xy,alpha),1.);',
    },
  );
  // Spikes of skin that it raises on its back and brow, and lays flat to hide.
  sheet(
    w,
    cast * 30,
    7,
    6,
    `
    role(30);
    firm=.3;
    float h=fract(id*.61803+.37*float(who)),g=fract(id*.7549),x=st.x,a=tau*st.y;
    mood=moods[who];
    float s=mod(id,2.)*2.-1.;
    vec3 root,out0;
    if(idx<22){
      // Two broken rows along the back and one along each shoulder.
      float along=.12+.8*(floor(id*.5)+.3+.5*h)/11.;
      float round0=s*(idx%4<2?.24+.16*g:1.12+.2*g);
      root=mantle(along,round0);
      out0=normalize(vec3(-.35,cos(round0)/.55,sin(round0)/1.08));
    }else{
      // Horns over the eyes.
      float k=floor((id-22.)*.5);
      out0=normalize(vec3(.5*(k-1.6),.9,.55*s));
      root=out0*vec3(.4,.3,.27)+vec3(1.12,.2,.56*s);
    }
    float up=1.-mood.z;
    float long0=(.1+.17*h)*(idx<22?1.:.85)*up;
    vec3 e=normalize(cross(out0,vec3(.2,.1,1.))),f=cross(out0,e);
    vec3 q=root-.03*out0+out0*long0*x+vec3(-.6*long0*x*x,0.,.05*sin(1.6*swift+id)*x*x);
    q+=(cos(a)*e*1.5+sin(a)*f*.7)*(.07+.03*g)*up*(1.-x)*(1.-.35*x);
    p=cruise(q);
    facing=posed(normalize(cos(a)*e+sin(a)*f+.5*out0));
    paint=vec3(root.x,root.z,1.);
    alpha=x;
  `,
    {
      ...look,
      fragment: `
      if(mood.z>.9)discard;
      vec3 c=skin(paint.xy,paint.z,1.,.2);
      gl_FragColor=vec4(c*(.62+.65*alpha),1.);
    `,
    },
  );
  // One long fin on either side, thin enough to see through.
  sheet(
    w,
    cast * 2,
    150,
    8,
    `
    role(2);
    firm=0.;
    float x=.015+.965*st.x,k=st.y,s=2.*id-1.;
    vec3 q=mantle(x,s*pi*.5);
    mood=moods[who];
    float wave=finWave(x,s);
    float wide=(.38+.05*C.z)*smoothstep(-.03,.34,st.x)*smoothstep(1.,.82,st.x)*(1.+.12*punch.y)*(1.+.08*wave);
    q.z+=s*(wide*k-.05);
    q.x-=.24*k*(1.-st.x);
    q.y+=-.03+wide*k*(.52*wave-.12);
    p=cruise(q);
    // It carries on the pattern of the flank, drawn out toward the hem.
    vec3 q0=q;q0.z=s*(abs(mantle(x,s*pi*.5).z)+.22*wide*k);
    vec3 c0=carry(q0,places[who]),o0=carry(q0,wasAt[who]);
    under=projectionMatrix*viewMatrix*vec4(c0.x,${ground.toFixed(2)},c0.z,1.);
    wornUnder=wasView*vec4(o0.x,${ground.toFixed(2)},o0.z,1.);
    // At its root the fin leans as the flank does, so that no line shows.
    float along=(finWave(x+.02,s)-finWave(x-.02,s))/(.04*3.3);
    facing=posed(normalize(mix(vec3(0.,.1,s),vec3(-.52*wide*k*along,1.,-s*(.52*wave-.12)),(.08+.4*smoothstep(.0,.9,k)))));
    paint=vec3(q.x,q.z,wave);
    alpha=k;
  `,
    {
      ...look,
      fragment: `
      float k=alpha;
      vec3 c=skin(paint.xy,1.4,0.,1.);
      vec3 through=groundOn(0.);
      float ray=.5+.5*sin(190.*st.x);
      float own=1.-painted;
      vec3 film=mix(through,dye[1],.3)*(.5+.3*ray)+dye[2]*(.8*bell(18.*(k-.94))+.5*bell(16.*(k-.1)));
      c=mix(c,mix(film,c,.35),smoothstep(.0,.35,k)*own);
      // Wearing the ground it is still a fin: thin, ribbed, a paler hem, and in
      // its own shade below the flank. Lying down it is nothing at all.
      float shown=painted*(1.-mood.z);
      float ribs=mix(.5,.5+.5*sin(150.*st.x+2.*k),1.-smoothstep(.3,.9,fwidth(st.x)*150.));
      c*=mix(1.,.42+.34*ribs*(1.-.5*k)+.5*bell(13.*(k-.97)),shown*smoothstep(.02,.3,k));
      gl_FragColor=vec4(c,1.);
    `,
    },
  );
  sheet(
    w,
    cast * 3,
    52,
    40,
    `
    role(3);
    vec3 q=orb(st);
    firm=idx==0?smoothstep(-.7,.1,q.x)*smoothstep(-.1,.4,q.y):.4;
    float s=2.*id-3.;
    // The head, and a brow over each eye.
    facing=posed(normalize(q/(idx==0?vec3(.74,.47,.8):vec3(.4,.3,.27))));
    if(idx==0)q=q*vec3(.74,.47,.8)+vec3(1.02,.02,0.);
    else q=q*vec3(.4,.3,.27)+vec3(1.12,.2,.56*s);
    p=cruise(q);
    paint=vec3(q.x,q.z,.9);
  `,
    { ...look, fragment: 'gl_FragColor=vec4(skin(paint.xy,paint.z,1.,0.),1.);' },
  );
  // Eight arms in a loose bunch, and the first pair held up while it speaks.
  sheet(
    w,
    cast * 8,
    44,
    20,
    `
    role(8);
    int j=idx%4;
    firm=0.;
    float side=idx<4?-1.:1.;
    mood=moods[who];
    float x=st.x,a=tau*st.y;
    float show=(1.-mood.x)*airs[who].y;
    float sway=.7*swift+1.9*float(j)+side+float(who);
    float angle=side*(.32+.72*float(j));
    float fan=1.+.8*poses[who].z;
    float wide=.33+.1*B.x;
    float reach=1.5+.24*float(3-j)*.5+.12*C.x+.16*partAt(2.,x,id*.12);
    vec3 q=vec3(1.45+reach*x,
      .02+wide*.72*cos(angle)*(1.-.45*x)-.62*x*x+.07*sin(sway+4.*x)*x,
      wide*fan*sin(angle)*(1.+.75*x)+.1*sin(sway*.8+3.*x)*x);
    if(j==0){
      // Raised and curled, like a pair of question marks.
      float up=max(show,poses[who].z)*smoothstep(.1,.9,x);
      q.y+=1.25*up+.12*sin(1.7*swift+side)*up;
      q.x-=.75*up*x;
      q.z+=side*.2*up;
    }
    // At rest they lie on the ground.
    float bottom=(${ground.toFixed(2)}-places[who].y)/max(places[who].w,.01);
    // A sleeper under the sand takes its arms down with it.
    if(who>1&&who<${giant})bottom=min(bottom,-.36-.1/max(places[who].w,.01));
    q.y=mix(q.y,max(q.y,bottom+.14),mood.z);
    float r=(j==3?.17:.135)*pow(1.-x,.75)+.012;
    q.y+=r*sin(a);
    q.z+=r*cos(a);
    p=cruise(q);
    facing=posed(vec3(0.,sin(a),cos(a)));
    paint=vec3(q.x,q.z,1.);
    alpha=x;
  `,
    { ...look, fragment: 'gl_FragColor=vec4(skin(paint.xy,paint.z,1.,.2),1.);' },
  );
  // The one thing it cannot hide. Its pupil is a W in a narrow dark slit under
  // a heavy, slanting fold of skin.
  sheet(
    w,
    cast * 2,
    40,
    30,
    `
    role(2);
    firm=.4;
    float s=2.*id-1.;
    vec3 q=orb(st);
    facing=posed(normalize(vec3(q.x,q.y,1.3*q.z)));
    paint=vec3(q.x,q.y,q.z*s);
    float open=airs[who].z;
    q=q*vec3(.27,.2,.13)*(.2+.8*open);
    q.yz=turn(-.45*s)*q.yz;
    p=cruise(q+vec3(1.16,.25,.735*s));
    // The way to us, as this eye has it.
    float yaw=moods[who].w;
    vec3 d=cameraPosition-p;
    d=vec3(cos(yaw)*d.x-sin(yaw)*d.z,d.y,sin(yaw)*d.x+cos(yaw)*d.z);
    d.xy=turn(.05+poses[who].x)*d.xy;
    d.yz=turn(.45*s)*d.yz;
    look=normalize(vec3(d.xy,d.z*s));
    // And the way to whoever comes by.
    d=quarry.xyz-p;
    d=vec3(cos(yaw)*d.x-sin(yaw)*d.z,d.y,sin(yaw)*d.x+cos(yaw)*d.z);
    d.xy=turn(.05+poses[who].x)*d.xy;
    d.yz=turn(.45*s)*d.yz;
    toward=normalize(vec3(d.xy,d.z*s)).xy;
    alpha=open;
  `,
    {
      code: look.code + 'uniform vec4 quarry;varying vec3 look;varying vec2 toward;',
      fragmentCode: coat + 'uniform vec4 quarry;varying vec3 look;varying vec2 toward;',
      fragment: `
      if(paint.z<0.)discard;
      if(kin.x>1.5&&kin.x<${giant - 0.5}&&mood.z>.5&&at.y<GROUND)discard;
      vec2 q=paint.xy;
      float r=length(q),big=step(1.6,kin.z);
      float own=2.399*kin.x;
      float shut=pow(.5+.5*sin(.83*swift+own+1.3*cos(.31*swift+own)),60.);
      // Hidden, it is all eyes.
      float open=alpha*(1.-shut)*(1.+.22*mood.z);
      float up=mix(-.12,.5,open)-.34*q.x*q.x*open-.2*q.x*open,low=mix(-.12,-.62,open)+.46*q.x*q.x*open;
      float lid=max(q.y-up,low-q.y);
      vec3 ground=groundOn(.6);
      vec3 skin0=skin(vec2(1.16+.31*q.x,.75),.9,1.,0.);
      // The iris lies deep behind a clear dome, and looks about.
      float dome=sqrt(max(0.,1.-r*r));
      vec2 gaze=vec2(.11*sin(.37*swift+own)+.09*sin(1.3*swift+own),.05*sin(.53*swift+own));
      gaze=mix(gaze,toward*vec2(.36,.1),quarry.w*mood.z);
      vec2 i=q-look.xy*.3*dome-gaze*(.4+.6*min(open,1.));
      float ri=length(i),t=atan(i.y,i.x);
      float streak=.55*noise(vec2(t*13.,ri*3.+own))+.45*noise(vec2(t*31.,ri*5.));
      vec3 gold=mix(vec3(.05,.012,.008),vec3(.62,.24,.05),smoothstep(.3,.95,streak));
      vec3 iris=mix(gold,vec3(.07,.022,.016)*(.3+.9*streak),smoothstep(.38,.8,ri));
      iris*=.4+.9*smoothstep(1.,.3,ri);
      // Light falls in from above and gathers at the bottom.
      iris*=.3+1.5*smoothstep(.35,-.6,i.y);
      iris=mix(iris,ground*(.55+.5*smoothstep(.5,-.6,i.y))+.015,.38*mood.z);
      // The pupil is a wide W that opens with the music.
      float wide=.13*(1.-.3*mood.z)+.13*punch.x*(1.-mood.z)+.02*sin(.7*swift+own);
      float mid=.15*cos(i.x*8.2)-.04+.2*i.x*i.x,ends=sqrt(max(0.,1.-sq(i.x/.76)));
      // Distance across the band, so that it is as wide on its slopes.
      float in1=abs(i.y-mid)/sqrt(1.+sq(.95*sin(i.x*8.2)))-wide*(.55+.45*ends)+.5*max(0.,abs(i.x)-.66);
      vec3 c=mix(iris,vec3(1.,.66,.26)*(.2+streak),bell((in1-.05)*13.)*.4*ends*(1.-.6*mood.z));
      c=mix(vec3(.004,.006,.014),c,smoothstep(-.045,.06,in1));
      c=mix(c,vec3(.008,.012,.02),smoothstep(.72,.98,r)*(1.-.5*mood.z));
      // Under the upper lid it is dark.
      c*=mix(.08,1.,smoothstep(.0,.42,up-q.y));
      // A wet dome: the bright surface of the sea, its rim, and a soft glint.
      vec3 dir=normalize(vec3(q*vec2(1.,1.1),dome+.15));
      float fres=pow(1.-sat(dot(dir,look)),3.);
      c+=vec3(.08,.26,.32)*fres*.4;
      vec2 g=q-vec2(-.22,.12)-.12*look.xy;
      float pane=smoothstep(.075,.04,length(g*vec2(1.,1.5)));
      c+=vec3(.85,1.,1.)*(1.1*pane+.1*bell(6.*length(g)))*(1.-.45*mood.z);
      c+=vec3(.4,.75,.8)*.12*bell(9.*length(q-vec2(.3,-.32)))*(1.-.5*mood.z);
      // The lids: a thick soft fold with a wet edge.
      float fold=smoothstep(.0,.3,lid);
      vec3 flesh=skin0*mix(mix(.55,1.15,fold),1.,mood.z);
      flesh+=(1.-mood.z)*vec3(.5,.7,.7)*.16*bell((lid-.05)*26.);
      // Wrinkles run round it.
      flesh*=1.-(1.-mood.z)*.5*smoothstep(.55,1.,.5+.5*sin(lid*52.+5.*noise(q*4.+own)))*smoothstep(.04,.14,lid);
      flesh*=1.-(.5-.32*mood.z)*bell(lid*22.);
      c=mix(c,flesh,smoothstep(-.012,.012,lid));
      if(alpha<.02)c=skin0;
      // Hidden, the eye on the far side does not show its rim.
      c=mix(c,texture2D(reefNow,spotOn(seen)).rgb,mood.z*painted*smoothstep(.34,.12,look.z));
      gl_FragColor=vec4(c,1.);
    `,
    },
  );
}
