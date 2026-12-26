import * as T from 'three';
import { stageGLSL, backdrop } from '../stage.js';
import { shader, noCull, uniform } from '../../world.js';
import { fall, flat as lain, WIDE } from './domino-fall.js';
import { slot } from './domino-bar.js';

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
vec4 windowLight(vec2 direction){
  return fieldAt(neuralB,field2,8,direction*vec2(3.,7.)+salt);
}
// The room as the lacquer sees it: tall windows at dusk, a lamp with a silk
// shade over the table and a fire somewhere behind.
vec3 room(vec3 d,float soft){
  float up=d.y;
  vec3 c=mix(vec3(.03,.019,.016),vec3(.075,.057,.06),smoothstep(-.2,.8,up));
  c+=vec3(.34,.12,.04)*bell(2.4*(up-.03))*(.3+.7*sat(.5+.6*d.z));
  if(d.z<0.){
    vec2 q=vec2(d.x/(.25-d.z),up);
    // Looking down on the table, the windows are behind the frame.
    // Sample their dusk light along the ray reflected by the lacquer.
    vec4 wall=windowLight(vec2(atan(d.x,-d.z),up));
    vec3 dusk=mix(vec3(.72,.24,.1),vec3(.13,.1,.22),smoothstep(.05,.42,up+.12*wall.y));
    dusk*=.6+.28*wall.x;
    for(int i=-1;i<2;i++)
      c+=dusk*pane(q-vec2(.62*float(i),.3),vec2(.2,.27),.03+soft);
  }
  float lampAt=dot(d,keyTo);
  c+=lampColor*3.1*smoothstep(.93-.3*soft,.985,lampAt)*(1.-.6*soft);
  c+=vec3(.2,.15,.15)*bell(3.*(d.x-.72))*smoothstep(.1,.6,up);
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
    nod+=ripples[i].w*smoothstep(0.,.2,ripples[i].z)*bell(front*.2)*exp(-.012*r-1.1*ripples[i].z);
  }
  float fallen=min(1.,abs(a));
  // The precise line has its own contact solver and knock response.
  // Keep the light ripple without tipping it off the books.
  struck+=kind.x>1.5?0.:nod;
  if(pose.w>.5)return a;
  return a-sign(a+.0001)*nod*mix(.09,.3,fallen)/max(1.,.6*kind.x);
}
`;

// How large the footprint of a pixel is on the board, in dominoes.
const spanGLSL = /* glsl */ `
uniform vec4 frame;
// While the camera glides the rows run together, as they do in any shutter:
// wasEye and wasTurn are the camera as it was when the shutter opened.
uniform vec3 wasEye;
uniform mat3 wasTurn;
float span;
vec2 glide;
float afar(vec2 st,vec2 optics,out vec3 ray,out mat2 pace){
  mat3 eye=transpose(mat3(viewMatrix));
  ray=eye*vec3(st,-1.);
  glide=vec2(0.);
  if(ray.y>-.004){span=1e3;return 0.;}
  vec3 dx=eye[0]*2.*frame.x*optics.x,dy=eye[1]*2.*frame.y*optics.y;
  float t=(1.4-cameraPosition.y)/ray.y;
  pace=mat2(t*(dx-ray*dx.y/ray.y).xz,t*(dy-ray*dy.y/ray.y).xz);
  vec2 w=vec2(length(vec2(pace[0].x,pace[1].x)),length(vec2(pace[0].y,pace[1].y)));
  vec3 was=wasTurn*vec3(st,-1.);
  if(was.y<-.004)glide=min(abs((wasEye+was*(1.4-wasEye.y)/was.y-cameraPosition-ray*t).xz),vec2(3.));
  span=max(max(w.x,w.y),.6*max(glide.y,.4*glide.x));
  return smoothstep(.034,.062,span);
}
`;

const dominoVertex = (kind) => /* glsl */ `
  ${stageGLSL}
  ${seatGLSL}
  ${kind === 'front' ? spanGLSL : ''}
  varying vec3 at,norm,loc,face;
  flat varying vec4 inkA,inkB,trait;
  flat varying vec3 lying;
  flat varying vec2 optics;
  void main(){
    optics=1./vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
    // The nearest rows first: the stones behind them are then hidden before
    // they cost any shading.
    int who=gl_InstanceID<${fall.field}?${fall.field - 1}-gl_InstanceID:gl_InstanceID;
    ivec2 cell=cellOf(who);
    vec4 seat=texelFetch(seats,cell,0),kind=texelFetch(kinds,cell,0),pose=texelFetch(poses,cell,0);
    vec4 hand=texelFetch(neuralA,fieldCell(field1,who&2047),0);
    float struck;
    float angle=leaning(pose,seat,kind,struck);
    // Nobody can set eight thousand of them quite straight.
    if(who<${fall.field})seat.w+=.022*hand.x;
    vec3 n=normal,shape=position;
    ${
      kind === 'front'
        ? `// Where the board is shading and not shapes, no light may come up from the
    // table between two stones: the seams are drawn on them instead.
    if(who<${fall.field}){
      vec3 e=(viewMatrix*vec4(seat.xyz+vec3(0.,1.4,0.),1.)).xyz;
      vec3 ray;mat2 pace;
      if(e.z<-1.&&afar(e.xy/-e.z,optics,ray,pace)>.999){
        shape.x*=${(1.004 / fall.wide).toFixed(4)};
        int row=who/${fall.cols};
        if(abs(angle)<.1&&row>0&&row<${fall.rows - 1})shape.z*=${(1.004 / fall.deep).toFixed(4)};
      }
    }`
        : ''
    }
    vec3 p=placed(shape,n,seat,kind,angle);
    at=p; norm=n; loc=position; face=normal;
    ${
      kind === 'shadow'
        ? ''
        : `inkA=texelFetch(paintFront,cell,0); inkB=texelFetch(paintBack,cell,0);
    trait=vec4(float(who),struck,pose.w,hand.y);
    lying=vec3(smoothstep(.12,.7,abs(angle)),kind.y/kind.w,angle);`
    }
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }
`;

const litGLSL = /* glsl */ `
${roomGLSL}
${shadeGLSL}
uniform float ebony;
// The tops carry a great seal in gold leaf, one stroke of it to a domino; the
// rest are nearly black. It is a texture with smaller copies, so it too is calm
// from afar.
uniform sampler2D seal;
float leaf(vec2 p,vec2 dx,vec2 dy){
  const vec2 board=vec2(${fall.cols}.,${fall.rows}.);
  return .2+.8*textureGrad(seal,p/board+.5,dx/board,dy/board).r;
}
vec3 linear(vec3 c){return c*c*(.305306*c+.682171)+.012523*c;}
vec3 lit(vec3 base,vec3 at,vec3 n,vec3 v,float gloss,float coat,float open,float lamp){
  float nv=sat(dot(n,v)),key=sat(dot(n,keyTo));
  vec3 r=reflect(-v,n);
  vec3 sky=mix(vec3(.12,.07,.05),vec3(.26,.22,.24),.5+.5*n.y);
  vec3 light=lampColor*1.75*key*lamp+sky*open+vec3(.11,.13,.21)*sat(dot(n,vec3(.75,.3,.25)))*open;
  float fresnel=coat*(.05+.6*pow(1.-nv,5.));
  vec3 h=normalize(keyTo+v);
  float shine=pow(sat(dot(n,h)),gloss);
  return base*light+room(r,.12)*fresnel*open+lampColor*shine*lamp*coat*(.12+gloss*.0016);
}
`;

const rowsGLSL = /* glsl */ `
  vec3 rows(vec3 ray,mat2 pace,float up,float down,float ebon){
    vec3 v=-normalize(ray);
    vec2 w=1.8*vec2(length(vec2(pace[0].x,pace[1].x)),length(vec2(pace[0].y,pace[1].y)));
    // Only where a row runs past in a few frames would it seem to stand or to
    // run back. Slower than that the eye can follow it, and it stays sharp.
    vec2 slid=sqrt(w*w+5.*glide*glide*smoothstep(.08,.36,glide));
    vec3 c=vec3(0.);
    if(up>.001){
      vec3 p=onPlane(ray,2.);
      float hit=bars(p.x,.46,slid.x)*bars(p.z,.15,slid.y);
      // Tarnished leaf on the tops, no two rubbed alike; far off, all alike.
      vec2 cell=floor(p.xz);
      float own=mix(hash21(cell+37.),.5,smoothstep(.26,.7,max(span,.6*glide.y)));
      float wear=leaf(p.xz,pace[0],pace[1]);
      vec3 top=mix(vec3(.66,.6,.5),vec3(.66,.34,.1),ebon)*(.4+.75*own)*wear;
      top=lit(top,p,normalize(vec3(.05*(own-.5),1.,-lying.z*.8)),v,60.,.3,1.,lampAt(p,vec3(0.,1.,0.),4.));
      // Behind each the light goes down between the rows.
      float back=ray.z<0.?1.:-1.;
      float deep=fract((p.z*back)-.15+.5);
      float y=2.-mix(deep*abs(ray.y/max(abs(ray.z),.001)),.8,smoothstep(.1,.5,slid.y));
      float open=clamp(.5*y,0.,1.);
      vec3 gap=(vec3(.014,.01,.012)+vec3(.05,.032,.024)*open*open)*(.6+.5*wear);
      // Something under the table lights the rows that it is lifting.
      gap+=vec3(1.,.2,.03)*trait.y*raising*(1.6-1.1*open);
      top+=vec3(1.,.42,.12)*trait.y*mix(.16,.55,raising);
      c+=up*mix(gap,top,hit);
    }
    if(down>.001){
      float side=lying.z<0.?-1.:1.;
      vec3 p=onPlane(ray,.73);
      vec2 cell=vec2(p.x,p.z-side*1.468)+.5*board;
      bool front=side<0.;
      bool painted=(front?inkA.a:inkB.a)>.9;
      vec3 tint;
      if(painted){
        vec2 st=cell/board;
        mat2 g=mat2(pace[0]/board,pace[1]/board);
        tint=enamel(front?textureGrad(artFront,st,g[0],g[1]).rgb:textureGrad(artBack,st,g[0],g[1]).rgb);
      }else{
        // One color to a stone: the four that this pixel may touch.
        vec2 q=cell-.5,i=floor(q),f=q-i;
        vec2 b=clamp((f-.5)/max(w,vec2(.02))+.5,0.,1.);
        ivec2 o=ivec2(i);
        tint=mix(mix(stoneOf(front,o),stoneOf(front,o+ivec2(1,0)),b.x),mix(stoneOf(front,o+ivec2(0,1)),stoneOf(front,o+ivec2(1,1)),b.x),b.y);
      }
      float hit=bars(p.x,.462,slid.x)*mix(.45,1.,bars(cell.y,.455,slid.y));
      vec2 tile=floor(cell);
      float own=mix(hash21(tile),.5,smoothstep(.25,.6,max(span,.6*glide.y)));
      float tilt=(abs(lying.z)-lain)*side;
      vec3 n=normalize(vec3(.05*(own-.5),.954,-.3*side+.9*tilt));
      vec3 face=lit(tint*(.86+.28*own),p,n,v,110.,.3,1.,lampAt(vec3(p.x,1.25,p.z),vec3(0.,1.,0.),4.));
      face+=(tint+.03)*trait.y*mix(.08,1.,raising)+vec3(1.,.2,.03)*trait.y*raising*.4;
      c+=down*mix(tint*.1+vec3(.006,.004,.006),face,hit);
    }
    return c;
  }
`;

const dominoFragment = (kind) => /* glsl */ `
  ${stageGLSL}
  ${litGLSL}
  varying vec3 at,norm,loc,face;
  flat varying vec4 inkA,inkB,trait;
  flat varying vec3 lying;
  flat varying vec2 optics;
  const vec3 stone=vec3(${fall.wide},${fall.tall}.,${fall.deep});
  uniform sampler2D artFront,artBack;
  uniform highp sampler2D paintFront,paintBack;
  ${kind === 'front' ? spanGLSL : ''}
  uniform float raising;
  const vec2 board=vec2(${fall.cols}.,${fall.rows}.);
  const float lain=${lain.toFixed(4)};
  // Old enamel over the painting: deep where it is dark, glassy where lit.
  vec3 enamel(vec3 c){return linear(c)*1.12;}
  // How much of a footprint w wide lies on bars of half width h that stand in
  // the middle of every unit. Seen from afar this is the plain share 2h.
  float bars(float x,float h,float w){
    vec2 e=vec2(x-.5*w,x+.5*w);
    vec2 i=floor(e)*2.*h+clamp(fract(e)-.5+h,vec2(0.),vec2(2.*h));
    return clamp((i.y-i.x)/w,0.,1.);
  }
  // The moving picture is plain color, one to a stone. It hangs in the same dark
  // house as the paintings: a red moon, and night at the edges.
  vec3 night(vec3 c,vec2 cell){
    vec2 q=cell/board*2.-1.;
    // What is yellow burns down to blood, what is green to ash; fur stays ember.
    float gold=sat(1.9*(min(c.r,c.g)-c.b)-.12),leafy=sat(4.*(c.g-max(c.r,c.b)));
    float l=dot(c,vec3(.3,.6,.1));
    c=pow(c,vec3(1.3))*vec3(.95,.62,.36);
    c*=1.-.6*sat(6.*(c.b-.7*c.r));
    c=mix(c,vec3(.2,.011,.006)*(.35+l),gold);
    c=mix(c,vec3(.17,.12,.1)*l,leafy);
    return c*(1.1-.62*smoothstep(.25,1.5,dot(q,q)));
  }
  vec3 stoneOf(bool front,ivec2 cell){
    cell=clamp(cell,ivec2(0),ivec2(${fall.cols - 1},${fall.rows - 1}));
    int k=cell.y*${fall.cols}+cell.x;
    ivec2 at=ivec2(k%${WIDE},k/${WIDE});
    return night(linear(front?texelFetch(paintFront,at,0).rgb:texelFetch(paintBack,at,0).rgb),vec2(cell));
  }
  // The board as shading. Where a domino is only some pixels wide, its thin
  // bright top and the black gap behind it cannot be drawn as shapes without
  // shimmering. There every face of the field asks instead what one pixel sees
  // on the whole of the rows, and that is a smooth thing to ask.
  // near: whether shapes are large enough to be drawn as they are.
  vec3 onPlane(vec3 ray,float high){return cameraPosition+ray*(high-cameraPosition.y)/ray.y;}
  // The spots of a domino, 0 to 9, in a square from -1 to 1.
  float pips(vec2 q,float n,float r,float w,float aspect){
    vec2 g=clamp(floor(q*1.62+.5),-1.,1.);
    float edge=abs(g.x)+abs(g.y);
    float on=edge<.5?mod(n,2.):edge>1.5?step(g.x*g.y>0.?2.:4.,n):step(abs(g.x)>.5?6.:8.,n);
    return on*smoothstep(r+w,r-w,length((q-g*.617)*vec2(aspect,1.)));
  }
  ${kind === 'front' ? rowsGLSL : ''}
  void main(){
    vec3 v=normalize(cameraPosition-at),n=normalize(norm);
    vec3 size=abs(face);
    float broad=smoothstep(.75,.97,size.z);
    vec2 q=vec2(loc.x/stone.x*2.,loc.y/stone.y*4.-3.);
    if(face.z<0.)q.x=-q.x;
    vec4 ink=face.z>0.?inkA:inkB;
    vec3 tint=linear(ink.rgb);
    float broadly=0.;
    vec3 distant=vec3(0.);
    ${
      kind === 'mirror'
        ? ''
        : `if(trait.x<${fall.field - 1}.5){
      vec3 ray;mat2 pace;
      float k=afar((gl_FragCoord.xy*frame.xy*2.-1.)*optics,optics,ray,pace);
      // Standing or at rest. What tumbles between the two is always a shape.
      float a=abs(lying.z);
      float up=1.-smoothstep(.1,.34,a),down=smoothstep(.72,.92,a/lain);
      vec2 out2=abs(onPlane(ray,mix(2.,.73,down)).xz)-.5*board-vec2(0.,1.6*down);
      k*=(up+down)*(max(out2.x,out2.y)<.1?1.:0.);
      if(k>.002){
        distant=rows(ray,pace,up,down,ebony)/(up+down);
        broadly=k;
        if(k>.998){gl_FragColor=vec4(distant,1.);return;}
      }
    }`
    }
    float grain=noise(loc.xy*vec2(9.,31.)+trait.x*7.1);
    vec3 ivory=mix(vec3(.6,.5,.35),vec3(.78,.69,.52),grain)*(1.+.08*trait.w);
    vec3 black=vec3(.02,.018,.022)*(1.+.8*grain);
    vec3 body=black;
    // The run is lacquered through and through; the field only on its faces.
    body=mix(body,mix(tint,vec3(.02),.12),trait.z);
    // Ivory takes on the color of the face it shows, or a white grid would lie
    // over the whole picture.
    vec3 shown=linear(lying.z<0.?inkA.rgb:inkB.rgb);
    body=mix(body,shown*.4,.5*lying.x*(1.-trait.z)*step(1.-broad,loc.y));
    vec3 c=body;
    float gloss=90.,coat=.8;
    // Ebony is gilded where a finger would touch it first.
    float gilt=(1.-step(.2,trait.z))*smoothstep(.3,.8,face.y)*step(0.,loc.y-1.)*(1.-.8*lying.x);
    if(gilt>.001)c=mix(c,mix(vec3(.66,.6,.5),vec3(.66,.34,.1),ebony)*(.55+.45*grain)*leaf(at.xz-vec2(0.,lying.z),vec2(.03,0.),vec2(0.,.03)),gilt);
    coat=mix(mix(coat,.4,step(.3,trait.z)),.3,gilt);gloss=mix(gloss,60.,gilt);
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
        float spot=pips(h,count,.2,w,lying.y<1.?.92/lying.y:1.)*sharp;
        vec3 metal=vec3(.8,.48,.18)*(room(reflect(-v,n),.2)*1.2+.32);
        if(ink.a>.9){
          // A fine brass rule around the inlaid half and dark, round pips.
          float edge=abs(max(abs(h.x),abs(h.y))-.857);
          c=mix(c*(.95+.1*grain),metal,(1.-smoothstep(.008,.019+w,edge))*broad);
          metal=vec3(.042,.018,.022);
        }
        c=mix(c,metal,max(spot,smoothstep(.05+w,.03,abs(q.y+1.))*step(abs(q.x),.8)*sharp)*broad);
      }else if(top){
        vec3 lacquer=tint;
        float spot=0.;
        if(ink.a>.9){
          // Its own piece of the painting, cut from top to where the next one lies.
          vec2 cell=vec2(mod(trait.x,${fall.cols}.),floor(trait.x/${fall.cols}.+.0005));
          float along=(loc.y-.952)/1.048;
          vec2 st=(cell+vec2(loc.x/stone.x+.5,face.z>0.?1.-along:along))/board;
          vec2 gx=dFdx(loc.xy)*vec2(1./stone.x,1./1.048)/board,gy=dFdy(loc.xy)*vec2(1./stone.x,1./1.048)/board;
          lacquer=enamel(face.z>0.?textureGrad(artFront,st,gx,gy).rgb:textureGrad(artBack,st,gx,gy).rgb);
        }else{
          float count=floor(ink.a*9.6);
          spot=pips(h,count,.19,w,1.);
          lacquer=night(tint,vec2(mod(trait.x,${fall.cols}.),floor(trait.x/${fall.cols}.+.0005)));
          lacquer*=1.-.2*mix(count/9.*.38,spot,sharp);
        }
        // Upright it keeps its picture to itself: the lacquer is black until
        // the lamp gets at it.
        c=mix(body,mix(vec3(.012,.011,.016)+.02*spot,lacquer,lying.x),inset*broad);
        gloss=140.;
        coat=mix(.8,.3,inset*lying.x);
      }else{
        float count=mod(floor(trait.x*.754877*7.),7.);
        float spot=pips(h,count,.2,w,1.)*sharp;
        vec3 dark=vec3(.62,.37,.13);
        c=mix(c,dark,max(spot,smoothstep(.06+w,.03,abs(q.y+1.))*sharp)*broad);
      }
    }
    // Between standing dominoes it is dark near the table.
    float low=letter?1.:trait.x<${fall.field}.?sat(.16+.62*at.y):sat(.45+.4*at.y);
    float open=low*low*(3.-2.*low);
    float lamp=lampAt(at,n,${kind === 'mirror' ? '1.' : '4.'});
    vec3 fill=trait.z>.5?c*vec3(.26,.22,.19)*(.55+.45*open):vec3(0.);
    c=lit(c,at,n,v,gloss,coat,mix(.2,1.,open),lamp)+fill;
    // A struck domino rings with light for a moment.
    c+=mix(tint,ivory,.25)*trait.y*(.1+.9*trait.z)*(letter?1.:.5);
    if(trait.x<${fall.field - 1}.5)c+=vec3(1.,.2,.03)*trait.y*raising*(1.6-.5*loc.y);
    gl_FragColor=vec4(mix(c,distant,broadly),1.);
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
  uniform vec4 bar;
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
  varying float glowing,clear;
  void main(){
    vec3 p=position,n=normal;
    glowing=0.;
    clear=1.;
    if(mover>13.5){
      // Out of its slot, or below the wood, where nothing is to be seen of it.
      p=bar.z>.5?vec3(p.x,max(p.y+bar.y,-.02),p.z+bar.x):vec3(0.);
      glowing=bar.w;
      // The light leaves it as it goes under, before the wood closes over it.
      clear=smoothstep(-3.9,-.4,bar.y);
    }else if(mover>12.5){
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
  varying float glowing,clear;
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
      c=mix(vec3(.045,.018,.012),vec3(.2,.085,.04),g*.6+.4*h);
    }else if(m==1){
      // Book cloth with gilt lines near the ends of the spine.
      vec3 dyed=mix(dye[int(made.y+.001)%3]*.42,vec3(.12,.02,.022),.35+.5*fract(made.y+.001))*.5;
      // Hide, cracked and handled for a few hundred years.
      float worn=noise(vec2(at.x*2.1+at.z*.7,at.y*2.7+at.z*1.3));
      float weave=(.45+.8*worn)*(1.-.6*bell(14.*(noise(at.xz*1.7+at.y*2.3)-.5)));
      c=dyed*weave;
      float gilt=smoothstep(.02,.008,abs(abs(made.z-.5)-.36))+smoothstep(.02,.008,abs(abs(made.z-.5)-.4))+step(.3,made.w)*step(made.w,.7)*step(abs(made.z-.5),.2)*step(.5,noise(vec2(made.z*70.,3.)));
      c=mix(c,vec3(1.,.64,.25)*(.25+room(reflect(-v,n),.3)),sat(gilt)*step(0.,made.w));
      coat=.16;
    }else if(m==2){
      c=vec3(.36,.27,.16)*(.5+.4*noise(vec2(at.y*46.,2.+at.x*.4+at.z*.4)));
      coat=.05;
    }else if(m==3){
      // Blackened silver; the old gilding is left in what is engraved.
      c=vec3(.05,.047,.05)*(.6+.8*noise(at.xz*1.3+at.y*2.))+.3*room(reflect(-v,n),.2)*vec3(1.,.72,.5);
      float a=made.z*tau;
      float vine=smoothstep(.16,.1,abs(made.w-.55-.12*sin(6.*a)))+smoothstep(.02,.012,abs(made.w-.9))+smoothstep(.02,.012,abs(made.w-.2));
      float leaf=smoothstep(.09,.07,length(vec2(fract(a*12./tau)-.5,(made.w-.55+.12*sin(6.*a))*1.2)*vec2(.8,.6)));
      c=mix(c,vec3(.62,.34,.1)*(.35+room(reflect(-v,n),.3)),sat(vine*.8+leaf)*step(0.,made.w));
      gloss=140.;coat=.8;
    }else if(m==4){
      c=vec3(.05,.003,.005)*(.6+.4*sat(made.w+.4));
      gloss=300.;coat=.7;
      n=normalize(n+.03*vec3(sin(5.*at.x+3.*clock),0.,cos(6.*at.z+2.4*clock)));
      // The blow rings it: rounds run in from the wall of the cup.
      vec2 o=at.xz-vec2(feet.x,feet.w);
      float r=length(o),t=jolt.w-.3;
      float ring=sin(4.2*r+17.*t)*smoothstep(0.,.25,t)*exp(-1.3*max(0.,t));
      n=normalize(n+vec3(o.x,0.,o.y)/max(r,.3)*.28*ring);
      c*=1.+.7*max(0.,ring);
    }else if(m==5){
      c=vec3(.5,.4,.25)*(.62+.45*noise(vec2(at.x*3.,at.z*.9)))*(1.-.35*smoothstep(.6,1.,noise(at.xz*1.1)));gloss=120.;coat=.6;
      c+=mix(dye[int(made.y+.001)%3],vec3(1.,.8,.5),.3)*glowing*.9;
    }else if(m==6){
      c=vec3(.012,.011,.013);gloss=240.;coat=1.3;
      c+=mix(dye[1],vec3(1.,.8,.5),.3)*glowing*.5;
    }else if(m==8){
      // Tallow, with the flame shining down into it.
      c=vec3(.5,.36,.2)*(.7+.4*noise(vec2(at.x*2.+at.z*2.,at.y*.5)));
      c+=vec3(1.,.36,.08)*1.5*exp(-3.4*(1.-made.w)*made.y);
      gloss=30.;coat=.3;
    }else if(m==9){
      c=vec3(.03,.02,.02)+vec3(2.2,.5,.08)*glowing;
    }else{
      c=vec3(.75,.47,.18);
      gloss=120.;coat=1.;
      c=c*.5+vec3(1.,.7,.34)*room(reflect(-v,n),.1)*1.3;
    }
    float lamp=lampAt(at,n,${kind === 'mirror' ? '1.' : '4.'});
    float open=mix(.35,1.,sat(.4+.3*at.y));
    gl_FragColor=vec4(lit(c,at,n,v,gloss,coat,open,lamp)*clear,1.);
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
    vec3 wood=mix(vec3(.02,.006,.005),vec3(.088,.022,.011),vein*.6+.3*fine);
    // A line of brass is let into the wood around the field.
    vec2 b=abs(at.xz-vec2(0.,0.))-vec2(${fall.cols / 2 + 2.2},${fall.rows / 2 + 2.2});
    float d=abs(length(max(b,0.))+min(max(b.x,b.y),0.));
    float w=fwidth(d);
    float brass=smoothstep(.11+w,.09,d)*min(1.,.2/w);
    vec3 n=vec3(0.,1.,0.);
    float lamp=lampAt(at,n,4.);
    vec3 c=wood*(lampColor*1.75*keyTo.y*lamp+vec3(.16,.13,.14));
    // The two slots that the bar comes out of, edged with the same brass.
    vec2 s=vec2(abs(at.x)-63.4,abs(abs(at.z)-${slot})-.6);
    float cut=max(s.x,s.y),wc=fwidth(cut);
    brass=max(brass,smoothstep(.1+wc,.07,abs(cut-.09))*min(1.,.18/wc));
    c*=1.-.93*smoothstep(wc,-wc,cut);
    c=mix(c,vec3(.6,.33,.11)*(.15+.8*lamp),brass);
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
    vec3 seen=mix(min(room(r,.1),vec3(.3,.22,.17)),m.rgb,m.a);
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
    vec4 wall=windowLight(q);
    vec3 c=mix(vec3(.034,.016,.014),vec3(.012,.008,.014),smoothstep(-.05,.4,q.y));
    c+=vec3(.1,.032,.01)*(.6+.4*wall.x)*bell(6.*(q.y-.02));
    // Three tall windows and the city going to bed behind them.
    for(int i=-2;i<3;i++){
      vec2 k=(q-vec2(.52*float(i),.2))/vec2(.17,.235);
      // Pointed arches, leaded in lozenges.
      float arch=k.y>.1?length(vec2(abs(k.x)+.75,1.5*(k.y-.1)))/1.75:abs(k.x);
      float open=smoothstep(1.02,.95,arch)*smoothstep(-.96,-.86,k.y);
      vec2 g=vec2(k.x*3.4+k.y*4.6,k.x*3.4-k.y*4.6),lead=abs(fract(g)-.5);
      float bars=smoothstep(.5,.42,max(lead.x,lead.y))*smoothstep(.0,.07,abs(k.x));
      vec2 pane=floor(g);
      float kind=hash21(pane+float(i)*7.);
      vec3 dusk=mix(vec3(.9,.2,.05),vec3(.05,.07,.3),smoothstep(-.8,.35,k.y+.12*wall.y));
      dusk*=mix(vec3(1.),kind<.3?vec3(1.5,.3,.2):kind<.55?vec3(.35,.7,1.5):kind<.75?vec3(1.4,1.,.3):vec3(.9,.5,1.1),.75)*(.55+.7*hash21(pane.yx+3.));
      // Spires across the river.
      float f=q.x*9.+float(i),t=abs(fract(f)-.5);
      float roof=-.72+.5*hash21(vec2(floor(f),4.))*smoothstep(.4,.02,t);
      dusk=mix(dusk,vec3(.02,.008,.016),smoothstep(.04,-.04,k.y-roof));
      c+=mix(vec3(dot(dusk,vec3(.3,.6,.1)))*vec3(1.,.55,.4),dusk,.62)*open*mix(.06,1.,bars)*.24;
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
