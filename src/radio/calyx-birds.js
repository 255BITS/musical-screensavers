import * as T from 'three';
import { sheet } from './stage.js';
import { each, flock } from './calyx-tale.js';

// Lilies that never wake, and the one bird that is always up.
export const others = 4;
const petals = flock * (1 + others);
export const visitor = petals;
export const water = -0.97;

export const plumage = /* glsl */ `
  uniform vec4 loose,garden_,caller;
  const float water=${water};
  struct Bird{vec3 at;float yaw,k,size,ring,seat,big,kind,fold;};
  // Every ring is of one kind.
  float dressOf(float ring){return ring<.5?.1:ring<1.5?.8:ring<2.5?.45:.2;}
  // A place in the air for everybody: four rings that turn against each
  // other, all beaks to the middle, the flower once more but larger.
  Bird birdAt(int i){
    Bird b;
    int one=i>=${petals}?0:i%${flock};
    int plant=i>=${petals}?0:i/${flock};
    float ring=float(one/${each}),j=float(one%${each});
    float a=(j+.5*mod(ring,2.)+.06*sin(j*7.+ring))*tau/${each}.+.05*swift;
    b.ring=ring;b.seat=fract(a/tau);b.kind=float(plant);
    float own=ring<.5?loose.x:ring<1.5?loose.y:ring<2.5?loose.z:loose.w;
    // Not all at once.
    float late=.32*fract(float(one)*.618);
    float t=plant>0?0.:sat((own-late)/(1.-.32));
    b.k=smoothstep(0.,.55,t);
    float up=smoothstep(.18,1.,t);
    float layer=1.-ring/3.;
    b.fold=mix(.16,1.36,pow(1.-layer,.95))+(1.-garden_.x)*(1.15-.25*ring)+.07*sin(.6*swift-.7*ring)+.05*beat(one);
    b.big=(1.+.05*sin(j*5.+ring*2.))*mix(1.12,.62,ring/3.);
    b.size=1.;
    vec3 seat=vec3(0.,-.78+.1*ring,0.);
    if(plant>0){
      float n=float(plant);
      vec2 q=turn(n*2.395+.4)*vec2(5.3+1.6*cos(1.84*n),0.);
      seat=vec3(q.x,-.87,q.y);
      b.size=.4+.08*cos(n);
      b.fold+=.55*sat(sin(n*2.));
    }
    float way=mod(ring,2.)<.5?1.:-1.;
    float wheel=a+way*(.16*clock)*up+.35*up*sin(.21*clock+ring);
    vec4 lane=ring<.5?A:ring<1.5?B:ring<2.5?C:D;
    float r=1.9+.88*(3.-ring)+.2*sin(.9*clock+ring)+.08*lane.x+2.6*garden_.y*(1.+.12*ring);
    r-=.35*beat(one+8);
    float h=.75+.3*ring+.12*sin(.8*clock+ring*2.)+.08*lane.y;
    b.size*=mix(1.,1.12-.13*ring,b.k);
    vec3 air=vec3(r*cos(wheel),h,r*sin(wheel));
    b.at=mix(seat,air,up)+vec3(0.,1.1*sin(pi*up),0.);
    b.yaw=wheel;
    if(i>=${petals}){
      b.k=1.;b.big=1.;b.size=1.34;b.ring=1.;b.kind=9.;
      b.at=caller.xyz;b.yaw=caller.w;
    }
    return b;
  }
  // s runs from the beak or the root of the petal to the tail or its tip.
  vec3 bodyAt(Bird b,float s,float v){
    float side=sin(v),top=cos(v),k=b.k;
    // The petal is an arc that bends upwards at the tip.
    float bend=mix(.95,-.35,b.ring/3.)+.5*(1.-garden_.x),l=2.35*b.big;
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
    float width=.5*b.big*mix(1.15,.85,b.ring/3.)*pow(max(0.,sin(pi*pow(min(s,.999),.82))),.72)*(1.-.25*s);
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

const iris = /* glsl */ `
  // Feathers shine in one color from here and in another from there.
  vec3 sheen(float kind,float turned){
    vec3 x=kind<.33?vec3(.02,.62,.3):kind<.66?vec3(.03,.42,.72):vec3(.25,.6,.08);
    vec3 y=kind<.33?vec3(.05,.35,.85):kind<.66?vec3(.42,.12,.85):vec3(.02,.65,.5);
    return mix(y,x,smoothstep(.25,.85,turned))+vec3(1.,.72,.2)*bell((turned-.93)*9.)*.16;
  }
  vec3 throat(float kind,float turned){
    vec3 x=kind<.33?vec3(1.,.03,.16):kind<.66?vec3(1.,.28,.02):vec3(.85,.04,.75);
    return mix(vec3(.05,.01,.03),x*1.35,smoothstep(.12,.75,turned));
  }
`;

export function birds(w) {
  const code = 'varying vec3 smoothN;flat varying vec4 who;varying vec2 where_;' + plumage;
  const count = petals + 1;
  sheet(
    w,
    2 * count,
    52,
    18,
    /* glsl */ `
    int i=idx%${count};
    bool below=idx>=${count};
    Bird b=birdAt(i);
    float s=st.x,v=tau*st.y;
    vec3 q=bodyAt(b,s,v);
    vec3 e=bodyAt(b,min(1.,s+.008),v)-bodyAt(b,max(0.,s-.008),v),g=bodyAt(b,s,v+.05)-bodyAt(b,s,v-.05);
    smoothN=normalize(cross(g,e)+vec3(0.,1e-7,0.));
    if(below)smoothN.y=-smoothN.y;
    p=mirror(q,below);
    who=vec4(b.k,b.ring,i==${visitor}?.5:dressOf(b.ring),b.kind);
    where_=vec2(s,st.y);
    paint=vec3(b.seat,partAt(0.,.1+.2*b.ring,b.seat),below?1.:0.);
  `,
    {
      code,
      material: { side: T.DoubleSide },
      fragmentCode:
        'varying vec3 smoothN;flat varying vec4 who;varying vec2 where_;uniform vec3 dressA[3],dressB[3],dressC[3];uniform vec4 garden_;const float water=' +
        water +
        ';' +
        iris,
      fragment: /* glsl */ `
      float s=where_.x,v=where_.y*tau,k=who.x;
      float side=sin(v),top=cos(v);
      vec3 n=normalize(smoothN),eye=normalize(cameraPosition-at);
      n*=dot(n,eye)<0.?-1.:1.;
      vec3 sun=normalize(vec3(-.43,.92,.36));
      float key=dot(n,sun),facing=sat(dot(n,eye));
      float gloss=pow(sat(dot(n,normalize(sun+eye))),36.);
      // A petal: deep at the root, pale in the middle, colored at the lip.
      float ring=who.y/3.;
      float worn=smoothstep(-.15,.15,garden_.w*1.4-.2-s);
      vec3 root=who.w>.5?dressC[0]:mix(dressA[0],dressB[0],worn);
      vec3 middle_=who.w>.5?dressC[1]:mix(dressA[1],dressB[1],worn);
      vec3 lip=who.w>.5?dressC[2]:mix(dressA[2],dressB[2],worn);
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
        vec3 back=sheen(who.z,turned+.08*sin(row*2.4))*seam*shaft;
        vec3 belly=vec3(.8,.76,.68)*(.8+.2*seam);
        vec3 bird=mix(back,belly,down*smoothstep(.44,.52,s)*smoothstep(.8,.66,s));
        // A collar of fire under the beak.
        float collar=smoothstep(.28,.31,s)*smoothstep(.475,.455,s+.012*cos(6.*v))*smoothstep(.34,.12,top);
        bird=mix(bird,throat(who.z,turned)*mix(.8,1.2,tile),collar);
        // Tail: long dark feathers with white tips.
        float tail=smoothstep(.75,.79,s);
        float quill=fract(side*3.5+.5)-.5;
        vec3 long_=mix(vec3(.03,.05,.1),sheen(fract(who.z+.4),turned),.5)*(1.-.6*smoothstep(.36,.5,abs(quill)));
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
        shone+=vec3(.25,.5,.6)*pow(1.-facing,3.)*.4;
        c=mix(c,shone,smoothstep(.25,.75,k+.3*(s-.5)));
      }
      ${wet}
      gl_FragColor=vec4(c,1.);
    `,
    },
  );
  // Wings: one sharp and two of where it just was.
  const flying = flock + 1,
    sides = 2 * flying;
  const wing = (echo) =>
    sheet(
      w,
      2 * sides,
      36,
      8,
      /* glsl */ `
      bool below=idx>=${sides};
      int i=idx%${sides},one=i/2;
      float hand=i%2==0?1.:-1.;
      Bird b=birdAt(one==${flock}?${visitor}:one);
      float t=st.x,w_=st.y;
      float beat_=${(4.6 * 6.2832).toFixed(3)}*clock+b.seat*40.-${(echo * 0.5).toFixed(2)};
      float sweep=.86*sin(beat_),tilt=.55*cos(beat_);
      float unfold=smoothstep(.45,1.,b.k);
      // Long flight feathers, a sickle that ends in a point.
      float chord=.33*pow(max(0.,1.-pow(t,2.6)),.62)*(1.-.28*t)*smoothstep(-.12,.16,t);
      float notch=abs(fract(t*9.)-.5)*2.;
      float back_=chord*(1.-.1*notch*step(.12,t));
      float out_=1.02*t,curve=-.2*t*t;
      vec2 flat_=vec2(out_,curve+.03-back_*w_);
      flat_*=unfold;
      float angle=.12+sweep;
      vec2 swung=turn(angle)*flat_;
      // x forward, y up, z to the side.
      vec3 q=vec3(swung.y,.12+.34*t*unfold+.16*w_*chord*3.*tilt,hand*(swung.x+.07));
      q.y-=.1*t*t;
      vec3 shoulder=vec3(-.72,-.02,0.);
      q=(q+shoulder)*b.size;
      float a=b.yaw;
      p=b.at-vec3(cos(a),0.,sin(a))*q.x+vec3(0.,q.y,0.)+vec3(-sin(a),0.,cos(a))*q.z;
      p=mirror(p,below);
      who=vec4(b.k,0.,one==${flock}?.5:dressOf(b.ring),0.);
      where_=vec2(t,w_);
      paint=vec3(b.seat,0.,below?1.:0.);
      alpha=unfold;
      if(b.k<.3)p=vec3(0.,-99.,0.);
    `,
      {
        code,
        order: 3 + echo,
        material: echo
          ? { side: T.DoubleSide, transparent: true, depthWrite: false }
          : { side: T.DoubleSide },
        fragmentCode: 'flat varying vec4 who;varying vec2 where_;const float water=' + water + ';' + iris,
        fragment: /* glsl */ `
        vec3 n=normalize(cross(dFdx(at),dFdy(at))+vec3(0.,1e-7,0.)),eye=normalize(cameraPosition-at);
        n*=dot(n,eye)<0.?-1.:1.;
        float t=where_.x,h=where_.y;
        float turned=sat(dot(n,eye));
        // Primaries fan out from the wrist, small coverts lie over them.
        float lane_=fract(t*9.-.6*h*(1.-t))-.5;
        float gap=smoothstep(.5,.4,abs(lane_)),shaft=bell(lane_*22.);
        vec3 c=mix(vec3(.05,.04,.075),vec3(.24,.17,.2),h*.6+.2)*(.55+.45*gap)+vec3(.2,.17,.15)*shaft;
        c+=sheen(fract(who.z+.3),turned)*.3*(1.-h);
        vec2 g=vec2(t*24.,h*9.);
        g.x+=.5*mod(floor(g.y),2.);
        vec2 f=vec2(fract(g.x)-.5,fract(g.y));
        float small=smoothstep(.52,.44,h+.3*t);
        c=mix(c,sheen(who.z,turned)*(.6+.6*smoothstep(0.,.3,f.y-.5+2.*f.x*f.x)),small);
        c*=.5+.75*sat(.5+.5*dot(n,normalize(vec3(-.43,.92,.36))));
        ${wet}
        gl_FragColor=vec4(c,${echo ? (0.42 / echo).toFixed(2) + '*alpha' : '1.'});
      `,
      },
    );
  [0, 1, 2].forEach(wing);
}
