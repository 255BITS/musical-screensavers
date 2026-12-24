import * as T from 'three';
import { stageGLSL, backdrop } from '../stage.js';
import { shader, noCull, uniform } from '../../world.js';
import { fall, WIDE } from './domino-fall.js';

// The light, the materials and the picture making of the domino table: long
// shadows, a polished top that mirrors everything, and a lens so close to the
// table that only one row at a time is sharp.
const roomGLSL = /* glsl */ `
uniform vec3 keyTo;
const vec3 lampColor=vec3(1.42,1.16,.84);
float pane(vec2 q,vec2 size,float soft){
  vec2 e=smoothstep(size+soft,size-soft,abs(q));
  return e.x*e.y;
}
// The room as the lacquer sees it: tall windows at dusk, a lamp with a silk
// shade over the table and a fire somewhere behind.
vec3 room(vec3 d,float soft){
  float up=d.y;
  vec3 c=mix(vec3(.03,.019,.016),vec3(.075,.057,.06),smoothstep(-.2,.8,up));
  c+=vec3(.34,.12,.04)*bell(2.4*(up-.03))*(.3+.7*sat(.5+.6*d.z));
  if(d.z<0.){
    vec2 q=vec2(d.x/(.25-d.z),up);
    for(int i=-1;i<2;i++)
      c+=mix(vec3(.95,.5,.34),vec3(.2,.36,.78),smoothstep(.05,.42,up))*.8*pane(q-vec2(.62*float(i),.3),vec2(.2,.27),.03+soft);
  }
  float lampAt=dot(d,keyTo);
  c+=lampColor*3.1*smoothstep(.93-.3*soft,.985,lampAt)*(1.-.6*soft);
  c+=vec3(.34,.45,.72)*bell(3.*(d.x-.72))*smoothstep(.1,.6,up);
  return c;
}
`;

const shadeGLSL = /* glsl */ `
uniform highp sampler2DShadow shade;
uniform mat4 toShade;
uniform vec4 shadeInfo;
// How much of the lamp reaches a point. The far part of a shadow is softer.
float lampAt(vec3 at,vec3 n,float taps){
  vec4 q=toShade*vec4(at+n*shadeInfo.y*1.3,1.);
  vec2 rim=smoothstep(vec2(.5),vec2(.46),abs(q.xy-.5));
  float inside=rim.x*rim.y;
  if(inside<=0.)return 1.;
  if(taps<2.)return mix(1.,texture(shade,vec3(q.xy,q.z-.0005)),inside);
  float a=6.28*hash21(gl_FragCoord.xy),s=0.;
  vec2 o=vec2(cos(a),sin(a))*shadeInfo.x*1.15;
  for(int i=0;i<4;i++){
    s+=texture(shade,vec3(q.xy+o*(.45+.35*float(i&1)),q.z-.0005));
    o=vec2(-o.y,o.x);
  }
  return mix(1.,s*.25,inside);
}
`;

const seatGLSL = /* glsl */ `
uniform highp sampler2D seats,kinds,poses;
uniform sampler2D paintFront,paintBack;
uniform float between;
uniform vec4 ripples[4];
const vec3 stone=vec3(${fall.wide},${fall.tall}.,${fall.deep});
ivec2 cellOf(int i){return ivec2(i%${WIDE},i/${WIDE});}
// Where a domino stands and how far it has fallen. Positive angles fall along
// its heading, about the front foot; negative ones backward, about the other.
vec3 placed(vec3 p,inout vec3 n,vec4 seat,vec4 kind,float angle){
  vec3 q=p*vec3(kind.x*kind.w,kind.x*kind.y,kind.x*kind.z);
  float foot=(angle>0.?.5:-.5)*stone.z*kind.x*kind.z;
  float c=cos(angle),s=sin(angle);
  q.yz=vec2(q.y*c-(q.z-foot)*s,foot+(q.z-foot)*c+q.y*s);
  n.yz=vec2(n.y*c-n.z*s,n.z*c+n.y*s);
  float a=seat.w,ca=cos(a),sa=sin(a);
  q.xz=vec2(q.x*ca+q.z*sa,q.z*ca-q.x*sa);
  n.xz=vec2(n.x*ca+n.z*sa,n.z*ca-n.x*sa);
  return q+seat.xyz;
}
float leaning(vec4 pose,vec4 seat,vec4 kind,out float struck){
  float a=mix(pose.x,pose.y,between);
  struck=pose.z;
  // A beat runs through the table and every domino in its way gives a nod.
  float nod=0.;
  for(int i=0;i<4;i++){
    float r=length(seat.xz-ripples[i].xy),front=r-46.*ripples[i].z;
    nod+=ripples[i].w*bell(front*.2)*exp(-.012*r-1.1*ripples[i].z);
  }
  float fallen=min(1.,abs(a));
  // The great knock moves the giants, but does not make them glow.
  struck+=kind.x>1.5?nod/(1.+20.*foretold.y):nod;
  // The ripple of the great blow must not heave the giants off the wood again:
  // they have their own answer (domino-contact.js).
  if(kind.x>1.5)nod*=.2*(1.-smoothstep(1.2,1.5,fallen));
  return a-sign(a+.0001)*nod*mix(.09,.3,fallen)/max(1.,.6*kind.x);
}
`;

const dominoVertex = (kind) => /* glsl */ `
  ${stageGLSL}
  ${seatGLSL}
  varying vec3 at,norm,loc,face;
  flat varying vec4 inkA,inkB,trait;
  flat varying vec3 lying;
  void main(){
    ivec2 cell=cellOf(gl_InstanceID);
    vec4 seat=texelFetch(seats,cell,0),kind=texelFetch(kinds,cell,0),pose=texelFetch(poses,cell,0);
    vec4 hand=texelFetch(neuralA,fieldCell(field1,gl_InstanceID&2047),0);
    float struck;
    float angle=leaning(pose,seat,kind,struck);
    // Nobody can set eight thousand of them quite straight.
    if(gl_InstanceID<${fall.field})seat.w+=.022*hand.x;
    vec3 n=normal;
    vec3 p=placed(position,n,seat,kind,angle);
    at=p; norm=n; loc=position; face=normal;
    ${
      kind === 'shadow'
        ? ''
        : `inkA=texelFetch(paintFront,cell,0); inkB=texelFetch(paintBack,cell,0);
    trait=vec4(float(gl_InstanceID),struck,pose.w,hand.y);
    lying=vec3(smoothstep(.12,.7,abs(angle)),kind.y/kind.w,angle);`
    }
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }
`;

const litGLSL = /* glsl */ `
${roomGLSL}
${shadeGLSL}
uniform float ebony,veil;
vec3 linear(vec3 c){return c*c*(.305306*c+.682171)+.012523*c;}
vec3 lit(vec3 base,vec3 at,vec3 n,vec3 v,float gloss,float coat,float open,float lamp){
  float nv=sat(dot(n,v)),key=sat(dot(n,keyTo));
  vec3 r=reflect(-v,n);
  vec3 sky=mix(vec3(.12,.07,.05),vec3(.25,.25,.33),.5+.5*n.y);
  vec3 light=lampColor*1.75*key*lamp+sky*open+vec3(.16,.22,.4)*sat(dot(n,vec3(.75,.3,.25)))*open;
  float fresnel=coat*(.05+.6*pow(1.-nv,5.));
  vec3 h=normalize(keyTo+v);
  float shine=pow(sat(dot(n,h)),gloss);
  return base*light+room(r,.12)*fresnel*open+lampColor*shine*lamp*coat*(.12+gloss*.0016);
}
`;

const dominoFragment = (kind) => /* glsl */ `
  ${stageGLSL}
  ${litGLSL}
  varying vec3 at,norm,loc,face;
  flat varying vec4 inkA,inkB,trait;
  flat varying vec3 lying;
  const vec3 stone=vec3(${fall.wide},${fall.tall}.,${fall.deep});
  // The spots of a domino, 0 to 9, in a square from -1 to 1.
  float pips(vec2 q,float n,float r,float w){
    vec2 g=clamp(floor(q*1.62+.5),-1.,1.);
    float edge=abs(g.x)+abs(g.y);
    float on=edge<.5?mod(n,2.):edge>1.5?step(g.x*g.y>0.?2.:4.,n):step(abs(g.x)>.5?6.:8.,n);
    return on*smoothstep(r+w,r-w,length(q-g*.617));
  }
  void main(){
    vec3 v=normalize(cameraPosition-at),n=normalize(norm);
    vec3 size=abs(face);
    float broad=smoothstep(.75,.97,size.z);
    vec2 q=vec2(loc.x/stone.x*2.,loc.y/stone.y*4.-3.);
    if(face.z<0.)q.x=-q.x;
    vec4 ink=face.z>0.?inkA:inkB;
    vec3 tint=linear(ink.rgb);
    float grain=noise(loc.xy*vec2(9.,31.)+trait.x*7.1);
    vec3 ivory=mix(vec3(.83,.75,.6),vec3(.9,.85,.74),grain)*(1.+.08*trait.w);
    vec3 black=vec3(.02,.018,.022)*(1.+.8*grain);
    vec3 body=mix(ivory,black,ebony);
    // The run is lacquered through and through; the field only on its faces.
    body=mix(body,mix(tint,vec3(.02),.12),trait.z);
    // Ivory takes on the color of the face it shows, or a white grid would lie
    // over the whole picture.
    vec3 shown=linear(lying.z<0.?inkA.rgb:inkB.rgb);
    body=mix(body,shown*.4,.86*lying.x*(1.-ebony)*(1.-trait.z)*step(1.-broad,loc.y));
    vec3 c=body;
    float gloss=90.,coat=.8;
    // Ebony is gilded where a finger would touch it first.
    float gilt=ebony*(1.-step(.2,trait.z))*smoothstep(.3,.8,face.y)*step(0.,loc.y-1.)*(1.-.8*lying.x);
    c=mix(c,vec3(.95,.6,.23)*(.75+.35*grain),gilt);
    float w=max(fwidth(q.x),fwidth(q.y));
    // The little ones of the title are plain ivory all over.
    bool letter=trait.z>.2&&trait.z<.3;
    if(letter){
      c=tint*(.92+.12*grain);
      coat=.35;
    }
    if(broad>.01&&!letter){
      vec2 h=q.y>-1.?q:q+vec2(0.,2.);
      bool top=q.y>-1.;
      float inset=smoothstep(.985+w,.935-w,max(abs(h.x),abs(h.y)));
      float sharp=1.-smoothstep(.16,.5,w);
      if(trait.z>.5){
        float tile=0.;
        if(lying.y>1.5){
          // The column is taller than it is wide: more squares, not longer ones.
          float y=loc.y/stone.y*2.*lying.y;
          tile=floor(y);
          h.y=2.*(y-tile)-1.;
        }
        float count=mod(floor(trait.x*(top?.618:.37)*7.)+tile*3.,7.);
        float spot=pips(h,count,.2,w)*sharp;
        vec3 metal=vec3(1.,.67,.29)*(room(reflect(-v,n),.2)*1.6+.18);
        c=mix(c,metal,max(spot,smoothstep(.05+w,.03,abs(q.y+1.))*step(abs(q.x),.8)*sharp)*broad);
      }else if(top){
        float count=floor(ink.a*9.6);
        float spot=pips(h,count,.19,w);
        float lift=mix(count/9.*.38,spot,sharp);
        vec3 lacquer=tint*(1.-.16*lift)+lift*(.045+.3*tint);
        // Upright it keeps its picture to itself: the lacquer is black until
        // the lamp gets at it.
        c=mix(body,mix(vec3(.012,.011,.016)+.02*spot,lacquer,lying.x),inset*broad);
        gloss=140.;
        coat=mix(.8,.42,inset*lying.x);
      }else{
        float count=mod(floor(trait.x*.754877*7.),7.);
        float spot=pips(h,count,.2,w)*sharp;
        vec3 dark=mix(vec3(.05,.03,.03),vec3(.8,.5,.2),ebony);
        c=mix(c,dark,max(spot,smoothstep(.06+w,.03,abs(q.y+1.))*sharp)*broad);
      }
    }
    // Between standing dominoes it is dark near the table.
    float low=letter?1.:trait.x<${fall.field}.?sat(.16+.62*at.y):sat(.45+.4*at.y);
    float open=low*low*(3.-2.*low);
    float lamp=lampAt(at,n,${kind === 'mirror' ? '1.' : '4.'});
    c=lit(c,at,n,v,gloss,coat,mix(.2,1.,open),lamp);
    // Standing rows under the veil: tops dimmer, gaps lighter, about as
    // bright together as before.
    float soft=veil*(1.-lying.x)*step(trait.x,${fall.field - 1}.5);
    c=mix(c,lampColor*mix(vec3(.25,.19,.11),vec3(.06,.04,.025),ebony),.5*soft);
    // A struck domino rings with light for a moment.
    c+=mix(tint,ivory,.25)*trait.y*(.1+.9*trait.z)*(letter?1.:.5);
    gl_FragColor=vec4(c,1.);
  }
`;

const propVertex = /* glsl */ `
  ${stageGLSL}
  attribute vec4 finish;
  attribute float mover;
  uniform float keys[8];
  uniform float swing;
  uniform vec4 pivot;
  uniform vec4 jolt,feet;
  // Tip about one edge or the other of a foot so wide.
  void rock(inout vec3 p,inout vec3 n,float a,float x,float wide,float y){
    float c=cos(a),s=sin(a);
    mat2 turn=mat2(c,s,-s,c);
    vec2 foot=vec2(x-sign(a)*wide,y);
    p.xy=foot+turn*(p.xy-foot);
    n.xy=turn*n.xy;
  }
  varying vec3 at,norm;
  varying vec4 made;
  varying float glowing;
  void main(){
    vec3 p=position,n=normal;
    glowing=0.;
    if(mover>12.5){
      rock(p,n,jolt.y,feet.y,7.6,0.);
    }else if(mover>11.5){
      rock(p,n,jolt.x,feet.x,4.2,.25);
    }else if(mover>8.5){
      float c=cos(swing),s=sin(swing);
      p.xy=pivot.xy+mat2(c,-s,s,c)*(p.xy-pivot.xy);
      n.xy=mat2(c,-s,s,c)*n.xy;
      rock(p,n,jolt.y,feet.y,7.6,0.);
    }else if(mover>.5){
      float k=keys[int(mover+.5)-1];
      p.y-=.34*smoothstep(0.,.35,k)+.45*jolt.z;
      glowing=k;
    }
    at=p; norm=n; made=finish;
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }
`;
// finish = (material, tint, two coordinates of its own).
const propFragment = (kind) => /* glsl */ `
  ${stageGLSL}
  ${litGLSL}
  varying vec3 at,norm;
  varying vec4 made;
  varying float glowing;
  uniform vec4 jolt,feet;
  void main(){
    vec3 v=normalize(cameraPosition-at),n=normalize(norm);
    // A whole number may arrive a hair too small on some cards.
    int m=int(made.x+.5);
    float gloss=40.,coat=.35;
    vec3 c;
    if(m==0){
      float g=noise(vec2(at.x*.7+3.*made.y,at.z*3.+at.y*5.)),h=noise(vec2(at.x*2.+g*4.,at.z*19.+at.y*23.));
      if(made.y>2.01){
        g=noise(vec2(at.x*1.1+.12*at.y,2.));
        h=noise(vec2((at.x+at.z)*5.+2.*g,at.y*.12));
      }
      c=mix(vec3(.2,.075,.03),vec3(.5,.24,.1),g*.6+.4*h);
    }else if(m==1){
      // Book cloth with gilt lines near the ends of the spine.
      vec3 dyed=mix(dye[int(made.y+.001)%3],vec3(.3,.05,.06),fract(made.y+.001))*.62;
      float weave=.8+.4*noise(at.xz*31.+at.y*37.);
      c=dyed*weave;
      float gilt=smoothstep(.02,.008,abs(abs(made.z-.5)-.36))+smoothstep(.02,.008,abs(abs(made.z-.5)-.4))+step(.3,made.w)*step(made.w,.7)*step(abs(made.z-.5),.2)*step(.5,noise(vec2(made.z*70.,3.)));
      c=mix(c,vec3(1.,.64,.25)*(.25+room(reflect(-v,n),.3)),sat(gilt)*step(0.,made.w));
      coat=.16;
    }else if(m==2){
      c=vec3(.7,.62,.48)*(.68+.4*noise(vec2(at.y*46.,2.+at.x*.4+at.z*.4)));
      coat=.05;
    }else if(m==3){
      c=vec3(.7,.69,.66);
      float a=made.z*tau;
      float vine=smoothstep(.16,.1,abs(made.w-.55-.12*sin(6.*a)))+smoothstep(.02,.012,abs(made.w-.9))+smoothstep(.02,.012,abs(made.w-.2));
      float leaf=smoothstep(.09,.07,length(vec2(fract(a*12./tau)-.5,(made.w-.55+.12*sin(6.*a))*1.2)*vec2(.8,.6)));
      c=mix(c,linear(vec3(.08,.2,.6)),sat(vine*.8+leaf)*step(0.,made.w));
      gloss=220.;coat=1.;
    }else if(m==4){
      c=vec3(.34,.075,.012)*(.6+.4*sat(made.w+.4));
      gloss=300.;coat=.7;
      n=normalize(n+.03*vec3(sin(5.*at.x+3.*clock),0.,cos(6.*at.z+2.4*clock)));
      // The blow rings it: rounds run in from the wall of the cup.
      vec2 o=at.xz-vec2(feet.x,feet.w);
      float r=length(o),t=jolt.w-.3;
      float ring=sin(4.2*r+17.*t)*smoothstep(0.,.25,t)*exp(-1.3*max(0.,t));
      n=normalize(n+vec3(o.x,0.,o.y)/max(r,.3)*.28*ring);
      c*=1.+.7*max(0.,ring);
    }else if(m==5){
      c=vec3(.56,.53,.47);gloss=160.;coat=.8;
      c+=mix(dye[int(made.y+.001)%3],vec3(1.,.8,.5),.3)*glowing*.9;
    }else if(m==6){
      c=vec3(.012,.011,.013);gloss=240.;coat=1.3;
      c+=mix(dye[1],vec3(1.,.8,.5),.3)*glowing*.5;
    }else{
      c=vec3(.75,.47,.18);
      gloss=120.;coat=1.;
      c=c*.5+vec3(1.,.7,.34)*room(reflect(-v,n),.1)*1.3;
    }
    float lamp=lampAt(at,n,${kind === 'mirror' ? '1.' : '4.'});
    float open=mix(.35,1.,sat(.4+.3*at.y));
    gl_FragColor=vec4(lit(c,at,n,v,gloss,coat,open,lamp),1.);
  }
`;

const tableFragment = /* glsl */ `
  ${stageGLSL}
  ${litGLSL}
  uniform sampler2D mirrorImage;
  uniform vec4 frame;
  varying vec3 at;
  void main(){
    vec3 v=normalize(cameraPosition-at);
    float far=length(cameraPosition-at);
    // Rosewood under many coats of lacquer. Its rings come from the field.
    vec4 ring=fieldAt(neuralA,field3,8,at.xz*vec2(.03,.11)+salt);
    float warp=at.z*.16+1.7*ring.x+.4*ring.y+2.2*noise(at.xz*vec2(.02,.06));
    float vein=.5+.5*sin(warp*5.+2.*noise(at.xz*vec2(.1,.9)));
    vein=vein*vein*(.5+.5*noise(at.xz*vec2(.03,.5)));
    float fine=noise(vec2(at.x*1.3+warp,at.z*17.))*sat(1.5-.02*far);
    vec3 wood=mix(vec3(.03,.0085,.006),vec3(.135,.036,.016),vein*.6+.3*fine);
    // A line of brass is let into the wood around the field.
    vec2 b=abs(at.xz-vec2(0.,0.))-vec2(${fall.cols / 2 + 2.2},${fall.rows / 2 + 2.2});
    float d=abs(length(max(b,0.))+min(max(b.x,b.y),0.));
    float w=fwidth(d);
    float brass=smoothstep(.11+w,.09,d)*min(1.,.2/w);
    vec3 n=vec3(0.,1.,0.);
    float lamp=lampAt(at,n,4.);
    vec3 c=wood*(lampColor*1.75*keyTo.y*lamp+vec3(.16,.13,.14));
    c=mix(c,vec3(.95,.6,.24)*(.2+.9*lamp),brass);
    vec2 st=gl_FragCoord.xy*frame.xy;
    vec2 blur=frame.xy*(1.+.5*noise(at.xz*3.));
    vec4 m=vec4(0.);
    // Hand rubbed: the image breaks up a little along the grain.
    vec2 rub=vec2(fine-.5,vein-.5)*.0022;
    m+=texture2D(mirrorImage,st+rub+blur*vec2(1.,.6));
    m+=texture2D(mirrorImage,st+rub+blur*vec2(-1.,.6));
    m+=texture2D(mirrorImage,st+rub+blur*vec2(.6,-1.4));
    m+=texture2D(mirrorImage,st+rub+blur*vec2(-.6,-1.4));
    m*=.25;
    vec3 r=reflect(-v,n);
    vec3 seen=mix(min(room(r,.1),vec3(.7)),m.rgb,m.a);
    float fresnel=.08+.62*pow(1.-sat(v.y),4.);
    c+=seen*fresnel;
    vec3 h=normalize(keyTo+v);
    c+=lampColor*lamp*(.5*pow(h.y,900.)+.05*pow(h.y,60.));
    // The table ends in the dark of the room.
    float end=smoothstep(105.,175.,length(at.xz-vec2(0.,-20.)));
    gl_FragColor=vec4(mix(c,room(vec3(-v.x,.02,-v.z),.3)*.5,end),1.);
  }
`;

const wallFragment = /* glsl */ `
  ${stageGLSL}
  ${roomGLSL}
  varying vec3 direction;
  float disc(vec2 p,float r){float d=length(p)/r;return smoothstep(1.,.88,d)*(.6+.4*smoothstep(.3,.95,d));}
  void main(){
    vec3 d=normalize(direction);
    vec2 q=vec2(atan(d.x,-d.z),d.y);
    vec4 wall=fieldAt(neuralB,field2,8,q*vec2(3.,7.)+salt);
    vec3 c=mix(vec3(.05,.026,.022),vec3(.022,.014,.022),smoothstep(-.05,.4,q.y));
    c+=vec3(.13,.05,.02)*(.6+.4*wall.x)*bell(6.*(q.y-.02));
    // Three tall windows and the city going to bed behind them.
    for(int i=-2;i<3;i++){
      vec2 k=(q-vec2(.52*float(i),.2))/vec2(.17,.235);
      float arch=k.y>.45?length(vec2(k.x,(k.y-.45)*1.4)):abs(k.x);
      float open=smoothstep(1.03,.93,arch)*smoothstep(-.96,-.86,k.y);
      vec2 g=abs(fract(k*vec2(1.,1.35)+vec2(.5,.16))-.5);
      float bars=smoothstep(.0,.05,g.x)*smoothstep(.0,.06,g.y);
      vec3 dusk=mix(mix(vec3(1.05,.36,.16),dye[2],.2),mix(vec3(.03,.09,.33),dye[0]*.6,.35),smoothstep(-.8,.12,k.y+.12*wall.y));
      // Roofs across the street.
      float roof=-.66+.13*noise(vec2(q.x*23.,4.))+.2*step(.62,noise(vec2(q.x*9.,1.)));
      dusk=mix(dusk,vec3(.05,.03,.06),smoothstep(.03,-.03,k.y-roof));
      c+=dusk*open*mix(.12,1.,bars)*.5;
      c+=dusk*.05*bell(.6*length(k));
      // Curtains catch the last light at the hem.
      c+=dye[1]*.05*bell(9.*(abs(k.x)-1.2))*(.6+.4*sin(k.x*40.))*step(k.y,1.2);
    }
    // Far lamps out of focus, each with its own note.
    for(int i=0;i<22;i++){
      vec4 a=texelFetch(neuralA,fieldCell(field2,i*7+3),0);
      float f=float(i);
      vec2 o=q-vec2(-1.05+f*.1+.04*a.x,.075+.05*a.y+.045*sin(f*2.4));
      vec3 tint=mix(vec3(1.,.55,.2),i%3==1?dye[1]:i%3==2?dye[2]:vec3(1.,.7,.35),.7);
      float r=.017+.009*a.z;
      c+=tint*(disc(o,r)*(.2+.75*lightBand(i))+.03*bell(length(o)*16.));
    }
    gl_FragColor=vec4(c,1.);
  }
`;

const screen = /* glsl */ `
  varying vec2 st;
  void main(){st=position.xy*.5+.5;gl_Position=vec4(position.xy,1.,1.);}
`;
const depthGLSL = /* glsl */ `
uniform highp sampler2D depthImage;
uniform vec4 lensInfo;
uniform vec2 clip;
float farness(vec2 p){float z=texture2D(depthImage,p).x;return clip.x*clip.y/(clip.y-z*(clip.y-clip.x));}
// Radius of the blur in shares of the height of the picture; near is negative.
float circle(float z){return clamp(lensInfo.y*(z-lensInfo.x)/z,-lensInfo.z,lensInfo.z);}
`;

export function dominoStage(w, { stones, instances, props, table }) {
  const u = w.uniforms;
  const wide = 2048;
  const hdr = {
    type: T.HalfFloatType,
    minFilter: T.LinearFilter,
    magFilter: T.LinearFilter,
  };
  const shadow = new T.WebGLRenderTarget(wide, wide, { format: T.RedFormat });
  shadow.depthTexture = new T.DepthTexture(wide, wide, T.UnsignedIntType);
  shadow.depthTexture.compareFunction = T.LessEqualCompare;
  shadow.depthTexture.minFilter = shadow.depthTexture.magFilter = T.LinearFilter;
  const mirror = new T.WebGLRenderTarget(1, 1, hdr);
  const picture = new T.WebGLRenderTarget(1, 1, { ...hdr, samples: 4 });
  picture.depthTexture = new T.DepthTexture(1, 1, T.UnsignedIntType);
  const flat = { ...hdr, depthBuffer: false };
  const small = new T.WebGLRenderTarget(1, 1, flat);
  const bokeh = new T.WebGLRenderTarget(1, 1, flat);
  const clip = new T.Vector2();
  Object.assign(u, {
    shade: uniform(shadow.depthTexture),
    toShade: uniform(new T.Matrix4()),
    shadeInfo: uniform(new T.Vector4()),
    mirrorImage: uniform(mirror.texture),
    frame: uniform(new T.Vector4()),
    lensInfo: uniform(new T.Vector4()),
  });
  const own = {
    picture: uniform(picture.texture),
    small: uniform(small.texture),
    bokeh: uniform(bokeh.texture),
    depthImage: uniform(picture.depthTexture),
    lensInfo: u.lensInfo,
    clip: uniform(clip),
    texel: uniform(new T.Vector4()),
  };

  const fields = [];
  const front = new T.Scene(),
    under = new T.Scene(),
    caster = new T.Scene();
  const field = (geometry, material) => {
    const g = new T.InstancedBufferGeometry();
    g.index = geometry.index;
    for (const [key, value] of Object.entries(geometry.attributes)) g.setAttribute(key, value);
    g.instanceCount = instances;
    fields.push(g);
    return noCull(g, material);
  };
  const plain = { colorWrite: false };
  const dark = 'void main(){gl_FragColor=vec4(1.);}';
  front.add(
    field(stones.fine, shader(u, dominoVertex('front'), dominoFragment('front'))),
    noCull(
      props,
      shader(u, propVertex, propFragment('front'), {
        side: T.DoubleSide,
        forceSinglePass: true,
      }),
    ),
  );
  under.add(
    field(
      stones.plain,
      shader(u, dominoVertex('mirror'), dominoFragment('mirror'), {
        side: T.BackSide,
      }),
    ),
    noCull(
      props,
      shader(u, propVertex, propFragment('mirror'), {
        side: T.DoubleSide,
        forceSinglePass: true,
      }),
    ),
  );
  caster.add(
    field(stones.plain, shader(u, dominoVertex('shadow'), dark, plain)),
    noCull(
      props,
      shader(u, propVertex, dark, {
        ...plain,
        side: T.DoubleSide,
        forceSinglePass: true,
      }),
    ),
  );
  const top = new T.PlaneGeometry(table, table).rotateX(-Math.PI / 2).translate(0, 0, -20);
  front.add(
    noCull(
      top,
      shader(
        u,
        'varying vec3 at;void main(){at=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
        tableFragment,
      ),
      2,
    ),
  );
  front.add(
    noCull(
      new T.PlaneGeometry(2, 2),
      shader(
        u,
        /* glsl */ `
        varying vec3 direction;
        void main(){
          vec4 v=inverse(projectionMatrix)*vec4(position.xy,1.,1.);
          direction=transpose(mat3(viewMatrix))*v.xyz;
          gl_Position=vec4(position.xy,1.,1.);
        }`,
        wallFragment,
        { depthWrite: false },
      ),
      // Last, and only where the table is not.
      3,
    ),
  );

  // The lens. Half the picture is enough for what is out of focus.
  const pass = noCull(new T.PlaneGeometry(2, 2), null);
  const eye = new T.Camera();
  const off = { depthTest: false, depthWrite: false };
  const shrink = shader(
    own,
    screen,
    `varying vec2 st;uniform sampler2D picture;${depthGLSL}
    void main(){
      vec3 c=texture2D(picture,st).rgb;
      c*=min(1.,2.6/(max(c.r,max(c.g,c.b))+.001));
      gl_FragColor=vec4(c,farness(st));
    }`,
    off,
  );
  const gather = shader(
    own,
    screen,
    /* glsl */ `
    varying vec2 st;
    uniform sampler2D small;
    uniform vec4 texel;
    ${depthGLSL}
    void main(){
      vec4 here=texture2D(small,st);
      float mine=abs(circle(here.a)),over=0.,all=1.;
      vec3 sum=here.rgb;
      vec2 v=vec2(1.,0.);
      for(int i=1;i<43;i++){
        v=mat2(-.73737,.67549,-.67549,-.73737)*v;
        float r=sqrt(float(i)/42.)*lensInfo.z;
        vec4 s=texture2D(small,st+v*r*vec2(texel.w,1.));
        float open=abs(circle(s.a));
        if(s.a>here.a)open=min(open,mine*2.);
        float m=smoothstep(r-texel.y,r+texel.y,open);
        sum+=mix(sum/all,s.rgb,m);
        over+=m*step(s.a,here.a-.02*here.a)*step(circle(s.a),0.);
        all+=1.;
      }
      gl_FragColor=vec4(sum/all,clamp(over/16.,0.,1.));
    }`,
    off,
  );
  const lens = new T.Scene();
  lens.add(noCull(pass.geometry, shrink), noCull(pass.geometry, gather));
  w.offstage = [front, under, caster, lens];
  const draw = (renderer, material, target) => {
    pass.material = material;
    renderer.setRenderTarget(target);
    renderer.render(pass, eye);
  };

  const light = new T.OrthographicCamera(-1, 1, 1, -1, 1, 400);
  const below = new T.Camera();
  below.matrixAutoUpdate = below.matrixWorldAutoUpdate = false;
  const flip = new T.Matrix4().makeScale(1, -1, 1);
  const bias = new T.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  const clear = new T.Color();
  const shot = { at: new T.Vector3(), half: 70 };
  w.prepass = (renderer, width, height) => {
    const { camera } = w;
    const saved = renderer.getRenderTarget(),
      alpha = renderer.getClearAlpha();
    renderer.getClearColor(clear);
    renderer.setClearColor(0, 0);
    const { shade, mirrorImage, shadeInfo } = u;
    try {
      light.left = light.bottom = -shot.half;
      light.right = light.top = shot.half;
      light.updateProjectionMatrix();
      light.position.copy(shot.at).addScaledVector(u.keyTo.value, 200);
      light.lookAt(shot.at);
      light.updateMatrixWorld();
      u.toShade.value.copy(bias).multiply(light.projectionMatrix).multiply(light.matrixWorldInverse);
      const texel = (2 * shot.half) / wide;
      shadeInfo.value.set(2.2 / wide, texel, 0, 0);
      // A picture cannot be read while it is painted.
      shade.value = mirrorImage.value = null;
      renderer.setRenderTarget(shadow);
      renderer.render(caster, light);
      shade.value = shadow.depthTexture;

      const part = width > 2600 ? 3 : 2;
      mirror.setSize(Math.ceil(width / part), Math.ceil(height / part));
      below.projectionMatrix.copy(camera.projectionMatrix);
      below.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
      below.matrixWorld.multiplyMatrices(flip, camera.matrixWorld);
      below.matrixWorldInverse.multiplyMatrices(camera.matrixWorldInverse, flip);
      renderer.setRenderTarget(mirror);
      renderer.render(under, below);
      mirrorImage.value = mirror.texture;

      const samples = width > 2600 ? 2 : 4;
      if (picture.samples !== samples) {
        picture.dispose();
        picture.samples = samples;
      }
      picture.setSize(width, height);
      u.frame.value.set(1 / width, 1 / height, width / height, 0);
      renderer.setRenderTarget(picture);
      renderer.render(front, camera);

      clip.set(camera.near, camera.far);
      if (u.lensInfo.value.y > 0) {
        small.setSize(Math.ceil(width / part), Math.ceil(height / part));
        bokeh.setSize(small.width, small.height);
        own.texel.value.set(1 / small.width, 1 / small.height, 0, height / width);
        draw(renderer, shrink, small);
        draw(renderer, gather, bokeh);
      }
    } finally {
      renderer.setClearColor(clear, alpha);
      renderer.setRenderTarget(saved);
    }
  };
  Object.assign(u, {
    picture: own.picture,
    bokeh: own.bokeh,
    depthImage: own.depthImage,
    clip: own.clip,
  });
  backdrop(
    w,
    /* glsl */ `
    uniform sampler2D picture,bokeh;
    uniform vec4 frame;
    ${depthGLSL}
    vec3 sky(vec3 ray,vec2 xy){
      vec2 st=gl_FragCoord.xy*frame.xy;
      vec3 c=texelFetch(picture,ivec2(gl_FragCoord.xy),0).rgb;
      if(lensInfo.y<=0.)return c;
      vec4 soft=texture2D(bokeh,st);
      float r=abs(circle(farness(st)))/frame.y;
      return mix(c,soft.rgb,max(smoothstep(.7,2.6,r),soft.a));
    }
  `,
  );
  const { dispose, generate } = w;
  // The first shadow is read before it is painted, so it has to exist.
  w.generate = (renderer) => {
    generate?.call(w, renderer);
    renderer.initRenderTarget(shadow);
  };
  w.dispose = () => {
    for (const target of [shadow, mirror, picture, small, bokeh]) target.dispose();
    dispose?.call(w);
  };
  return { front, shot, fields };
}

// One domino with its edges taken off, and a simple one for shadows.
export function stone([x, y, z], bevel) {
  const position = [],
    normal = [],
    index = [];
  const half = [x / 2, y / 2, z / 2];
  const put = (corner, axis) => {
    const p = corner.map((s, k) => s * (half[k] - (k === axis ? 0 : bevel)));
    position.push(p[0], p[1] + half[1], p[2]);
    const n = [0, 0, 0];
    n[axis] = corner[axis];
    normal.push(...n);
    return position.length / 3 - 1;
  };
  const seat = {};
  for (const a of [-1, 1])
    for (const b of [-1, 1])
      for (const c of [-1, 1]) for (const k of [0, 1, 2]) seat[[a, b, c, k]] = put([a, b, c], k);
  const at = (corner, k) => seat[[...corner, k]];
  const quad = (a, b, c, d) => {
    // Wind it so that it faces outward.
    const p = [a, b, c].map((i) => position.slice(3 * i, 3 * i + 3));
    const e = p[1].map((v, k) => v - p[0][k]),
      f = p[2].map((v, k) => v - p[0][k]);
    const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    const out = n[0] * p[0][0] + n[1] * (p[0][1] - half[1]) + n[2] * p[0][2] > 0;
    if (d === undefined) index.push(...(out ? [a, b, c] : [a, c, b]));
    else index.push(...(out ? [a, b, c, a, c, d] : [a, c, b, a, d, c]));
  };
  for (const k of [0, 1, 2]) {
    const i = (k + 1) % 3,
      j = (k + 2) % 3;
    for (const s of [-1, 1]) {
      const corner = (u, v) => {
        const c = [0, 0, 0];
        c[k] = s;
        c[i] = u;
        c[j] = v;
        return c;
      };
      quad(at(corner(-1, -1), k), at(corner(1, -1), k), at(corner(1, 1), k), at(corner(-1, 1), k));
    }
    if (bevel > 0)
      for (const u of [-1, 1])
        for (const v of [-1, 1]) {
          const corner = (s) => {
            const c = [0, 0, 0];
            c[k] = s;
            c[i] = u;
            c[j] = v;
            return c;
          };
          quad(at(corner(-1), i), at(corner(1), i), at(corner(1), j), at(corner(-1), j));
        }
  }
  if (bevel > 0)
    for (const a of [-1, 1])
      for (const b of [-1, 1])
        for (const c of [-1, 1]) quad(at([a, b, c], 0), at([a, b, c], 1), at([a, b, c], 2));
  return { position, normal, index };
}
export function solid({ position, normal, index }) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  g.setIndex(index);
  return g;
}
