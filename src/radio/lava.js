import * as T from 'three';
import { shader, noCull, uniform } from '../world.js';
import { clamp } from '../random.js';
import { studio, stageGLSL, backdrop } from './stage.js';
import { omens } from './dream.js';
import { Wax, pieces, loose, pits, spent, glassRadius } from './wax-troupe.js';
import { throwing, thrownWordsGLSL } from './lava-words.js';

const top = 1.9,
  foot = -1.75,
  wall = -3.6,
  board = -3.4;
// The light of all that wax, gathered into a few lamps.
const lamps = 5;

const lampGLSL = /* glsl */ `
uniform vec4 ends[${pieces}],tails[${pieces}];
uniform vec2 looks[${pieces}];
uniform vec4 gowns[4];
uniform vec4 hollows[${2 * pits}];
uniform float ember;
uniform vec4 face;
uniform float crust;
uniform int figure;
uniform vec4 lampAt[${lamps}];
uniform vec3 lampTint[${lamps}];
uniform int count;
uniform vec4 knead;
uniform vec4 omen;
const float TOP=${top.toFixed(3)},FOOT=${foot.toFixed(3)},WALL=${wall.toFixed(3)},BOARD=${board.toFixed(3)};
float glassAt(float y){return 1.62-.14*sq(y+.3)-.06*(y+.3);}
// Three colors of wax: the two dyes, and what both become where it is hot.
vec3 waxDye(float k){return mix(dye[0],mix(dye[2],vec3(1.,.72,.4),.3),k);}
// And two that only a figure needs: a pale one and a dark one.
vec3 tint(float k){return k>2.5?vec3(.035,.014,.03):k>1.5?vec3(1.,.87,.68):waxDye(k);}
vec3 lampLike(float k){return k>1.5?vec3(0.):waxDye(k);}
// The room, as the metal and the glass see it.
vec3 room(vec3 r){
  vec3 c=mix(vec3(.012,.008,.02),dye[1]*.06+.012,smoothstep(-.4,.9,r.y));
  float soft=bell((r.x+.62)*5.)*smoothstep(-.1,.1,r.y)*smoothstep(.95,.7,r.y)*smoothstep(-.2,.3,r.z);
  c+=vec3(1.,.86,.7)*soft*1.1;
  c+=vec3(.6,.75,1.)*.5*bell((r.x-.8)*12.)*smoothstep(-.2,.2,r.y);
  return c;
}
// Rounded arches of the seventies, five to a stack, every second one upside down.
vec2 paper(vec2 p){
  p/=1.9;
  float col=floor(p.x+.5);
  p.x-=col;
  p.y+=.5*mod(col,2.);
  float row=floor(p.y);
  p.y-=row;
  float r=p.y>.5?length(p-vec2(0.,.5)):abs(p.x);
  float k=r*13.;
  float band=floor(k);
  float w=fwidth(k)*1.2+.02;
  float line=smoothstep(.47-w,.47,abs(fract(k)-.5));
  return vec2(r>.5?6.+mod(row,2.):band,line);
}
// What the lamp throws on a flat thing at p, whose normal is n.
vec3 thrown(vec3 p,vec3 n){
  vec3 c=vec3(0.);
  for(int i=0;i<${lamps};i++){
    vec3 d=lampAt[i].xyz-p;
    float q=dot(d,d);
    c+=lampTint[i]*max(0.,dot(d,n))*inversesqrt(q)/(q*.6+.6);
  }
  vec3 d=vec3(0.,FOOT+.3,0.)-p;
  float q=dot(d,d);
  // The oil throws its own color, wider and dimmer than the wax does.
  float off=dot(p.xy,p.xy);
  c+=dye[1]*(1.+.35*lightLevel.y)*exp(-.04*off)*(1.-.92*exp(-.11*off))*max(0.,n.z);
  return c+mix(dye[0],dye[2],.6)*(1.2+.5*lightLevel.x)*max(0.,-p.z-1.)*.12*exp(-.16*dot(p.xy,p.xy))+mix(dye[2],vec3(1.,.6,.3),.5)*(1.5+.7*lightLevel.x)*max(0.,dot(d,n))*inversesqrt(q)/(q*.5+.5);
}
// The bottle is a lens, and it is never still. Bright lines wander over the wall.
float caustic(vec2 p){
  vec4 f=fieldAt(neuralB,field2,8,p*.9+vec2(.05,-.11)*swift);
  p+=.34*f.xy+.12*sin(p.yx*3.1+.5*swift);
  float a=1.-abs(sin(p.x*2.3+1.4*sin(p.y*1.7+.31*swift)));
  float b=1.-abs(sin(p.y*2.1+1.6*sin(p.x*1.4-.27*swift)+1.));
  return pow(a,7.)+pow(b,7.)+3.*pow(a*b,3.);
}
${thrownWordsGLSL}
vec3 wallAt(vec2 p){
  vec2 q=p-vec2(.3,.4);
  vec2 tile=paper(p);
  float k=tile.x;
  vec3 ink=k<1.?vec3(.95,.56,.2):k<2.?vec3(.55,.13,.06):k<3.?vec3(.9,.7,.42):k<4.?vec3(.32,.09,.07):k<5.?vec3(.75,.3,.1):vec3(.16,.07,.07);
  ink=mix(ink,.5*ink+.2*dye[1]+.1*dye[0],.42);
  ink=mix(ink,vec3(.9,.62,.3),.35*tile.y);
  // Flock paper: the raised arches have a nap.
  float nap=.84+.3*noise(p*vec2(90.,60.))*(.4+.6*mod(k,2.));
  vec3 light=thrown(vec3(p,WALL),vec3(0.,0.,1.));
  float r=length(q*vec2(.8,1.));
  float net=caustic(p*1.15)*smoothstep(4.6,1.2,r);
  // The tall soft shadow of the cap and the foot.
  light*=1.+net*(.7+.7*lightLevel.y);
  // A beat runs outward along the arches.
  float ring=bell((k-6.*fract(.5*travel))*.9)*step(k,5.5);
  light+=.035*mix(dye[1],dye[2],.4);
  return cast_(p,ink*nap*light*(1.3+.8*ring*mass.x),ink*nap,net);
}
`;

const waxGLSL = /* glsl */ `
int near_[34];
int many;
bool carved;
int pits_[${pits}],pitted;
// The exact distance to a round cone, after Inigo Quilez.
float cone(vec3 p,int i){
  vec4 a=ends[i],b=tails[i];
  vec3 d=b.xyz-a.xyz,q=p-a.xyz;
  float l2=dot(d,d),rr=a.w-b.w,a2=l2-rr*rr;
  if(a2<1e-5)return rr>0.?length(q)-a.w:length(p-b.xyz)-b.w;
  float il2=1./l2,y=dot(q,d),z=y-l2;
  vec3 e=q*l2-d*y;
  float x2=dot(e,e),y2=y*y*l2,z2=z*z*l2,k=sign(rr)*rr*rr*x2;
  if(sign(z)*a2*z2>k)return sqrt(x2+z2)*il2-b.w;
  if(sign(y)*a2*y2<k)return sqrt(x2+y2)*il2-a.w;
  return (sqrt(x2*a2*il2)+y*rr)*il2-a.w;
}
float soft(float a,float b,float k){
  float h=max(k-abs(a-b),0.)/k;
  return min(a,b)-h*h*k*.25;
}
float pools(vec3 p){
  // Kicks run out over the molten pool as rings.
  float r=length(p.xz);
  float ring=.022*knead.y*sin(9.*r-7.*clock)*exp(-1.2*r);
  float low=length(p-vec3(0.,-4.12,0.))-2.62-ring;
  float high=length(p-vec3(0.,4.36,0.))-2.62;
  return min(low,high);
}
// The pool pulled up to a waist. It flares, and its folds swing with the turn.
float gown(vec3 p,int i){
  vec4 a=gowns[2*i],b=gowns[2*i+1];
  float tall=max(.3,a.z+1.47),h=clamp((a.z-p.y)/tall,0.,1.2);
  vec2 q=p.xz-a.xy;
  float r=length(q);
  float wide=b.x*smoothstep(-.02,.12,h)+(a.w-b.x)*pow(h,1.6)+.05*step(0.,b.x)*smoothstep(.2,.15,b.x)*bell((h-.14)*8.);
  if(b.z>.001&&r<wide+.3){
    float g=atan(q.y,q.x);
    wide+=b.z*smoothstep(.08,.9,h)*(cos(7.*g+7.*b.y+1.6*h)+.35*cos(12.*g+9.*b.y-2.*h));
  }
  return max((r-wide)*.74,p.y-a.z);
}
float bulk(vec3 p){
  float d=pools(p);
  if(gowns[1].w>.5)d=soft(d,gown(p,0),.3);
  if(gowns[3].w>.5)d=soft(d,gown(p,1),.2);
  return d;
}
// How deep p is in what is pressed out of a figure: distance, and how far back.
vec2 pit(vec3 p){
  vec2 k=vec2(9.,0.);
  for(int i=0;i<${pits};i++){
    vec4 a=hollows[2*i];
    if(a.w<=-.5)continue;
    vec3 d=hollows[2*i+1].xyz-a.xyz,q=p-a.xyz;
    float l=dot(q,d)/max(dot(d,d),1e-4);
    float c=length(q-d*clamp(l,0.,1.))-a.w;
    if(c<k.x)k=vec2(c,i<6?0.:sat((l-1.)*length(d)/a.w));
  }
  return k;
}
float carve(vec3 p,float d){
  // Too short a step does no harm. Only near the surface must it be right.
  if(!carved||d>.03)return d;
  for(int n=0;n<${pits};n++){
    if(n>=pitted)break;
    int i=pits_[n];
    vec4 a=hollows[2*i];
    vec3 e=hollows[2*i+1].xyz-a.xyz,q=p-a.xyz;
    d=-soft(-d,length(q-e*clamp(dot(q,e)/max(dot(e,e),1e-4),0.,1.))-a.w,.07);
  }
  return d;
}
// Where p is on the head, which carries its skin with it.
vec2 turned;
vec3 onFace(vec3 p){
  p-=face.xyz;
  return vec3(p.x*turned.x-p.z*turned.y,p.y,p.z*turned.x+p.x*turned.y);
}
// Wax that has run and set, over and over: ridges down it, and lumps.
float rough(vec3 p){
  vec3 q=onFace(p);
  float s=q.x*13.+q.z*7.+1.6*sin(q.y*3.1+2.*q.x)+.7*sin(q.y*7.7);
  return .013*(abs(sin(s))-.6)+.012*sin(q.x*9.+1.)*sin(q.y*11.+q.x*3.);
}
// Off where only the bulk of the wax is asked for.
bool grained;
float wax(vec3 p){
  float d=bulk(p),over=9.;
  for(int n=0;n<34;n++){
    if(n>=many)break;
    float c=cone(p,near_[n]),k=looks[near_[n]].y;
    // Threads hang across what is hollow.
    if(k<0.)over=min(over,c);
    else d=soft(d,c,k);
  }
  d=carve(p,d);
  if(grained&&abs(d)<.05)d+=crust*sat(2.5-50.*abs(d))*rough(p);
  return over<1.?soft(d,over,.05):d;
}
// The same with the dye, which runs together where two pieces do. x is how
// much of it is a plain, opaque color.
float cold;
vec4 waxInk(vec3 p){
  cold=0.;
  float w=exp(-26.*max(0.,bulk(p)));
  vec4 all=vec4(waxDye(.04),0.)*w;
  float sum=w+1e-5;
  if(gowns[3].w>.5){
    w=2.*exp(-40.*max(0.,gown(p,1)));
    all+=vec4(tint(3.),1.)*w;
    sum+=w;
  }
  for(int n=0;n<34;n++){
    if(n>=many)break;
    vec2 k=looks[near_[n]];
    w=exp(-max(0.,cone(p,near_[n]))*min(4./abs(k.y),150.))*(k.x>1.5?5.:1.);
    all+=vec4(tint(k.x),step(1.5,k.x))*w;
    if(near_[n]<figure)cold+=w;
    sum+=w;
  }
  cold=crust*cold/sum;
  return all/sum;
}
// Cracks in a skin that has set over something hot: how near p is to one.
float crack(vec2 p){
  vec2 c=floor(p);
  float a=9.,b=9.;
  for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){
    vec2 g=c+vec2(i,j);
    float h=fract(sin(dot(g,vec2(127.1,311.7)))*43758.5);
    vec2 d=g+.5+.42*(2.*fract(h*vec2(17.,71.))-1.)-p;
    float q=dot(d,d);
    if(q<a){b=a;a=q;}else b=min(b,q);
  }
  return sqrt(b)-sqrt(a);
}
`;

function vessel(w) {
  const rows = 40,
    profile = Array.from({ length: rows + 1 }, (_, i) => {
      const y = foot + ((top - foot) * i) / rows;
      return new T.Vector2(glassRadius(y), y);
    });
  const mesh = noCull(
    new T.LatheGeometry(profile, 96),
    shader(
      w.uniforms,
      /* glsl */ `
      varying vec3 at,nor;
      void main(){
        at=position;
        nor=normal;
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }
    `,
      /* glsl */ `
      ${stageGLSL}
      ${lampGLSL}
      ${waxGLSL}
      varying vec3 at,nor;
      void main(){
        vec3 rd=normalize(at-cameraPosition),n=normalize(nor);
        n=normalize(vec3(at.x,length(at.xz)*(.28*(at.y+.3)+.06),at.z));
        float facing=sat(-dot(rd,n));
        // Real glass and oil would bend it more. This much keeps a dancer slim.
        vec3 ray=refract(rd,n,1./1.13);
        vec3 o=at;
        // Where the ray leaves the bottle.
        float a=dot(ray.xz,ray.xz),b=dot(o.xz,ray.xz),far=-2.*b/max(a,.001);
        for(int i=0;i<3;i++){
          vec3 q=o+ray*far;
          float r=length(q.xz);
          far-=(r-glassAt(clamp(q.y,FOOT,TOP)))/max(.2,dot(q.xz,ray.xz)/max(r,.01)+ray.y*(.28*(q.y+.3)+.06));
        }
        if(ray.y<0.)far=min(far,(FOOT-o.y)/ray.y);
        else if(ray.y>0.)far=min(far,(TOP-o.y)/ray.y);
        far=max(far,0.);
        // Keep only the pieces this ray can touch, and add up their glow.
        many=0;
        float start=far;
        pitted=0;
        if(crust>0.)for(int i=0;i<${pits};i++){
          vec4 a=hollows[2*i];
          if(a.w<=-.5)continue;
          vec3 q=.5*(a.xyz+hollows[2*i+1].xyz)-o;
          float s=dot(q,ray);
          if(dot(q,q)-s*s<sq(a.w+.07+.5*length(hollows[2*i+1].xyz-a.xyz)))pits_[pitted++]=i;
        }
        carved=pitted>0;
        vec3 halo=vec3(0.);
        for(int i=0;i<${pieces};i++){
          if(i>=count)break;
          vec4 u=ends[i],v=tails[i];
          vec3 mid=.5*(u.xyz+v.xyz)-o;
          float girth=max(u.w,v.w);
          float size=.5*length(u.xyz-v.xyz)+girth;
          float s=dot(mid,ray);
          float off=length(mid-s*ray);
          float k=abs(looks[i].y);
          halo+=lampLike(looks[i].x)*girth*girth*3.2*exp(-max(0.,off-.6*size)*3.4);
          if(off<size+k+.02&&many<34&&s>-size){
            // Long thin ones fill little of their ball: how near does the ray pass?
            vec3 g=u.xyz-o,e=v.xyz-u.xyz;
            float b=dot(ray,e);
            g+=e*clamp((b*dot(ray,g)-dot(e,g))/max(dot(e,e)-b*b,1e-5),0.,1.);
            g-=ray*dot(ray,g);
            if(dot(g,g)>sq(girth+k+.02))continue;
            near_[many++]=i;
            // Where the ray enters the ball round it, or the endless tube round it,
            // whichever is later: long ones would hold it up far too early.
            // Many that lie together swell further than one does.
            float room=(i<figure?1.:1.6)*k+.02,enter=s-sqrt(max(0.,sq(size+room)-off*off));
            float ee=dot(e,e),lean=ee-b*b;
            if(lean>.02*ee&&ee>1e-4){
              vec3 a=u.xyz-o;
              float ae=dot(a,e),tc=(dot(ray,a)*ee-ae*b)/lean;
              vec3 apart=a+e*((b*tc-ae)/ee)-ray*tc;
              enter=max(enter,tc-sqrt(max(0.,sq(girth+room)-dot(apart,apart))*ee/lean));
            }
            start=min(start,enter);
          }
        }
        for(int i=0;i<2;i++){
          if(gowns[2*i+1].w<.5)continue;
          vec2 d=ray.xz,g=o.xz-gowns[2*i].xy;
          float l=max(dot(d,d),.001),m=dot(g,d)/l,r=gowns[2*i].w+.45;
          float q=m*m-(dot(g,g)-r*r)/l;
          if(q>0.)start=min(start,-m-sqrt(q));
        }
        // The two pools are always there.
        for(int i=0;i<2;i++){
          vec3 mid=vec3(0.,i==0?-4.12:4.36,0.)-o;
          float s=dot(mid,ray),off2=dot(mid,mid)-s*s;
          if(off2<sq(2.92))start=min(start,s-sqrt(sq(2.92)-off2));
        }
        float t=max(0.,start);
        bool hit=false;
        grained=crust>0.;
        turned=vec2(cos(face.w),sin(face.w));
        float d=1.;
        for(int i=0;i<36;i++){
          if(t>=far)break;
          d=wax(o+ray*t);
          if(d<.003){hit=true;break;}
          t+=max(.01,d*.98);
        }
        // The oil: hot below, deep above.
        float y=o.y+ray.y*min(t,far)*.6;
        vec3 deep=mix(dye[1],dye[1]*dye[1],.2);
        // Old oil has layers that fold into each other and never mix.
        float across=o.x+.4*ray.x*far;
        float layer=.5+.5*sin(3.4*y+1.5*sin(1.7*across+.9*y-.07*swift)+.8*sin(3.1*across-2.3*y+.11*swift)+.12*swift);
        vec3 oil=deep*(.06+.13*layer+.42*exp(-(y-FOOT)*.95)*(1.+.5*lightLevel.x));
        oil+=dye[1].zxy*dye[1].z*.05*(1.-layer);
        oil+=mix(dye[2],dye[1],.7)*.4*exp(-(y-FOOT)*2.4);
        vec3 c;
        if(hit){
          vec3 p=o+ray*t;
          const vec2 e=vec2(1.,0.);
          float h=.004;
          // From here on only what is near p counts: nothing looks further than .34.
          int few=0;
          for(int n=0;n<34;n++){
            if(n>=many)break;
            int i=near_[n];
            if(cone(p,i)<.42+abs(looks[i].y))near_[few++]=i;
          }
          many=few;
          vec4 ink=waxInk(p);
          vec3 m=normalize(vec3(wax(p+h*e.xyy),wax(p+h*e.yxy),wax(p+h*e.yyx))-d);
          grained=false;
          // Pressed flat against the glass, with no oil between.
          float flat_=t<.001?sat(-d*30.):0.;
          m=normalize(mix(m,n,flat_));
          float nv=sat(-dot(m,ray));
          // The bulb is under the pool. Light comes up through the wax itself,
          // so thin parts and undersides glow and thick ones keep their color.
          vec3 bulb=normalize(vec3(0.,FOOT-.4,0.)-p);
          float through=sat(wax(p+bulb*.34)/.34);
          // A black skin lets hardly anything through: there one look is enough.
          float thin=.42+.45*through;
          if(crust<.4)thin=mix(sat(1.+wax(p+ray*.24)/.24),thin,2.5*crust);
          float height=sat((p.y-FOOT)/(TOP-FOOT));
          vec4 grain=fieldAt(neuralA,field1,16,p.xy*1.9+p.zx*.8+vec2(0.,-.13)*swift);
          vec4 warm=fieldAt(neuralA,field3,8,p.xz*1.3+p.y+.07*swift);
          float heat=sat(1.08-.95*height+.12*warm.x+.24*knead.y);
          vec3 base=ink.rgb*(1.+.1*grain.x);
          vec3 hot=mix(mix(base*1.5,mix(dye[2],vec3(1.,.5,.12),.4),.2+.45*smoothstep(.12,.5,base.g/max(base.r,.01))),base*1.5,ink.a);
          float under=.5+.5*dot(m,bulb);
          vec3 lit=base*(.2+.32*under*under)+hot*heat*(.24+.85*under*under)*(.5+.6*through);
          lit+=mix(base,hot,.5)*(.55*thin*(.45+.55*heat)+.34*pow(1.-nv,2.4));
          // Slow veins, as if the dye had never quite mixed.
          float vein=bell((fract(1.5*grain.y+.8*p.y+.35*warm.z)-.5)*4.6)*(1.-ink.a);
          lit*=.86+.3*vein;
          // Soot that went round with the dye, in threads.
          float soot=bell((fract(.9*grain.z-.55*p.y+.6*warm.y)-.5)*7.)*(1.-ink.a);
          lit*=1.-.42*soot;
          // The skin of a figure is cold and black, and splits over what is still
          // molten in it. The cracks go shut in the distance, not to a shimmer.
          float open_=0.;
          if(cold>.01){
            vec3 q=onFace(p);
            float n1=noise(q.xy*vec2(9.,7.)+q.z*5.),n2=noise(q.xy*vec2(23.,17.)-q.z*11.);
            vec2 g=vec2(q.x*5.2+1.6*q.z,q.y*3.4)+.8*vec2(n1,1.-n1)+.28*vec2(n2,-n2)+.4*grain.xy;
            // It has split only where it was pulled: here and there, and never evenly.
            float torn=smoothstep(.02,.6,warm.y+.7*grain.z+.5*n1-.25+.5*sat(-q.y-.55));
            float wide=.11*torn*(.35+n2)+.05*(1.-crust),px=.006*(t+1.);
            if(torn>0.)open_=(1.-smoothstep(wide*.3,wide+px,crack(g)))*torn;
            // Black from the horns and from below. The face is still raw.
            float raw=exp(-5.*dot(q.xy-vec2(0.,-.1),q.xy-vec2(0.,-.1)))*step(0.,q.z);
            float skin=cold*(.35+.6*smoothstep(-.4,.5,grain.y+.6*warm.x+.6*(n1-.5)))*(1.-.6*raw)*(1.-open_);
            vec3 ash=mix(vec3(.02,.011,.013),base*.16,.35)*(.55+.9*n2);
            lit=mix(lit,ash+lit*lit*.35,skin);
            open_*=cold;
            lit+=open_*mix(dye[0]*.8,mix(dye[2],vec3(1.,.4,.05),.5),open_*(.1+.5*heat))*(.3+.35*lightLevel.x+.3*ember);
          }
          // Folds are dark, and what has been near the bulb too often is burnt.
          float ao=sat(wax(p+m*.2)/.2);
          lit*=(.28+.72*ao)*mix(hollows[0].w>-.5?.4:.62,1.,smoothstep(-.7,.6,grain.x+.5*warm.y+.5-height*.5));
          lit=mix(lit,lit*lit*1.3,.6);
          lit*=1.+.35*flat_;
          // Oil and wax hardly differ, so the shine is a soft one.
          vec3 r=reflect(ray,m);
          lit*=mix(1.,.62,ink.a);
          float dull=1.-.8*flat_;
          if(carved){
            vec2 k=pit(p);
            float in_=exp(-55.*max(0.,k.x-.004));
            dull*=1.-in_;
            lit*=1.-.96*in_;
            lit+=mix(dye[0],vec3(1.,.3,.05),.2)*ember*in_*pow(k.y,4.)*.6;
          }
          // One dull light from the side, and the oil round the edges, so that a
          // skin without any shine still has its bones.
          float key=sat(dot(m,normalize(vec3(-.62,.55,.56))));
          lit+=cold*dull*ao*(vec3(.21,.045,.022)*key*key*(.4+.9*lit.r)+dye[1]*.45*pow(1.-nv,2.6));
          // The necks rise above the pool's light. Catch the warm reflection
          // of the copper cap on their ridges and the undersides of the jaws.
          float copper=knead.w*cold*smoothstep(-1.18,-.24,p.y)*dull*(.4+.6*ao);
          float rim=pow(1.-nv,1.65)*(.75+.35*m.y);
          lit+=copper*(vec3(.93,.46,.14)*rim+vec3(.44,.13,.042)*(.22+.78*key));
          // Black wax shows as an edge against the oil.
          lit+=ink.a*pow(1.-nv,2.2)*(dye[0]*.55+dye[1]*.5);
          lit+=dull*(1.-.55*ink.a)*vec3(1.,.86,.74)*(1.-.95*sat(cold*2.5))*(.04*bell((r.x+.55)*3.2)*smoothstep(.0,.5,r.y)*smoothstep(-.1,.4,r.z)+(.24-.12*knead.z)*pow(sat(dot(r,normalize(vec3(-.45,.62,.64)))),mix(26.,9.,cold)));
          c=mix(lit,oil*1.1,1.-exp(-.17*max(0.,t-.4)));
        }else{
          vec3 q=o+ray*far;
          // Through the back of the bottle the wall is the wrong way round.
          vec3 nb=-normalize(vec3(q.x,0.,q.z)),away=refract(ray,nb,1.5);
          if(dot(away,away)<.1)away=ray;
          away.z=min(away.z,-.25);
          vec3 seen=wallAt((q+away*(WALL-q.z)/away.z).xy);
          c=oil+seen*mix(vec3(.3),dye[1]*1.6,.8)*.8;
        }
        // Scattered drops would fog the oil they hang in.
        c+=halo*mix(vec3(1.),dye[1]*1.4,.45)*(hit?.03:.13)*(.8+.5*lightLevel.y)*(1.-.8*knead.z);
        // The glass itself: a dark edge, a bright one, and the window.
        float edge=pow(1.-facing,3.6);
        c*=1.-.62*smoothstep(.62,.95,1.-facing);
        vec3 r=reflect(rd,n);
        c+=room(r)*(.035+.75*edge)+dye[2]*.16*bell((facing-.2)*13.);
        c+=vec3(1.,.93,.86)*.3*bell((n.x+.7)*19.)*smoothstep(-1.5,-.9,at.y)*smoothstep(1.6,1.,at.y)*(.75+.25*step(.05,abs(at.y-.35)));
        c+=vec3(1.,.93,.86)*.1*bell((n.x-.8)*24.)*smoothstep(-1.4,-.6,at.y)*smoothstep(1.4,.6,at.y);
        gl_FragColor=vec4(max(c,vec3(0.)),1.);
      }
    `,
    ),
    1,
  );
  w.scene.add(mesh);
}

// Spun copper under the glass and over it.
function metalwork(w) {
  const turned = (points) =>
    new T.LatheGeometry(
      points.map(([r, y]) => new T.Vector2(r, y)),
      96,
    );
  const rim = glassRadius(foot),
    neck = glassRadius(top);
  const base = turned([
    [2.1, -3.4],
    [2.02, -3.3],
    [1.76, -2.9],
    [1.55, -2.42],
    [1.47, -2.05],
    [rim + 0.12, -1.86],
    [rim + 0.13, -1.74],
    [rim + 0.1, -1.68],
    [rim + 0.005, -1.67],
  ]);
  const cap = turned([
    [neck + 0.005, 1.83],
    [neck + 0.07, 1.84],
    [neck + 0.09, 1.9],
    [neck + 0.05, 1.98],
    [neck - 0.03, 2.3],
    [neck - 0.14, 2.7],
    [neck - 0.2, 2.76],
    [0, 2.79],
  ]);
  for (const g of [base, cap]) {
    w.scene.add(
      noCull(
        g,
        shader(
          w.uniforms,
          /* glsl */ `
          varying vec3 at,nor;
          void main(){
            at=position;nor=normal;
            gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
          }
        `,
          /* glsl */ `
          ${stageGLSL}
          ${lampGLSL}
          varying vec3 at,nor;
          void main(){
            vec3 v=normalize(cameraPosition-at),n=normalize(nor);
            if(dot(n,v)<0.)n=-n;
            // Lathe marks, too fine to count.
            n=normalize(n+vec3(0.,.035*(noise(vec2(at.y*150.,3.))-.5),0.));
            vec3 r=reflect(-v,n);
            vec3 copper=mix(vec3(.98,.55,.32),dye[2],.12);
            vec3 c=copper*room(r)*1.5;
            // The wall behind the viewer is warm with the light of the lamp.
            vec3 glow=waxDye(.4);
            c+=copper*glow*(.05+.16*smoothstep(-.2,.9,-r.z)+.1*smoothstep(-.6,.6,r.y)*step(at.y,0.));
            float lip=at.y<0.?exp(-abs(at.y+1.68)*7.):exp(-abs(at.y-1.84)*9.);
            c+=copper*mix(dye[2],vec3(1.,.55,.2),.5)*lip*(at.y<0.?1.3:.35)*(.8+.5*lightLevel.x)*(.35+.65*sat(at.y<0.?n.y:-n.y+.5));
            c*=.45+.55*smoothstep(0.,.3,abs(n.z)+.2);
            gl_FragColor=vec4(c,1.);
          }
        `,
          { side: T.DoubleSide, forceSinglePass: true },
        ),
        0,
      ),
    );
  }
}

// Where the camera stands for each of them: angle, height, distance, and what
// it looks at. Nothing is ever in the same place twice.
const seats = {
  // Keep the glass in view from the pool to the top of the rising drop.
  lamp: () => [0.035, 0.1, 10.15, 0, -0.36],
  serpents: (t, s) => [0.07 * s, -0.2, 6.9, 0, -0.1],
  waltz: (t, s) =>
    t < 8.4
      ? [-0.3 * s, -0.7, 5.9, -0.62 * s, -0.02]
      : t < 18.4
        ? [0.3 * s, 0.25, 6.2, 0.5 * s, -0.06]
        : t < 23
          ? [0.1 * s, 0.1, 5.4, 0.12 * s, 0.18]
          : [-0.16 * s, 0.15, 9.7, -1.8 * s, -0.36],
  demon: (t, s) =>
    t < 5
      ? [-0.26 * s, -0.5, 6.7, -0.4 * s, -0.12]
      : t < 9
        ? [0.16 * s, 0.05, 6.1, 0.14 * s, 0.07]
        : t < 13.4
          ? [0.05 * s, -0.12, 5.9, 0.05 * s, 0.1]
          : [-0.2 * s, 0.05, 6.7, -0.3 * s, -0.1],
};

// A lava lamp that keeps company. Its wax is blobs most of the time. Then one of
// them grows a neck and horns, the pool rises as the gown of a dancer, and now
// and then what lives in the lamp comes up to the glass and looks out.
export function lava(models, seed) {
  const w = studio(models, seed, 'lava', { bloom: 0.13, exposure: 0.95 });
  // Blood and gold, in oil of the colors that hurt beside them.
  w.palette(
    [0xc20c0c, 0x4a18a6, 0xe89a22],
    [0xb80a10, 0x0c5f6c, 0xe0a02c],
    [0xcc1c06, 0x54149c, 0xf0a428],
    [0xa80618, 0x2038a8, 0xdc8c26],
  );
  const u = w.uniforms,
    vectors = (n = pieces) => uniform(Array.from({ length: n }, () => new T.Vector4()));
  u.ends = vectors();
  u.tails = vectors();
  u.looks = uniform(Array.from({ length: pieces }, () => new T.Vector2(0, 0.1)));
  u.gowns = vectors(4);
  u.lampAt = vectors(lamps);
  u.lampTint = uniform(Array.from({ length: lamps }, () => new T.Color(0)));
  u.hollows = vectors(2 * pits);
  u.ember = uniform(0);
  u.face = uniform(new T.Vector4());
  u.crust = uniform(0);
  u.figure = uniform(0);
  u.count = uniform(0);
  u.knead = uniform(new T.Vector4());
  const wax = new Wax(
    w.design,
    Array.from({ length: loose }, (_, i) => w.sample(i % 3)),
  );
  const omen = omens(w, {
    rest: 36,
    first: 15,
    rise: 1.6,
    hold: 15.6,
    fall: 1.2,
    // It brings the camera close; it lets a title finish first.
    ready: () => wax.act === 'lamp' && !w.inscription?.live && !w.inscription?.due,
  });
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const tick = (dt) =>
    wax.step(dt, {
      punch: w.meter.response.punch,
      bands: w.meter.resonance,
      view: w.movement.action.pose,
      response: w.meter.response,
      stroke: w.stroke,
      rare: omen.value.y,
      activity: w.musicActivity,
      calm: still.matches,
      foresight: w.foresight,
    });
  tick(1 / 30);
  tick(1 / 30);
  const side = w.design[9] + w.design[3] > 0 ? 1 : -1;
  const seat = seats.lamp(),
    speed = seat.map(() => 0),
    before = seat.slice();
  const back = [0.1 * side, -0.25, 8.6, 0.25 * side, -0.12];
  w.simulations.push((dt) => {
    tick(dt);
    // It walks from one place to the next, and is never in a hurry.
    before.splice(0, 5, ...seat);
    // For a big moment it steps back and looks the lamp straight in the face.
    const goal =
      wax.charge > 0 || wax.burst
        ? back
        : (seats[wax.melt < 0 ? wax.act : 'lamp'] ?? seats.lamp)(wax.age, wax.shown % 2 ? side : -side);
    const k = still.matches ? 0.5 : 1.25;
    for (let i = 0; i < 5; i++) {
      speed[i] += dt * (k * k * (goal[i] - seat[i]) - 2 * k * speed[i]);
      seat[i] += dt * speed[i];
    }
  });
  backdrop(
    w,
    /* glsl */ `
    ${lampGLSL}
    // It stands on a sideboard, polished well enough to show it twice.
    vec3 shelf(vec3 ray){
      vec3 p=cameraPosition+ray*(BOARD-cameraPosition.y)/min(ray.y,-.001);
      const float EDGE=2.7;
      vec3 n=vec3(0.,1.,0.);
      float front=step(EDGE,p.z);
      if(front>0.){p=cameraPosition+ray*(EDGE-cameraPosition.z)/min(ray.z,-.05);n=vec3(0.,0.,1.);}
      vec2 q=front>0.?p.xy*vec2(1.,3.):p.xz;
      float grain=noise(vec2(q.x*.8+2.*noise(q*vec2(.5,2.)),q.y*16.))*.6+.4*noise(vec2(q.x*3.,q.y*70.));
      vec3 wood=mix(vec3(.2,.055,.02),vec3(.46,.17,.06),grain);
      vec3 light=thrown(p,n)*(front>0.?.06:1.);
      vec3 c=wood*light*1.3;
      if(front>0.)return c+vec3(.9,.5,.25)*.12*exp(-(BOARD-p.y)*26.)*dot(light,vec3(.3))+wood*dye[1]*.015;
      // Contact shadow of the foot.
      float foot=length(p.xz);
      c*=1.-.75*exp(-max(0.,foot-2.05)*3.2);
      vec3 r=vec3(ray.x,-ray.y,ray.z);
      float shine=.08+.7*pow(1.-sat(r.y),4.);
      vec3 w=p+r*(WALL-p.z)/min(r.z,-.05);
      vec3 seen=wallAt(w.xy)*.8;
      // The bottle in the polish: copper below, and its glow above that.
      float s=-dot(p.xz,r.xz)/max(dot(r.xz,r.xz),.001);
      vec3 near=p+r*s;
      float off=length(near.xz);
      if(s>0.&&off<2.1){
        float body=near.y<-1.7?mix(2.05,1.5,smoothstep(-3.4,-2.,near.y)):glassAt(near.y);
        float in_=smoothstep(body,body-.05,off);
        vec3 lamp=near.y<-1.7?vec3(.5,.24,.12)*(.12+.5*bell((off/body-.5)*5.)):mix(dye[0],dye[1],smoothstep(-1.6,.6,near.y))*.8;
        seen=mix(seen,lamp,in_*smoothstep(1.9,1.6,near.y));
      }
      return c+seen*shine;
    }
    vec3 sky(vec3 ray,vec2 xy){
      vec3 at=cameraPosition+ray*(WALL-cameraPosition.z)/min(ray.z,-.05);
      if(at.y>BOARD)return wallAt(at.xy);
      return shelf(ray);
    }
  `,
  );
  // A phrase tints the oil. Blood stays blood and gold gold: mixed with the oil
  // they would be pink.
  const own = u.dye.value.map((c) => c.clone());
  w.updates.push(() => {
    const [red, oil, gold] = u.dye.value,
      { tideIn, tideOut } = w.movement.response;
    oil.lerp(own[1], 0.6);
    red.copy(own[0]).lerp(own[2], clamp(0.02 + 0.04 * tideIn[0] + 0.04 * tideOut[1], 0, 0.07));
    gold.copy(own[2]).lerp(own[0], clamp(0.1 + 0.1 * tideIn[2] + 0.1 * tideOut[0], 0, 0.22));
  });
  metalwork(w);
  vessel(w);
  const lump = Array.from({ length: lamps }, () => new T.Color());
  w.updates.push((_, fraction) => {
    const n = (u.count.value = wax.read(u.ends.value, u.tails.value, u.looks.value, u.gowns.value, u.hollows.value, fraction));
    // The mound trembles with what it holds.
    const b = wax.burst;
    const opened = b ? b.hold * Math.min(1, b.age / 0.9) * Math.max(0, Math.min(1, (spent - b.age) / 2)) : 0;
    u.knead.value.set(0, wax.kick + wax.glow, opened, wax.act === 'serpents' ? 1 : 0);
    u.ember.value = wax.ember;
    u.crust.value = wax.crust;
    u.face.value.set(...wax.face);
    u.figure.value = wax.figure;
    // Wax of about one height is one lamp.
    const dyes = u.dye.value;
    for (let j = 0; j < lamps; j++) {
      const at = u.lampAt.value[j].set(0, 0, 0, 1e-4),
        tint = u.lampTint.value[j].setRGB(0, 0, 0);
      for (let i = 0; i < n; i++) {
        const a = u.ends.value[i],
          dye = u.looks.value[i].x;
        if (dye > 1.5) continue;
        const near = Math.max(0, 1 - Math.abs((a.y + 1.5) / 0.8 - j)) * Math.min(0.17, a.w * a.w);
        at.x += near * a.x;
        at.y += near * a.y;
        at.z += near * a.z;
        at.w += near;
        tint.add(
          lump[j]
            .copy(dyes[0])
            .lerp(dyes[2], 0.9 * dye)
            .multiplyScalar(near),
        );
      }
      at.set(at.x / at.w, at.y / at.w, at.z / at.w, at.w);
    }
    const v = w.movement.pose,
      t = w.time;
    const [turn, high, far, x, y] = seat.map((b, i) => before[i] + (b - before[i]) * fraction);
    const angle = turn + (0.037 * Math.sin(0.11 * t) + 0.02 * v[4]) * (still.matches ? 0.25 : 0.14 + 0.86 * w.musicActivity),
      r = far * (1 + 0.02 * v[6]);
    // To the side of what it looks at, in the plane of the picture.
    w.view(
      [r * Math.sin(angle) + x, high + 0.12 * v[5], r * Math.cos(angle)],
      [x, y + 0.03 * clamp(v[8], -1, 1), 0],
      37,
      0.9,
    );
    w.aperture = 7;
  });
  // The wall beside the bottle, its neck and its foot.
  throwing(w, wall, (y) => (y < foot ? 2.1 : glassRadius(y) + 0.1));
  return w;
}
