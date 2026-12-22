import { sheet } from './stage.js';
import { globe, normals } from './ocean.js';

// Two performers and eight that nobody has seen yet.
export const cast = 10;

const swim = /* glsl */ `
uniform vec4 places[${cast}],wasAt[${cast}],moods[${cast}],airs[${cast}];
uniform mat4 wasView;
varying vec4 seen,worn,mood,air;
int who;
// Every mesh is drawn once for each animal. Its own number is id.
void role(int parts){who=idx/parts;idx=idx%parts;id=float(idx);}
float girth(float x){return 1.62*pow(max(x,0.),.52)*pow(max(1.-x,0.),.27);}
vec3 carry(vec3 q,vec4 at0){
  float yaw=moods[who].w,s=at0.w;
  float lag=float(who)*1.7,alive=1.-.85*moods[who].z;
  q.y+=alive*(.05*sin(1.1*swift+1.1*q.x+lag)+.05*airs[who].w*sin(9.*swift+q.x));
  q.yz=turn(alive*.1*sin(.5*swift+lag)-.16)*q.yz;
  q.xy=turn(-.05-.12*airs[who].w)*q.xy;
  q.xz=vec2(cos(yaw)*q.x+sin(yaw)*q.z,-sin(yaw)*q.x+cos(yaw)*q.z);
  return at0.xyz+s*q;
}
vec3 cruise(vec3 q){
  mood=moods[who];
  air=airs[who];
  vec3 p=carry(q,places[who]);
  seen=projectionMatrix*viewMatrix*vec4(p,1.);
  worn=wasView*vec4(carry(q,wasAt[who]),1.);
  if(places[who].y<-9.)p=vec3(0.,-90.,0.);
  return p;
}
float finWave(float x){
  float wide=1.-.72*mood.z;
  return wide*sin(17.*x-4.6*swift+float(who)+.5*sin(5.*x)+.4*inflect.z);
}
// Broad and low, blunt at the shoulders.
vec3 mantle(float x,float a){
  float r=girth(x)*(1.+.02*sin(1.7*swift+float(who)));
  return vec3(-2.62+3.3*x,.55*r*cos(a)+.08*sin(3.*x),1.08*r*sin(a));
}
`;

// The skin has three coats: the ground as it is here and now, the ground it
// brought along from the last place, and its own colors. Single pigment cells
// change over from one to the next.
const coat = /* glsl */ `
${normals}
uniform sampler2D reefNow,reefWas;
varying vec4 seen,worn,mood,air;
vec2 spotOn(vec4 p){return .5+.5*p.xy/p.w;}
vec3 warp(vec3 c){return min(c,vec3(3.));}
float zebra(vec2 b,float sharp){
  float v=sin(8.5*b.x+1.1*sin(2.6*b.y)+3.4*noise(b*vec2(1.3,2.1)+salt));
  return smoothstep(-sharp,sharp,v);
}
// What it has to say. b: along the body, across it. wide: half its width there.
vec3 display(vec2 b,float wide,float part){
  int kind=int(air.x+.5);
  float T=swift;
  float mottle=fbm(b*2.3+salt);
  vec3 warm=mix(dye[0],dye[1],smoothstep(.3,.62,mottle));
  vec3 pale=mix(dye[2],vec3(1.,.95,.82),.4);
  vec3 ink=dye[0]*vec3(.13,.08,.16);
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
    vec3 love=mix(pale*.95,mix(dye[1],vec3(1.,.55,.6),.45),.3+.4*throb);
    love=mix(love,dye[1]*1.2,dots*(.35+.65*throb));
    vec3 war=mix(vec3(.02,.012,.03),pale*1.05,zebra(b*1.15+vec2(-.35*T,0.),.18));
    war=mix(war,dye[0]*1.5,.5*bell(3.*(fract(.3*b.x-.42*T)-.5)));
    c=mix(war,love,side);
    c+=dye[2]*bell((b.y+.04*sin(5.*b.x))*26.)*.9;
  }
  return c;
}
vec3 skin(vec2 b,float wide,float part,float thin){
  vec3 n=viewNormal(at),v=normalize(cameraPosition-at);
  vec3 key=normalize(vec3(-.42,.82,.38));
  // Pigment cells, each with its own moment.
  vec2 cell=b*vec2(17.,17.)+1.5*vec2(noise(b*7.),noise(b.yx*7.+4.));
  cell.x+=.5*mod(floor(cell.y),2.);
  float own=hash21(floor(cell)+floor(part*7.)+salt);
  float dot0=length(fract(cell)-.5);
  float turnAt=.4*own+.22*fbm(b*3.)+.38*sat(.45-.17*b.x);
  float cloak=smoothstep(turnAt*.86,turnAt*.86+.14,mood.x);
  vec3 view=(viewMatrix*vec4(n,0.)).xyz;
  vec2 bend=view.xy*(.0035+.022*(1.-mood.z));
  vec3 here=texture2D(reefNow,clamp(spotOn(seen)+bend,.002,.998)).rgb;
  vec3 old=texture2D(reefWas,clamp(spotOn(worn),.002,.998)).rgb;
  vec3 ground=warp(mix(old,here,step(.5,mood.y)));
  float d=sat(.3+.75*dot(n,key));
  float rim=1.-sat(dot(n,v));
  // Painted on a body it catches the light. Hidden, it does not.
  float grain=noise(b*31.);
  vec3 body=ground*(.3+1.05*d*d)*(.86+.28*grain)+.05*rim*rim*vec3(.3,.8,1.);
  vec3 dress=mix(body,ground,mood.z);
  vec3 c=display(b,wide,part);
  float talk=mix(.34,1.,air.y);
  c=mix(dye[0]*.22+.25*c,c,talk);
  c*=.9+.2*grain;
  c+=dye[2]*.24*smoothstep(.22,.05,dot0)*step(.72,own)*(.4+punch.z);
  c*=.13+1.02*d*d;
  c+=c*.35*rim;
  c+=mix(vec3(.2,.6,1.),dye[2],.3)*rim*rim*.4*(.5+.5*n.y);
  c+=here*.35*thin*rim;
  // Where a cell opens there is a spark of the color it opens to.
  c=mix(c,dress,cloak);
  float wet=pow(sat(dot(n,normalize(v+key))),46.);
  c+=wet*vec3(.8,.95,1.)*.6*(1.-mood.z);
  float busy=cloak*(1.-cloak)*4.;
  c+=busy*dye[2]*.3*smoothstep(.45,.1,dot0);
  return c;
}
`;

export function dress(w) {
  const look = { code: swim + globe, fragmentCode: coat };
  sheet(
    w,
    cast,
    132,
    64,
    `
    role(1);
    float x=st.x,a=tau*st.y;
    vec3 q=mantle(x,a);
    vec4 cells=fieldAt(neuralA,field1,16,vec2(q.x*2.3,q.z*2.+.05*swift));
    // The skin can raise itself in points, to be as rough as the reef.
    q.y+=(.02+.03*mood.x)*cells.x*sin(pi*x)*step(0.,cos(a));
    p=cruise(q);
    paint=vec3(q.x,q.z,1.08*girth(x));
  `,
    { ...look, fragment: 'gl_FragColor=vec4(skin(paint.xy,paint.z,0.,0.),1.);' }
  );
  // One long fin on either side, thin enough to see through.
  sheet(
    w,
    cast * 2,
    150,
    8,
    `
    role(2);
    float x=.015+.965*st.x,k=st.y,s=2.*id-1.;
    vec3 q=mantle(x,s*pi*.5);
    mood=moods[who];
    float wave=finWave(x);
    float wide=(.34+.05*C.z)*smoothstep(0.,.12,st.x)*smoothstep(1.,.86,st.x)*(1.+.12*punch.y);
    q.z+=s*(wide*k-.05);
    q.x-=.24*k*(1.-st.x);
    q.y+=-.03+wide*k*(.52*wave-.12);
    p=cruise(q);
    paint=vec3(q.x,q.z,wave);
    alpha=k;
  `,
    {
      ...look,
      fragment: `
      float k=alpha;
      vec3 c=skin(paint.xy,1.4,0.,1.);
      vec3 through=texture2D(reefNow,clamp(spotOn(seen)+.004*paint.z*(1.-.6*mood.z),.002,.998)).rgb;
      float ray=.5+.5*sin(190.*st.x);
      float own=(1.-mood.x);
      vec3 film=mix(through,dye[1],.3)*(.5+.3*ray)+dye[2]*(.8*bell(18.*(k-.94))+.5*bell(16.*(k-.1)));
      c=mix(c,mix(film,c,.35),smoothstep(.0,.35,k)*own);
      gl_FragColor=vec4(c,1.);
    `,
    }
  );
  sheet(
    w,
    cast * 3,
    52,
    40,
    `
    role(3);
    vec3 q=orb(st);
    float s=2.*id-3.;
    // The head, and a brow over each eye.
    if(idx==0)q=q*vec3(.74,.47,.8)+vec3(1.02,.02,0.);
    else q=q*vec3(.4,.3,.27)+vec3(1.12,.2,.56*s);
    p=cruise(q);
    paint=vec3(q.x,q.z,.9);
  `,
    { ...look, fragment: 'gl_FragColor=vec4(skin(paint.xy,paint.z,1.,0.),1.);' }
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
    float side=idx<4?-1.:1.;
    mood=moods[who];
    float x=st.x,a=tau*st.y;
    float show=(1.-mood.x)*airs[who].y;
    float sway=.7*swift+1.9*float(j)+side+float(who);
    float angle=side*(.32+.72*float(j));
    float wide=.33+.1*B.x;
    float reach=1.5+.24*float(3-j)*.5+.12*C.x+.16*partAt(2.,x,id*.12);
    vec3 q=vec3(1.45+reach*x,
      .02+wide*.72*cos(angle)*(1.-.45*x)-.62*x*x+.07*sin(sway+4.*x)*x,
      wide*sin(angle)*(1.+.75*x)+.1*sin(sway*.8+3.*x)*x);
    if(j==0){
      // Raised and curled, like a pair of question marks.
      float up=show*smoothstep(.1,.9,x);
      q.y+=1.25*up+.12*sin(1.7*swift+side)*up;
      q.x-=.75*up*x;
      q.z+=side*.2*up;
    }
    float r=(j==3?.17:.135)*pow(1.-x,.75)+.012;
    q.y+=r*sin(a);
    q.z+=r*cos(a);
    p=cruise(q);
    paint=vec3(q.x,q.z,1.);
  `,
    { ...look, fragment: 'gl_FragColor=vec4(skin(paint.xy,paint.z,1.,0.),1.);' }
  );
  // The one thing it cannot hide. Its pupil is a W.
  sheet(
    w,
    cast * 2,
    36,
    26,
    `
    role(2);
    float s=2.*id-1.;
    vec3 q=orb(st);
    paint=vec3(q.x,q.y,q.z*s);
    float open=airs[who].z;
    q=q*vec3(.295,.25,.13)*(.2+.8*open);
    q.yz=turn(-.45*s)*q.yz;
    p=cruise(q+vec3(1.16,.27,.735*s));
    alpha=open;
  `,
    {
      ...look,
      fragment: `
      if(paint.z<0.)discard;
      vec2 q=paint.xy;
      float r=length(q);
      float shut=pow(.5+.5*sin(.83*swift+air.x+1.3*cos(.31*swift)),60.);
      float open=alpha*(1.-shut);
      vec3 ground=mood.y<.5?texture2D(reefWas,clamp(spotOn(worn),.002,.998)).rgb:texture2D(reefNow,clamp(spotOn(seen),.002,.998)).rgb;
      float t=atan(q.y,q.x);
      float spokes=.5+.5*sin(37.*t+3.*sin(9.*t)+7.*r);
      vec3 iris=mix(vec3(.75,.3,.05),vec3(1.5,1.05,.4),sat(.35+q.y+.4*spokes));
      iris=mix(iris,dye[2]*1.1,.2)*mix(1.,.3,smoothstep(.45,.95,r));
      // Hidden, the iris wears the ground too, and keeps a fine gold line.
      iris=mix(iris,ground*.9+.04,.86*mood.z);
      float y0=.19*cos(q.x*9.4)-.05,ends=smoothstep(.72,.56,abs(q.x));
      float thick=(.155+.05*punch.x)*ends*open;
      float in1=abs(q.y-y0)-thick;
      vec3 c=mix(iris,vec3(1.3,.95,.45),bell((in1-.05)*22.)*.75*ends*open);
      c=mix(vec3(.002,.002,.006),c,smoothstep(-.015,.025,in1));
      c=mix(c,vec3(.01,.008,.02),smoothstep(.8,.96,r)*(1.-.8*mood.z));
      c+=vec3(.9,1.,1.)*1.3*bell(9.*length(q-vec2(-.26,.4)))*open;
      // A lid of skin slides over it.
      if(q.y>1.-2.*shut*smoothstep(0.,.5,shut)||alpha<.02)c=mix(dye[1]*.4,ground,max(mood.x,mood.z));
      gl_FragColor=vec4(c,1.);
    `,
    }
  );
}
