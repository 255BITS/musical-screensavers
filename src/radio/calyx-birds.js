import { sheet } from './stage.js';
import * as T from 'three';
import { cast, cells, chicks, knots } from './calyx-flight.js';
import { flock } from './calyx-tale.js';
import { light } from './calyx-light.js';

// One drawing for a petal and a bird. The rib of the petal is the body, its tip
// the beak, its root the tail; its two halves swing out and are the wings.
export const troupe = /* glsl */ `
  uniform highp sampler2D troupe;
  vec4 cell(int i,int k){return texelFetch(troupe,ivec2(k,i),0);}
  struct Bird{int i;vec3 o,f,u,z;float size,k,open,phase,amp,free_,eye,wide,cup,seat,ring,coat,kind,gape;};
  Bird birdAt(int i){
    vec4 a=cell(i,0),b=cell(i,1),c=cell(i,2),d=cell(i,3),e=cell(i,4);
    Bird q;
    q.i=i;q.o=a.xyz;q.size=a.w;q.k=b.z;q.open=b.w;
    q.phase=c.x;q.amp=c.y;q.free_=c.z;q.eye=c.w;
    q.wide=d.x;q.cup=d.y;q.seat=d.z;q.ring=d.w;
    q.coat=e.x;q.kind=e.y;q.gape=e.z;
    vec3 side=vec3(-sin(b.x),0.,cos(b.x));
    q.f=vec3(cos(b.x),0.,sin(b.x));
    q.u=vec3(0.,cos(b.y),0.)+side*sin(b.y);
    q.z=side*cos(b.y)-vec3(0.,sin(b.y),0.);
    return q;
  }
  vec3 inWorld(Bird b,vec3 p){return b.o+b.f*p.x+b.u*p.y+b.z*p.z;}
  // Forward, up and the angle of the spine.
  vec3 spineAt(int i,float s){
    float q=clamp(s,0.,1.)*${knots - 1}.;
    int j=min(int(q),${knots - 2});
    float t=q-float(j);
    vec4 a=cell(i,${cells}+j),c=cell(i,${cells + 1}+j);
    vec2 d=a.w*(t*(1.-t)*(1.-t)*vec2(cos(a.z),sin(a.z))-t*t*(1.-t)*vec2(cos(c.z),sin(c.z)));
    return vec3(mix(a.xy,c.xy,t*t*(3.-2.*t))+d,mix(a.z,c.z,t));
  }
  float petalWide(float s){return pow(max(0.,sin(pi*pow(clamp(s,0.,1.),1.12))),.78)*(1.-.18*s)*(1.+.12*s);}
  // Along half the leaf t runs from the tip to the root, as along the wing from
  // the shoulder to its end. h runs from the rib to the edge.
  vec3 wingAt(Bird b,float hand,float t,float h){
    float s=1.-t;
    vec3 c=spineAt(b.i,s);
    float w_=b.wide*petalWide(s),x=w_*h;
    float wave=.018*sin(17.*s+3.*float(b.i)+hand)*h*h*(1.-b.k);
    vec3 leaf=vec3(c.xy+vec2(-sin(c.z),cos(c.z))*(b.cup*x*x/max(.05,b.wide)*1.5+wave),hand*x);
    float m=smoothstep(0.,.62,b.open);
    if(m>0.){
      c=spineAt(b.i,.555);
      vec3 d=vec3(cos(c.z),sin(c.z),0.),n=vec3(-d.y,d.x,0.),z=vec3(0.,0.,hand);
      // The hand lags behind the shoulder.
      float ph=b.phase-1.15*t;
      float rise=b.amp*(.26+.74*sin(ph))+.12*(1.-b.amp)*b.open;
      float sweep=mix(.1,1.4,smoothstep(.42,1.,b.open))+.34*b.amp*cos(ph);
      vec3 out_=z*sin(sweep)-d*cos(sweep),lead=d*sin(sweep)+z*cos(sweep);
      vec3 span=out_*cos(rise)+n*sin(rise),up=n*cos(rise)-out_*sin(rise);
      float twist=-.5*b.amp*cos(ph)*(.3+.7*t);
      lead=lead*cos(twist)+up*sin(twist);
      float chord=.46*pow(max(0.,1.-pow(t,2.6)),.62)*(1.-.34*t)*smoothstep(-.3,.2,t);
      float front=.07+.12*sin(2.4*t)-.4*t*t*t;
      vec3 q=vec3(c.xy+n.xy*.06*b.size,hand*.075*b.size)
        +b.size*(span*1.16*t+lead*(front-(1.-h)*chord)-up*.12*sin(pi*h)*chord);
      leaf=mix(leaf,q,m);
    }
    return inWorld(b,leaf);
  }
  float oval_(float s,float at,float half_,float r){return r*sqrt(max(0.,1.-sq((s-at)/half_)));}
  // s from the tail to the end of the beak, v round the body, 0 on the back.
  vec3 bodyAt(Bird b,float s,float v){
    vec3 c=spineAt(b.i,s);
    float trunk=oval_(s,.4,.255,.158),skull=oval_(s,.672,.072,.118);
    float r=pow(pow(trunk,4.)+pow(skull,4.)+1e-9,.25);
    r=max(r,.024*smoothstep(1.05,.74,s)*smoothstep(.6,.7,s));
    float fan=smoothstep(.2,.0,s),ry=mix(max(r,.045*step(s,.4)),.014,smoothstep(.2,.12,s));
    float rz=max(max(r,.045*step(s,.4)),.05+.2*fan)*(s<.3?1.:0.)+r*(s<.3?0.:1.);
    if(b.kind>1.5){r*=1.12;rz=r;ry=r;if(s>.752)rz=ry=.0;}
    ry*=b.size;rz*=b.size;
    float rib=.02*sin(pi*s)+.004;
    ry=mix(rib*.8,ry,b.k);rz=mix(rib,rz,b.k);
    vec2 n=vec2(-sin(c.z),cos(c.z));
    return inWorld(b,vec3(c.xy+n*(ry*cos(v)-(1.-b.k)*rib*.7),rz*sin(v)));
  }
`;

// Root, middle and lip. The new color runs from the root to the tip.
export const dyed = /* glsl */ `
  ${light}
  struct Dress{vec3 root,middle_,lip;};
  Dress dressAt(float kind,float coat,float s){
    if(kind>.5&&kind<1.5)return Dress(vec3(.012,.05,.36),vec3(.02,.5,.92),vec3(.55,.95,1.));
    float worn=smoothstep(-.1,.1,coat*1.3-.12-s);
    return Dress(mix(dressA[0],dressB[0],worn),mix(dressA[1],dressB[1],worn),mix(dressA[2],dressB[2],worn));
  }
  vec3 petalColor(Dress d,float s,float edge){
    vec3 c=mix(d.root,d.middle_,smoothstep(.04,.5,s));
    return mix(c,d.lip,.85*smoothstep(.56,1.12,s+.2*edge*edge));
  }
  // The light in the flower itself. The outer rows stand in the shade of the
  // inner ones until these lie down.
  vec3 within(vec3 p,float ring,float free_){
    vec3 to=flame+vec3(0.,.15,0.)-p;
    float d2=dot(to,to),near_=2.7/(.55+1.25*d2);
    float shade_=mix(mix(.5,1.2,ring),.62,heart.y);
    // A row that has lost its neighbor in front stands in the full light.
    float bare=leak(p.xz)*step(.1,ring)*step(ring,.3)*(1.-heart.y)*smoothstep(.9,-.6,p.y);
    return mix(warm*heart.x*(near_*shade_+2.2*bare),lampAt(p)*2.1+warm*.22*heart.x,free_);
  }
`;

export function birds(w) {
  const varyings = 'varying vec3 smoothN;flat varying vec4 who;flat varying vec3 more;varying vec2 where_;';
  const code = varyings + troupe;
  sheet(
    w,
    cast,
    64,
    16,
    /* glsl */ `
    Bird b=birdAt(idx);
    float s=st.x,v=tau*st.y;
    p=bodyAt(b,s,v);
    vec3 e=bodyAt(b,min(1.,s+.008),v)-bodyAt(b,max(0.,s-.008),v),g=bodyAt(b,s,v+.05)-bodyAt(b,s,v-.05);
    smoothN=normalize(cross(g,e)+vec3(0.,1e-7,0.));
    who=vec4(b.k,b.ring,b.free_,b.kind);
    more=vec3(b.coat,b.seat,b.open);
    where_=vec2(s,st.y);
    if(b.kind>1.5&&b.eye<=0.&&cell(idx,4).w<.5)p=vec3(0.,-99.,0.);
  `,
    {
      code,
      material: { side: T.DoubleSide },
      fragmentCode: varyings + dyed,
      fragment: /* glsl */ `
      if(sunk(at))discard;
      float s=where_.x,v=where_.y*tau,k=who.x,side=sin(v),top=cos(v);
      bool guest=who.w>.5&&who.w<1.5,young=who.w>1.5;
      vec3 n=facing(normalize(smoothN),at),eye=normalize(cameraPosition-at);
      float turned=sat(dot(n,eye));
      Dress d=dressAt(who.w,more.x,s);
      vec3 petal=petalColor(d,s,0.);
      // Feathers lie like tiles, each row over the next one.
      float fine=smoothstep(.4,.6,s);
      vec2 g=vec2(-s*mix(44.,60.,fine),v/tau*mix(18.,16.,fine));
      float row=floor(g.x);
      g.y+=.5*mod(row,2.);
      vec2 f=vec2(fract(g.x),fract(g.y)-.5);
      float edge=f.x-.45*(1.-4.*f.y*f.y);
      float seam=edge<0.?.62:mix(1.22,.88,smoothstep(0.,.4,edge));
      float down=smoothstep(.05,-.55,top);
      vec3 coat=mix(mix(d.root,d.middle_,.88)*1.15,d.lip,.25*smoothstep(.3,.95,turned));
      coat=mix(coat,d.middle_,smoothstep(.6,.7,s)*.6);
      vec3 breast=mix(d.lip,vec3(.95,.9,.84),guest?.75:.45);
      vec3 bird=mix(coat,breast,down*smoothstep(.12,.3,s)*smoothstep(.6,.54,s))*mix(seam,1.,.45*down);
      // The throat is a scale of mirrors: dark from here and a blaze from there.
      float throat=smoothstep(.555,.6,s+.02*cos(5.*v))*smoothstep(.735,.72,s)*smoothstep(.1,-.25,top);
      float blaze=smoothstep(.35,.9,turned+.12*sin(row*2.1+3.*g.y));
      vec3 fire=guest?vec3(1.5,.42,.05):d.root*1.7+vec3(.14,.02,.05);
      bird=mix(bird,mix(fire*.16,fire,blaze)*seam,young?0.:throat);
      // Pale behind the eye.
      float a_=abs(v-pi);
      bird=mix(bird,breast,smoothstep(.026,.012,length(vec2(s-.652,(a_-pi*.52)*.055)))*.85);
      float tail=smoothstep(.2,.16,s);
      float quill=fract(side*3.5+.5)-.5;
      vec3 long_=mix(d.root*.55,d.middle_,.35)*(1.-.55*smoothstep(.36,.5,abs(quill)));
      long_=mix(long_,mix(d.lip,vec3(1.),.4),smoothstep(.05,.03,s-.02*abs(side)));
      bird=mix(bird,long_,tail);
      if(k>.7&&!young&&s<.012+.05*quill*quill*4.+.045*(1.-abs(side)))discard;
      if(young){
        // Soft down, darker along the back and over the crown.
        float hair=noise(vec2(v*13.+s*6.,s*26.+2.*sin(v*3.)));
        bird=mix(mix(d.root,d.middle_,.45+.5*hair),mix(d.middle_,d.lip,.1+.5*hair),smoothstep(.75,-.5,top+.3*(hair-.5)));
      }
      float beak=young?0.:smoothstep(.742,.752,s);
      bird=mix(bird,vec3(.025,.018,.02),beak);
      vec3 lamp=within(at,who.y,who.z);
      if(young)lamp=mix(warm,vec3(1.),.45)*1.5*heart.x;
      vec3 shown=mix(petal,bird,smoothstep(.2,.75,k));
      vec3 c=lit(shown,n,at,lamp,.6*(1.-k)+(young?.75:.1));
      float gloss=pow(sat(dot(n,normalize(moonAt+eye))),34.)+.6*pow(sat(dot(n,normalize(normalize(flame-at)+eye))),28.);
      c+=mix(d.lip,vec3(.8,.9,1.),.6)*gloss*(.1+.3*beak)*k;
      c+=d.lip*(vec3(.12,.16,.3)+.12*lamp)*pow(1.-turned,3.)*k*(1.-beak);
      gl_FragColor=vec4(c,1.);
    `,
    },
  );
  // Two halves of a petal, or two wings.
  sheet(
    w,
    2 * cast,
    30,
    9,
    /* glsl */ `
    float hand=idx%2==0?1.:-1.;
    Bird b=birdAt(idx/2);
    float t=st.x,h=st.y;
    p=wingAt(b,hand,t,h);
    float t0=max(t-.012,.002),t1=min(t+.012,.992),h0=max(h-.04,0.),h1=min(h+.04,1.);
    vec3 e=wingAt(b,hand,t1,max(h,.08))-wingAt(b,hand,t0,max(h,.08));
    float q=clamp(t,.02,.98);
    vec3 g=wingAt(b,hand,q,h1)-wingAt(b,hand,q,h0);
    smoothN=normalize(cross(g,e)*hand+vec3(0.,1e-7,0.));
    who=vec4(b.k,b.ring,b.free_,b.kind);
    more=vec3(b.coat,b.seat,b.open);
    where_=vec2(t,h);
    if(b.kind>1.5)p=vec3(0.,-99.,0.);
  `,
    {
      code,
      material: { side: T.DoubleSide },
      fragmentCode: varyings + dyed,
      fragment: /* glsl */ `
      if(sunk(at))discard;
      float t=where_.x,h=where_.y,s=1.-t,open=smoothstep(.25,.8,more.z);
      vec3 n=facing(normalize(smoothN),at),eye=normalize(cameraPosition-at);
      Dress d=dressAt(who.w,more.x,s);
      bool guest=who.w>.5;
      // Veins fan out from the root and meet again at the tip.
      float vein=.5+.5*cos(38.*h+1.5*sin(4.*s));
      float net=.5+.5*sin(61.*s+9.*h);
      vec3 petal=petalColor(d,s,h)*(.88+.12*vein-.1*vein*net*(1.-s));
      petal*=1.-.2*smoothstep(.1,.0,h);
      // Long feathers from the hand, two rows of short ones over them.
      float lane=t*10.-1.5*(1.-h)*(1.-.5*t),one=floor(lane),x=fract(lane)-.5;
      float gap=smoothstep(.5,.4,abs(x)),shaft=exp(-sq(x*16.));
      if(open>.5&&h<.13*(4.*x*x)*(1.-t*.6))discard;
      vec3 plume=mix(petalColor(d,s*.9+.05,1.-h),d.root,.35*smoothstep(.55,1.,t));
      if(guest)plume=mix(vec3(.05,.12,.5),vec3(.5,.45,.95),smoothstep(.8,.0,h));
      plume*=(.66+.34*gap)*(1.+.2*shaft)*(.92+.08*sin(one*2.7));
      vec2 r=vec2(t*34.,(1.-h)*13.);
      r.x+=.5*mod(floor(r.y),2.);
      vec2 f=vec2(fract(r.x)-.5,fract(r.y));
      float small=smoothstep(.44,.5,h+.12*sin(r.x*6.28)*.2-.25*t+.1);
      vec3 tile=(guest?vec3(.03,.3,.62):mix(d.root,d.middle_,.8))*(.82+.26*smoothstep(1.,.55,f.y+2.*f.x*f.x));
      plume=mix(plume,tile,small*.85);
      vec3 base=mix(petal,plume,open);
      vec3 lamp=within(at,who.y,who.z);
      vec3 c=lit(base,n,at,lamp,mix(.75,.95,open)*(.8+.2*vein));
      c*=mix(mix(.4,1.,smoothstep(0.,.3,s)),1.,who.z);
      float rim=pow(1.-sat(dot(n,eye)),3.);
      c+=d.lip*rim*(vec3(.05,.07,.14)+.07*lamp);
      c+=d.lip*.1*pow(sat(dot(n,normalize(moonAt+eye))),22.);
      gl_FragColor=vec4(c,1.);
    `,
    },
  );
  eyes(w);
  beaks(w);
  fluff(w);
}

// An eye opens in the petal before anything else moves.
function eyes(w) {
  sheet(
    w,
    2 * cast,
    16,
    10,
    /* glsl */ `
    float hand=idx%2==0?1.:-1.;
    Bird b=birdAt(idx/2);
    float a=tau*st.x,q=pi*(st.y-.5);
    vec3 e=vec3(cos(a)*cos(q),sin(q),sin(a)*cos(q));
    float r=(b.kind>1.5?.04:.036)*b.size;
    float shut=b.i<${flock + 1}?smoothstep(.985,1.,sin(.9*clock+float(b.i)*2.3)):0.;
    vec3 c=spineAt(b.i,mix(.72,.688,b.k));
    vec2 n=vec2(-sin(c.z),cos(c.z)),d=vec2(cos(c.z),sin(c.z));
    float out_=mix(.13*b.wide/.6,(b.kind>1.5?.112:.1)*b.size,b.k);
    vec2 lift=c.xy+n*mix(.02,.03*b.size,b.k);
    float up=e.y*r*b.eye*(1.-.9*shut);
    p=inWorld(b,vec3(lift+d*e.x*r+n*up,hand*(out_+e.z*r*.7)));
    if(b.eye<.02)p=vec3(0.,-99.,0.);
    paint=normalize(b.f*(d.x*e.x+n.x*e.y)+b.u*(d.y*e.x+n.y*e.y)+b.z*hand*e.z);
  `,
    {
      code: troupe,
      fragmentCode: light,
      fragment: /* glsl */ `
      if(sunk(at))discard;
      vec3 n=normalize(paint),eye=normalize(cameraPosition-at);
      vec3 right=normalize(cross(vec3(0.,1.,0.),eye)),up=cross(eye,right);
      vec2 o=vec2(dot(n,right),dot(n,up));
      vec3 c=vec3(.006,.005,.008)+vec3(.2,.11,.05)*smoothstep(.55,1.,1.-sat(dot(n,eye)));
      c+=vec3(1.1)*smoothstep(.3,.2,length(o-vec2(-.3,.42)));
      c+=warm*.5*smoothstep(.2,.1,length(o-vec2(.34,-.34)));
      gl_FragColor=vec4(c,1.);
    `,
    },
  );
}

// The young ones have a short soft beak that they can open wide.
function beaks(w) {
  sheet(
    w,
    2 * chicks.length,
    14,
    20,
    /* glsl */ `
    Bird b=birdAt(${chicks[0]}+idx/2);
    float jaw=idx%2==0?1.:-1.,s=st.x,v=tau*st.y,up=sin(v)*jaw;
    vec3 c=spineAt(b.i,.735);
    vec2 d=vec2(cos(c.z),sin(c.z)),n=vec2(-d.y,d.x);
    float w_=.046*pow(max(0.,1.-pow(s,1.7)),.8);
    vec3 q=vec3(.36*s,up>0.?jaw*.03*up*(1.-s):jaw*.006*up*(1.-s),w_*cos(v));
    q.xy=turn(-jaw*(.03+.36*b.gape))*q.xy;
    p=inWorld(b,vec3(c.xy+(d*q.x+n*q.y)*b.size,q.z*b.size));
    paint=vec3(s,sin(v)*jaw,abs(cos(v)));
    if(cell(b.i,4).w<.5)p=vec3(0.,-99.,0.);
  `,
    {
      code: troupe,
      material: { side: T.DoubleSide },
      fragmentCode: light,
      fragment: /* glsl */ `
      if(sunk(at))discard;
      vec3 horn=mix(vec3(.9,.55,.2),vec3(.1,.07,.07),smoothstep(.05,.6,paint.x));
      vec3 mouth=mix(vec3(.75,.1,.05),vec3(1.,.42,.12),smoothstep(0.,.7,paint.x));
      mouth=mix(mouth,vec3(1.,.8,.35),smoothstep(.8,.95,paint.z));
      vec3 c=mix(mouth,horn,step(0.,paint.y));
      gl_FragColor=vec4(lit(c,facing(facet(at),at),at,warm*1.25*heart.x,.5),1.);
    `,
    },
  );
}

// They are still in their down.
function fluff(w) {
  sheet(
    w,
    1500,
    1,
    3,
    /* glsl */ `
    Bird b=birdAt(${chicks[0]}+idx%2);
    float k=floor(id*.5),s=mix(.3,.73,fract(k*.7548777)),v=(fract(k*.5698403)-.5)*5.6;
    vec3 foot=bodyAt(b,s,v),mid_=inWorld(b,vec3(spineAt(b.i,s).xy,0.));
    vec3 n=normalize(foot-mid_+vec3(0.,1e-5,0.));
    vec3 away=normalize(n+.7*(vec3(fract(k*.137),fract(k*.391),fract(k*.713))-.5));
    float t=st.y,l=(.02+.034*fract(k*.618)*(1.+smoothstep(.62,.7,s)))*b.size*smoothstep(3.2,1.2,abs(v)*.9);
    p=foot+away*l*t+vec3(.3*sin(2.*clock+k),-.5,.3*cos(1.7*clock+k))*l*t*t*.5;
    p+=normalize(cross(away,cameraPosition-p))*(st.x-.5)*.009*(1.-t*t);
    paint=n;
    st=vec2(t,fract(k*.31));
    if(cell(b.i,4).w<.5)p=vec3(0.,-99.,0.);
  `,
    {
      code: troupe,
      material: { side: T.DoubleSide },
      fragmentCode: light,
      fragment: /* glsl */ `
      if(sunk(at))discard;
      vec3 c=mix(mix(dressA[1],dressB[1],heart.w),mix(dressA[2],dressB[2],heart.w),.08+.5*st.x*st.y);
      gl_FragColor=vec4(lit(c,normalize(paint),at,mix(warm,vec3(1.),.45)*1.5*heart.x,.75),1.);
    `,
    },
  );
}
