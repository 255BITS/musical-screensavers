import * as T from 'three';
import { sheet } from './stage.js';
import { each, flock, rings } from './calyx-tale.js';

// Lilies that never wake, and the one bird that is always up.
export const others = 4;
const petals = flock * (1 + others);
export const visitor = petals;
export const water = -0.97;

export const plumage = /* glsl */ `
  uniform float loose[${each}];
  uniform vec4 garden_,caller;
  const float water=${water};
  struct Bird{vec3 at;float yaw,k,size,ring,seat,big,kind,fold;};
  // The outer ring can fly: it hangs in the air beaks to the middle, the
  // flower once more but larger. The others are petals and stay.
  Bird birdAt(int i){
    Bird b;
    int one=i>=${petals}?0:i%${flock};
    int plant=i>=${petals}?0:i/${flock};
    int row=one/${each},col=one%${each};
    float ring=float(row)/${rings - 1}.,j=float(col);
    float a=(j+.5*float(row%2)+.06*sin(j*7.+float(row)))*tau/${each}.+.05*swift;
    b.ring=ring;b.seat=fract(a/tau);b.kind=float(plant);
    float t=plant>0||row>0?0.:loose[col];
    b.k=smoothstep(0.,.62,t);
    float up=smoothstep(.2,1.,t);
    // With the birds gone the other petals lie down round the nest.
    float down=plant>0?0.:garden_.z;
    b.fold=mix(mix(.13,1.36,pow(ring,.9)),mix(-.06,.42,ring)+.07*float(col%2),down)+(1.-garden_.x)*(1.15-.8*ring)
      +.07*sin(.6*swift-2.*ring)+.05*beat(one);
    // It stirs before it goes.
    b.fold+=.5*bell((t-.1)*14.)*step(.001,t);
    b.big=(1.+.05*sin(j*5.+ring*7.))*mix(1.2,.6,ring);
    b.size=1.;
    vec3 seat=vec3(0.,-.78+.3*ring*(1.-.6*down),0.);
    if(plant>0){
      float n=float(plant);
      vec2 q=turn(n*2.395+.4)*vec2(5.3+1.6*cos(1.84*n),0.);
      seat=vec3(q.x,-.87,q.y);
      b.size=.4+.08*cos(n);
      b.fold+=.55*sat(sin(n*2.));
    }
    float wheel=a+.3*up*sin(.3*clock)+.04*up*sin(1.7*clock+j*2.);
    float r=2.2+.35*sin(.8*clock)+.06*A.x+3.*garden_.y;
    r-=.3*beat(one);
    float h=.95+.14*sin(1.1*clock+j*2.)+.06*B.y+.5*garden_.y;
    b.size*=mix(1.,1.3,b.k);
    vec3 air=vec3(r*cos(wheel),h,r*sin(wheel));
    b.at=mix(seat,air,up)+vec3(0.,.8*sin(pi*up),0.);
    b.yaw=wheel;
    if(i>=${petals}){
      b.k=1.;b.big=1.;b.size=1.34;b.ring=.3;b.kind=9.;
      b.at=caller.xyz;b.yaw=caller.w;
    }
    return b;
  }
  // s runs from the beak or the root of the petal to the tail or its tip.
  vec3 bodyAt(Bird b,float s,float v){
    float side=sin(v),top=cos(v),k=b.k;
    // The petal is an arc that bends upwards at the tip.
    float bend=mix(mix(.95,-.35,b.ring),.55-.2*b.ring,b.kind<.5?garden_.z*(1.-k):0.)+.5*(1.-garden_.x),l=2.35*b.big;
    float from=b.fold-.12;
    float c=abs(bend)<.02?.02:bend;
    vec2 petal=l*vec2(sin(from+c*s)-sin(from),cos(from)-cos(from+c*s))/c+vec2(.12,0.);
    vec2 wayP=vec2(cos(from+c*s),sin(from+c*s));
    // The bird looks straight ahead and hangs at an angle.
    float steep=-.86+.1*sin(clock+b.seat*30.),neck=clamp((s-.36)/.2,0.,1.);
    float lb=1.62;
    vec2 bird=vec2(min(s,.36),0.);
    float turned=steep*neck;
    bird+=abs(turned)<.001?vec2(0.):.2*vec2(sin(turned),1.-cos(turned))/steep;
    bird+=max(0.,s-.56)*vec2(cos(steep),sin(steep));
    bird*=lb;
    vec2 wayB=vec2(cos(turned),sin(turned));
    vec2 line=mix(petal,bird,k),way=normalize(mix(wayP,wayB,k));
    float width=.5*b.big*mix(1.25,.9,b.ring)*pow(max(0.,sin(pi*pow(min(s,.999),.82))),.72)*(1.-.25*s);
    float r=mix(.013,.128,smoothstep(.215,.3,s));
    r+=.052*bell((s-.53)*8.);
    r*=mix(1.,.34,smoothstep(.6,.8,s));
    float fan=smoothstep(.74,1.,s);
    float rz=r+.19*fan,ry=r*(1.-.86*smoothstep(.7,.8,s));
    rz=mix(width,rz,k);
    ry=mix(.014*sin(pi*s),ry,k);
    float cup=mix(.5*width,0.,k);
    vec2 q=line+vec2(-way.y,way.x)*(ry*top+cup*side*side);
    float a=b.yaw;
    vec3 p=vec3(cos(a),0.,sin(a))*q.x+vec3(0.,q.y,0.)+vec3(-sin(a),0.,cos(a))*rz*side;
    return b.at+p*b.size;
  }
  vec3 mirror(vec3 p,bool on){
    if(!on)return p;
    p.y=2.*water-p.y;
    p.xz+=.035*(water-p.y)*sin(vec2(7.,9.)*p.y+3.*clock+p.zx);
    return p;
  }
`;
// Below the water everything is dark and a little green.
const wet = 'if(paint.z>.5){if(at.y>water)discard;c=c*vec3(.13,.2,.2)+vec3(.001,.012,.014);}';

const dye_ = /* glsl */ `
  uniform vec3 dressA[3],dressB[3],dressC[3];
  uniform vec4 garden_;
  const float water=${water};
  // Root, middle and lip. A new color runs round the flower and along each petal.
  struct Dress{vec3 root,middle_,lip;};
  Dress dressAt(vec4 who,float seat,float s){
    if(who.w>.5)return Dress(dressC[0],dressC[1],dressC[2]);
    float worn=smoothstep(-.12,.12,garden_.w*2.3-.15-s-seat);
    return Dress(mix(dressA[0],dressB[0],worn),mix(dressA[1],dressB[1],worn),mix(dressA[2],dressB[2],worn));
  }
  // Feathers shine in one color from here and in another from there. Only the
  // guest has a coat of its own.
  vec3 sheen(float turned){
    return mix(vec3(.4,.13,.85),vec3(.03,.42,.78),smoothstep(.25,.85,turned))+vec3(1.,.72,.2)*bell((turned-.93)*9.)*.16;
  }
`;

export function birds(w) {
  const code = 'varying vec3 smoothN;flat varying vec4 who;varying vec2 where_;' + plumage;
  const count = petals + 1;
  const guest = `who.w>8.`;
  // A petal has a reflection. A bird in the air is spared one.
  const body = (below) =>
    sheet(
      w,
      below ? petals : count,
      52,
      18,
      /* glsl */ `
    Bird b=birdAt(idx);
    float s=st.x,v=tau*st.y;
    vec3 q=bodyAt(b,s,v);
    vec3 e=bodyAt(b,min(1.,s+.008),v)-bodyAt(b,max(0.,s-.008),v),g=bodyAt(b,s,v+.05)-bodyAt(b,s,v-.05);
    smoothN=normalize(cross(g,e)+vec3(0.,1e-7,0.));
    ${below ? 'smoothN.y=-smoothN.y;' : ''}
    p=mirror(q,${below});
    alpha=${below ? '1.-smoothstep(.1,.7,b.k)' : '1.'};
    if(alpha<=0.)p=vec3(0.,-99.,0.);
    who=vec4(b.k,b.ring,0.,b.kind);
    where_=vec2(s,st.y);
    paint=vec3(b.seat,partAt(0.,.1+.2*b.ring,b.seat),${below ? '1.' : '0.'});
  `,
      {
        code,
        order: below ? 1 : 0,
        material: { side: T.DoubleSide, transparent: below },
        fragmentCode: 'varying vec3 smoothN;flat varying vec4 who;varying vec2 where_;' + dye_,
        fragment: /* glsl */ `
      float s=where_.x,v=where_.y*tau,k=who.x;
      float side=sin(v),top=cos(v);
      vec3 n=normalize(smoothN),eye=normalize(cameraPosition-at);
      n*=dot(n,eye)<0.?-1.:1.;
      vec3 sun=normalize(vec3(-.43,.92,.36));
      float key=dot(n,sun),facing=sat(dot(n,eye));
      float gloss=pow(sat(dot(n,normalize(sun+eye))),36.);
      // A petal: deep at the root, pale in the middle, colored at the lip.
      float ring=who.y;
      Dress d_=dressAt(who,paint.x,s);
      vec3 root=d_.root,middle_=d_.middle_,lip=d_.lip;
      float veins=.5+.5*sin(74.*side+3.*sin(5.*s));
      vec3 petal=mix(root,middle_,smoothstep(.02,.5,s+.12*ring));
      petal=mix(petal,lip,smoothstep(.45,1.,s+.13*abs(side)));
      petal*=.9+.1*veins-.22*bell(side*13.)*(1.-s);
      vec3 lit_=petal*(.3+.72*sat(key*.6+.4)+.12*paint.y);
      // Sun through the leaf.
      lit_+=petal*petal*.42*sat(-dot(eye,sun)*.5+.6)*(1.-abs(key))+lip*.16*gloss;
      lit_*=mix(.42,1.,smoothstep(0.,.4,s));
      vec3 c=lit_;
      if(k>.02){
        // Feathers lie like tiles, each row over the next one.
        float down=smoothstep(.1,-.45,top);
        vec2 g=vec2(s*mix(46.,20.,smoothstep(.4,.62,s)),v/tau*mix(18.,13.,smoothstep(.4,.62,s)));
        float row=floor(g.x);
        g.y+=.5*mod(row,2.);
        vec2 f=vec2(fract(g.x),fract(g.y)-.5);
        float edge=f.x-.42*(1.-4.*f.y*f.y);
        float tile=smoothstep(-.12,.35,edge);
        float seam=edge<0.?.72:mix(1.15,.86,tile);
        float shaft=1.-.18*bell(f.y*16.);
        float turned=facing*.75+.25*sat(key);
        bool guest=${guest};
        // Deep at the head, pale at the tail: the petal, but in feathers.
        vec3 coat=mix(mix(root,middle_,.45+.55*smoothstep(.24,.6,s)),lip,.15+.5*smoothstep(.5,.8,s));
        coat=mix(coat*.8,coat+.12*lip,smoothstep(.3,.95,turned));
        vec3 back=(guest?sheen(turned+.08*sin(row*2.4)):coat)*seam*shaft;
        vec3 belly=(guest?vec3(.8,.76,.68):mix(lip,vec3(1.,.97,.92),.4))*(.8+.2*seam);
        vec3 bird=mix(back,belly,down*smoothstep(.44,.52,s)*smoothstep(.8,.66,s));
        // A collar of fire under the beak.
        float collar=smoothstep(.28,.31,s)*smoothstep(.475,.455,s+.012*cos(6.*v))*smoothstep(.34,.12,top);
        bird=mix(bird,mix(vec3(.05,.01,.03),guest?vec3(1.35,.38,.03):root*1.5+vec3(.12,0.,.02),smoothstep(.1,.7,turned))*mix(.8,1.2,tile),collar);
        // Tail: long dark feathers with white tips.
        float tail=smoothstep(.75,.79,s);
        float quill=fract(side*3.5+.5)-.5;
        vec3 long_=(guest?mix(vec3(.03,.05,.1),sheen(turned),.5):mix(root,middle_,.6))*(1.-.6*smoothstep(.36,.5,abs(quill)));
        long_=mix(long_,vec3(.95,.92,.86),smoothstep(.93,.95,s+.02*abs(side)));
        bird=mix(bird,long_,tail);
        float round_=.985-.05*quill*quill*4.-.05*(1.-abs(side));
        if(k>.7&&s>round_)discard;
        // Beak and eye.
        float beak=smoothstep(.235,.222,s);
        bird=mix(bird,vec3(.02,.016,.02),beak);
        vec2 o=vec2((s-.298)*1.62,(abs(v-pi)-pi*.56)*.118);
        float d=length(o);
        bird=mix(bird,vec3(.9,.86,.78),smoothstep(.044,.038,length(o*vec2(.8,1.))));
        bird=mix(bird,vec3(.004,.003,.006),smoothstep(.034,.03,d));
        vec3 shone=bird*(.24+.95*sat(key*.65+.35))+back*.2*pow(facing,3.)*(1.-down)*(1.-beak);
        shone+=vec3(1.,.95,.85)*gloss*(.18+.5*beak);
        shone+=vec3(1.)*smoothstep(.012,.007,length(o-vec2(-.01,.012)));
        shone+=(guest?vec3(.25,.5,.6):lip)*pow(1.-facing,3.)*.35;
        c=mix(c,shone,smoothstep(.25,.75,k+.3*(s-.5)));
      }
      ${wet}
      gl_FragColor=vec4(c,alpha);
    `,
      },
    );
  body(false);
  body(true);
  // Wings: petals too. One sharp and one of where it just was.
  const flying = each + 1,
    sides = 2 * flying;
  const wing = (echo) =>
    sheet(
      w,
      sides,
      36,
      10,
      /* glsl */ `
      int one=idx/2;
      float hand=idx%2==0?1.:-1.;
      Bird b=birdAt(one==${each}?${visitor}:one);
      float t=st.x,w_=st.y;
      float beat_=${(2.4 * 6.2832).toFixed(3)}*clock+b.seat*40.-${(echo * 0.42).toFixed(2)};
      // They unfold from the two halves of the petal.
      float unfold=smoothstep(.3,1.,b.k),free_=smoothstep(.75,1.,b.k);
      float sweep=.5*sin(beat_)*free_,tilt=.55*cos(beat_)*free_;
      float chord=.44*pow(max(0.,1.-pow(t,2.8)),.6)*(1.-.12*t)*smoothstep(-.16,.24,t);
      float notch=abs(fract(t*8.)-.5)*2.;
      float back_=chord*(1.-.08*notch*step(.12,t));
      float curve=-.2*t*t;
      vec2 flat_=vec2(1.06*t,curve+.05-back_*w_)*mix(.55,1.,unfold);
      vec2 swung=turn(sweep-.05-1.35*(1.-unfold))*flat_;
      // x forward, y up, z to the side.
      vec3 q=vec3(swung.y,.12+(.3+.42*sin(beat_+.6)*free_)*t*unfold+.5*w_*chord*tilt,hand*(swung.x+.07));
      q.y-=.12*t*t;
      vec3 shoulder=vec3(-.72,-.02,0.);
      q=(q+shoulder)*b.size;
      float a=b.yaw;
      p=b.at-vec3(cos(a),0.,sin(a))*q.x+vec3(0.,q.y,0.)+vec3(-sin(a),0.,cos(a))*q.z;
      who=vec4(b.k,0.,0.,b.kind);
      where_=vec2(t,w_);
      paint=vec3(b.seat,0.,0.);
      alpha=unfold;
      if(b.k<.3)p=vec3(0.,-99.,0.);
    `,
      {
        code,
        order: 3 + echo,
        material: echo
          ? { side: T.DoubleSide, transparent: true, depthWrite: false }
          : { side: T.DoubleSide },
        fragmentCode: 'flat varying vec4 who;varying vec2 where_;' + dye_,
        fragment: /* glsl */ `
        vec3 n=normalize(cross(dFdx(at),dFdy(at))+vec3(0.,1e-7,0.)),eye=normalize(cameraPosition-at);
        n*=dot(n,eye)<0.?-1.:1.;
        float t=where_.x,h=where_.y;
        float turned=sat(dot(n,eye));
        // Long feathers fan out from the wrist, small ones lie over them.
        float lane_=fract(t*8.-.6*h*(1.-t))-.5;
        float gap=smoothstep(.5,.36,abs(lane_)),shaft=bell(lane_*20.);
        vec3 root=vec3(.05,.05,.22),middle_=vec3(.16,.2,.62),lip=vec3(.5,.55,.9);
        bool guest=who.w>8.;
        if(!guest){
          Dress d_=dressAt(who,paint.x,t);
          root=d_.root;middle_=d_.middle_;lip=d_.lip;
        }
        // Colored like the petal it was: deep at the root, pale at the edge.
        float out_=max(t*.85,h*.9);
        vec3 c=mix(mix(root,middle_,smoothstep(-.3,.4,out_)),lip,smoothstep(.3,.95,out_));
        c*=(.72+.28*gap)*(1.+.12*shaft);
        vec2 g=vec2(t*18.,h*7.);
        g.x+=.5*mod(floor(g.y),2.);
        vec2 f=vec2(fract(g.x)-.5,fract(g.y));
        float small=smoothstep(.46,.4,h+.35*t);
        c=mix(c,(guest?sheen(turned):mix(root,middle_,.75))*(.75+.45*smoothstep(0.,.3,f.y-.5+2.*f.x*f.x)),small);
        vec3 sun=normalize(vec3(-.43,.92,.36));
        c*=.5+.72*sat(.5+.5*dot(n,sun));
        c+=c*lip*.25*sat(-dot(eye,sun)*.5+.6);
        gl_FragColor=vec4(c,${echo ? '.24*alpha' : '1.'});
      `,
      },
    );
  [0, 1].forEach(wing);
}
