import { heavens } from './sky.js';
import { stageGLSL } from './stage.js';
import { lineGLSL, pieceGLSL } from './hide.js';
import { lines, stations } from './stardust-cat.js';

// Heights of the floor and of the wall behind, and the size of the cat.
export const floorAt = -1.6,
  wallAt = -34,
  scale = 4.2;
// Between the stars and in the fur of the cat there is one and the same sky.
export const nightGLSL = /* glsl */ `
${heavens}
vec3 night(vec3 ray){return heavens(ray)*.6+vec3(.007,.005,.017);}
// Stars that a cat drank, seen through its coat: a whirlpool around the heart.
vec3 whirl(vec2 q,float turnBy){
  float r=length(q),a=atan(q.y,q.x);
  float arm=pow(.5+.5*cos(2.*a+5.2*log(r+.12)+turnBy),2.2);
  vec2 cell=q*9.;
  vec2 o=fract(cell)-.5;
  float k=hash21(floor(cell)+3.);
  float star=exp(-90.*dot(o-.5*vec2(k-.5,fract(k*17.)-.5),o-.5*vec2(k-.5,fract(k*17.)-.5)))*step(.35,k);
  vec3 c=mix(vec3(1.,.9,.66),mix(dye[1],dye[2],smoothstep(.45,1.,r)),smoothstep(.05,.5,r));
  return c*(arm*(.5+3.4*star)*smoothstep(1.15,.35,r)+.8*exp(-34.*r*r)+.1*exp(-4.*r*r));
}
`;
const common = /* glsl */ `
${stageGLSL}
uniform vec4 meal;   // how much milk, how much of the cat is seen, the room, drunk
uniform vec4 heart;  // where the drunk stars turn, and the size of them
uniform vec4 mien;   // tongue, ears, lids, pupil
uniform vec3 iris[2],tinge;
varying vec3 at,vN,inner;
varying vec4 tint;
varying vec4 spot;
`;
const posed = /* glsl */ `
${common}
uniform vec3 skull,ahead,over;
uniform vec4 stand;  // where on the floor, how it is turned, how large
uniform float flick;
${lineGLSL(stations)}void hang(vec4 joint,vec3 o,vec3 n,out vec3 p,out vec3 N){
  int k=int(joint.x+.5);
  vec3 c;mat3 m;
  if(k<${lines})line(k,joint.y,c,m);
  else{
    c=skull;m=mat3(ahead,over,cross(ahead,over));
    if(k==7){
      vec3 root=vec3(.66,-.4,0.);
      o=mix(root,o,max(.02,mien.x));
    }else if(k==8){
      // Ears turn on their root.
      vec3 root=vec3(0.,.55,.55*joint.w);
      float lay=mien.y+flick*step(0.,joint.w);
      mat2 r=turn(.7*lay);
      o-=root;
      o.xy=r*o.xy;n.xy=r*n.xy;
      o.zy=turn(-.35*lay*joint.w)*o.zy;
      o+=root;
    }
  }
  p=c+m*o;
  N=m*n;
  p.y*=1.;
  mat2 r=turn(stand.z);
  p.xz=r*(p.xz*stand.w)+stand.xy;
  p.y=p.y*stand.w+${floorAt.toFixed(1)};
  N.xz=r*N.xz;
}
`;
const light = /* glsl */ `
${nightGLSL}
const vec3 moon=normalize(vec3(-.62,.55,-.5));
// The coat: a hole in the shape of a cat, with a little light on its hair.
vec3 coatOf(vec3 n,vec3 v,float hair){
  vec3 c=night(-v)*(1.+.5*meal.y);
  // The nearer it comes the larger its stars.
  vec2 uv=vec2(atan(-v.x,v.z),asin(-v.y));
  float big=1.5*pinpoints(uv*31.+7.,.22)+1.7*pinpoints(uv*14.,.13);
  c+=mix(vec3(.62,.8,1.),mix(vec3(1.,.86,.66),tinge+.4,.35),fract(43.*hash21(floor(uv*14.))))*big*(.75+.5*lightLevel.w)*meal.y;
  float far=smoothstep(0.,1.,meal.y);
  // Haze of its own color, so that it is more than black.
  vec3 haze=mix(dye[1],tinge,.72);
  float nv=sat(dot(n,v));
  c+=haze*(.006+.022*sat(.6*n.y+.4)*nv)*far;
  vec3 L=vec3(0.,.4,0.)-at;
  float near=length(L);L/=near;
  vec3 warm=mix(vec3(1.,.7,.6),dye[1],.6);
  c+=warm*(.2*sat(dot(n,L)*.75+.25)*hair*meal.x/(1.+.012*near*near))*far;
  float edge=pow(1.-nv,2.6);
  c+=mix(vec3(.5,.7,1.25),haze,.35)*edge*(.16+1.05*sat(dot(n,moon)+.25))*hair*far;
  if(meal.w>.001){
    vec3 X=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
    vec3 Y=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
    vec3 q=(at-heart.xyz)/heart.w;
    c+=whirl(vec2(dot(q,X),dot(q,Y)),-.9*clock)*meal.w*(.3+.6*hair)*smoothstep(1.4,1.,length(q))*(.75+.5*mass.x);
  }
  return c;
}
`;
export const skinVertex = /* glsl */ `
${posed}
attribute vec4 joint,paint;
void main(){
  vec3 q=position,p,n;
  q.y+=joint.z*sin(2.1*clock+joint.w*1.7);
  hang(joint,q,normal,p,n);
  at=p;vN=n;
  inner=paint.w>2.5&&paint.w<3.5?paint.xyz:position;
  tint=paint;spot=joint;
  gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
}
`;
export const skinFragment = /* glsl */ `
${common}
${light}
uniform vec2 gaze;
void main(){
  vec3 v=normalize(cameraPosition-at),n=normalize(vN);
  if(dot(n,v)<0.)n=-n;
  int matter=int(tint.w+.5);
  vec3 c=coatOf(n,v,.55);
  if(matter==3){
    vec3 e=normalize(inner);
    vec3 look=normalize(vec3(1.,gaze.y,gaze.x+.16*spot.w));
    vec3 a=normalize(cross(vec3(0.,1.,0.),look)),b=cross(look,a);
    vec2 q=vec2(dot(e,a),dot(e,b));
    float r=length(q);
    // Gold, with fibres, around a slit that opens in the dark.
    float slit=(length(q/vec2(mix(.07,.5,mien.w),mix(.62,.6,mien.w)))-1.)*mix(.12,.5,mien.w);
    float t=atan(q.y,q.x);
    float ray=.72+.28*sin(37.*t+3.*sin(5.*t))*sin(19.*t+8.*r);
    vec3 i=mix(iris[0],iris[1],smoothstep(.3,.8,r))*ray*(1.15-.35*smoothstep(.0,-.7,b.y*q.y));
    i=mix(vec3(.004,.003,.008),i,smoothstep(-.01,.05,slit));
    i*=smoothstep(.9,.78,r);
    // What it sees: a small whirlpool of light.
    vec2 g=(q-vec2(-.05,-.2))*vec2(1.,2.6)*3.1;
    i+=whirl(g,-.5*clock)*.55*meal.x*step(length(g),1.1);
    i+=vec3(1.4)*smoothstep(.1,.06,length(q-vec2(-.24,.3)));
    float open=mien.z,top=mix(-.32,.78,open)-.42*q.x*q.x-.03*q.x*spot.w,low=mix(-.36,-.86,open)+.4*q.x*q.x;
    float lid=min(top-q.y,q.y-low);
    float line=smoothstep(.0,.07,lid);
    // Closed lids must be as dark as the sky, or the riddle is given away.
    c=mix(c,i,smoothstep(-.01,.02,lid));
    c*=mix(1.,.25+.75*line,step(0.,lid));
    c+=mix(iris[0],vec3(.7,.8,1.),.5)*.25*bell(lid*26.)*meal.y*step(lid,0.);
  }else if(matter==1){
    c+=mix(vec3(.5,.16,.2),dye[1],.35)*(.05+.2*sat(n.z))*(.35+.65*smoothstep(0.,.6,tint.y))*meal.y;
  }else if(matter==2){
    vec3 b=tint.x>.5?vec3(.95,.27,.33):vec3(.5,.16,.2);
    c=b*(.18+.75*sat(dot(n,normalize(vec3(-.3,.5,.8)))))*(.4+.6*meal.y);
    c+=vec3(.7)*pow(sat(dot(normalize(v+vec3(-.3,.8,.5)),n)),30.);
    if(tint.x>.5)c+=mix(vec3(1.,.9,.7),dye[2],.3)*meal.x*smoothstep(.55,1.,tint.y)*1.3;
    c=mix(night(-v),c,meal.y);
  }else if(matter==4)c=mix(night(-v),vec3(.6,.72,.95),meal.y);
  gl_FragColor=vec4(max(c,vec3(0.)),1.);
}
`;
export const coatVertex = /* glsl */ `
${posed}
${pieceGLSL}
varying vec2 leaf;
void main(){
  vec3 d=way.xyz,n=normalize(face.xyz-d*dot(face.xyz,d));
  // The coat breathes with the music and bristles along the back on a strong note.
  vec4 A1=texelFetch(neuralA,fieldCell(field1,gl_InstanceID&2047),0);
  float lift=.1*A1.x+.3*max(0.,chordAt(hinge.y,.3).x)+hinge.z*sin(1.6*clock+9.*hinge.w+3.*hinge.y);
  vec3 e=d;d=e*cos(lift)+n*sin(lift);n=n*cos(lift)-e*sin(lift);
  vec3 p,N,q,M;
  piece(d,n,p,N);
  hang(hinge,p,N,q,M);
  at=q;vN=M;
  tint=coat;spot=hinge;inner=p;
  leaf=position.xy;
  gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
}
`;
export const coatFragment = /* glsl */ `
${common}
${light}
varying vec2 leaf;
void main(){
  vec3 v=normalize(cameraPosition-at),n=normalize(vN);
  if(dot(n,v)<0.)n=-n;
  float k=leaf.y,own=tint.x;
  // Tips catch the light, roots are dark.
  vec3 c=coatOf(n,v,.35+1.25*k*(.5+own));
  c*=mix(1.,.72+.38*smoothstep(.0,.6,k),meal.y);
  gl_FragColor=vec4(max(c,vec3(0.)),1.);
}
`;
// The dish: dark glaze inside, white outside with fish that swim round it.
export const dishVertex = /* glsl */ `
varying vec3 at,vN;varying float way;
void main(){
  way=uv.y;
  at=(modelMatrix*vec4(position,1.)).xyz;
  vN=normalize(mat3(modelMatrix)*normal);
  gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
}
`;
export const dishFragment = /* glsl */ `
${stageGLSL}
uniform vec4 meal;
varying vec3 at,vN;varying float way;
void main(){
  vec3 v=normalize(cameraPosition-at),n=normalize(vN);
  if(dot(n,v)<0.)n=-n;
  float r=length(at.xz),a=atan(at.z,at.x)/tau;
  float inside=step(way,.5);
  vec3 blue=vec3(.035,.09,.34);
  vec3 c=vec3(.86,.88,.93);
  // Painted fish between two lines.
  float h=inside>.5?(r-6.9)/.52:(at.y+.38)/.5;
  vec2 q=vec2((fract(a*13.)-.5)*3.6,h*.95);
  float fish=length(q*vec2(.9,1.75)-vec2(.12,0.))-.55;
  fish=min(fish,max(abs(q.y)-.55*(-.45-q.x)-.06,max(-q.x-1.05,q.x+.4)));
  float ink=smoothstep(.06,-.03,fish)*(1.-smoothstep(.1,.05,length(q-vec2(.42,.08))));
  ink=max(ink,bell((h-1.32)*13.));
  ink=max(ink,bell((h+1.35)*15.));
  c=mix(c,blue,ink);
  vec3 glaze=mix(vec3(.006,.01,.034),vec3(.02,.05,.15),smoothstep(5.,7.7,r));
  c=mix(c,glaze,inside*smoothstep(6.15,5.95,r));
  c=mix(c,vec3(1.,.72,.3),inside*bell((r-6.1)*11.));
  c=mix(c,vec3(1.,.72,.3),bell((r-7.76)*13.)*step(.45,at.y));
  const vec3 moon=normalize(vec3(-.62,.62,.3));
  vec3 lit=c*(vec3(.42,.52,.85)*sat(dot(n,moon)*.8+.2)*.62+vec3(.05,.055,.1));
  lit+=c*mix(vec3(1.,.8,.55),dye[1],.3)*meal.x*(inside*.3+.35*smoothstep(-.3,.7,at.y));
  lit+=vec3(.7,.8,1.)*pow(sat(dot(normalize(moon+v),n)),70.)*.7;
  lit+=vec3(.25,.35,.7)*pow(1.-sat(dot(n,v)),4.)*.35;
  gl_FragColor=vec4(lit,meal.z);
}
`;
// Night, and in front of it, when the lamp of the moon is up, a kitchen.
export const roomGLSL = /* glsl */ `
${nightGLSL}
uniform vec4 meal;
float oblong(vec2 q,vec2 b){q=abs(q)-b;return length(max(q,0.))+min(max(q.x,q.y),0.);}
vec3 kitchen(vec3 ray){
  vec3 o=cameraPosition;
  float down=(${floorAt.toFixed(1)}-o.y)/min(ray.y,-1.e-4),back=(${wallAt.toFixed(1)}-o.z)/min(ray.z,-1.e-4);
  vec3 warm=mix(vec3(1.,.8,.55),dye[1],.3)*meal.x;
  if(ray.y<0.&&down<back){
    vec2 p=(o+ray*down).xz;
    // Boards that run to the wall.
    float board=p.x/3.4,row=floor(board),f=fract(board);
    float joint=fract((p.y+row*7.3)/19.);
    float grain=noise(vec2(p.x*3.6+3.*noise(vec2(p.x*.7,p.y*.13)),p.y*.22+row*9.))*.6+.4*noise(vec2(p.x*13.,p.y*.5+row));
    vec3 wood=mix(vec3(.052,.036,.046),vec3(.135,.085,.075),grain)*(.75+.5*hash21(vec2(row,floor((p.y+row*7.3)/19.))));
    float aa=fwidth(board);
    wood*=1.-.75*smoothstep(.022+aa,.0,min(f,1.-f))-.6*smoothstep(.006,.0,min(joint,1.-joint));
    // Moonlight through the panes of the window.
    vec2 w=p-vec2(-13.5,5.5);w.x+=.55*w.y;
    float pane=smoothstep(.5,-.5,oblong(w,vec2(7.,8.5)))*smoothstep(.3,.75,abs(w.x))*smoothstep(.3,.75,abs(w.y));
    float shade=smoothstep(.4,1.35,length((p-vec2(0.,-13.))/vec2(9.,11.)))*smoothstep(.8,1.25,length((p-vec2(1.2,-.6))/vec2(8.2,8.2)));
    vec3 c=wood*(vec3(.3,.36,.62)*.55+vec3(.6,.85,1.5)*1.5*pane)*shade;
    c+=wood*warm*3.2*exp(-.17*max(0.,length(p)-6.))*smoothstep(.0,.4,shade);
    // A little of the room mirrored in the varnish.
    c+=warm*.05*exp(-.03*dot(p-vec2(0.,8.),p-vec2(0.,8.)))*grain;
    return c*exp(-.012*max(0.,length(p)-12.));
  }
  vec2 p=(o+ray*back).xy;
  float up=p.y-(${floorAt.toFixed(1)});
  float stripe=.5+.5*cos(p.x*1.25);
  vec3 paper=mix(vec3(.036,.05,.105),vec3(.05,.068,.135),smoothstep(.35,.65,stripe));
  // Sprigs on the wallpaper.
  vec2 s=vec2(fract(p.x/5.03)-.5,fract(p.y/6.+.5*floor(p.x/5.03))-.5)*vec2(5.03,6.);
  float petal=length(s)-.42*(.7+.3*cos(5.*atan(s.y,s.x)));
  paper=mix(paper,vec3(.1,.12,.22),smoothstep(.05,-.05,petal)*.7);
  vec3 c=paper*(.8+.6*warm)*exp(-.00055*dot(p,p));
  c=mix(c,vec3(.1,.115,.2)*(.7+.3*smoothstep(2.4,2.9,up)),smoothstep(3.1,3.,up));
  c*=1.-.6*bell((up-3.05)*6.);
  // The window. There is snow outside, and not one star.
  vec2 g=p-vec2(-21.,15.5);
  float frame=oblong(g,vec2(7.2,8.6));
  vec3 out_=mix(vec3(.2,.3,.62),vec3(.045,.08,.24),smoothstep(-8.,8.,g.y));
  float disc=length(g-vec2(2.7,3.6));
  out_+=vec3(1.1,1.15,1.2)*smoothstep(1.55,1.45,disc)*smoothstep(1.2,1.4,length(g-vec2(3.5,4.1)))+vec3(.2,.27,.45)*exp(-.5*disc);
  float roof=g.y+4.6-.8*abs(fract(g.x*.09+.2)-.5)*7.;
  out_=mix(out_,vec3(.42,.5,.75),smoothstep(.1,-.1,roof));
  out_=mix(out_,vec3(.06,.08,.18),smoothstep(-.7,-.9,roof));
  out_+=vec3(1.,.62,.22)*smoothstep(.1,-.1,oblong(g-vec2(-2.9,-6.),vec2(.5,.7)));
  float bar=min(abs(g.x),abs(g.y));
  c=mix(c,vec3(.17,.2,.33),smoothstep(.95,.85,frame));
  c=mix(c,out_,smoothstep(.05,-.05,frame)*smoothstep(.2,.3,bar));
  c+=vec3(.1,.15,.3)*exp(-.22*max(0.,frame))*.35;
  return c;
}
`;
