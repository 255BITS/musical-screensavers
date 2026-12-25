import { sheet } from './stage.js';
import { light } from './starling-light.js';

// What the flock makes of the belfry: six wings, eyes in them, and a ring of
// thorns about the burning head. A wing is an arm with feathers hung along it:
// a goes along the arm from the shoulder to the last quill, r out along a feather.
export const quills = [13, 15, 10];
export const wingGLSL = /* glsl */ `
  uniform vec4 wing_,fly_;
  uniform vec2 stroke_; // the recorded stroke at the root and, later, at the tip
  // Which pair: raised, spread, and folded down over the foot.
  vec2 armOf(int pair,float a){
    vec2 e,w_,h;
    if(pair==0){e=vec2(.17,.17);w_=vec2(.24,.36);h=vec2(.31,.52);}
    else if(pair==1){e=vec2(.27,.17);w_=vec2(.5,.2);h=vec2(.68,.13);}
    else{e=vec2(.13,-.05);w_=vec2(.22,-.16);h=vec2(.27,-.28);}
    float t=min(1.,a/.62),k=max(0.,a-.62)/.38;
    return mix(mix(vec2(.03,.0),e,t),mix(e,w_,t),t)+(h-w_)*k;
  }
  vec2 wingAt(int pair,float a,float r){
    float th,L;
    if(pair==0){th=mix(-.75,1.42,pow(a,.85));L=mix(.3,.48,a)-.1*bell((a-1.)*7.);}
    else if(pair==1){th=mix(-1.5,-.16,pow(a,1.25));L=mix(.34,.62,a)-.12*bell((a-1.)*7.);}
    else{th=mix(-1.95,-1.12,a);L=mix(.26,.46,a)-.08*bell((a-1.)*7.);}
    // Quills bow a little toward the tail.
    th-=.22*r*r;
    return armOf(pair,a)+r*L*vec2(cos(th),sin(th));
  }
  // On the tower, folded as far as the beat has it.
  vec3 spreadOut(vec2 q,float side,int pair){
    float reach=sat(q.x*.9);
    float beat_=mix(stroke_.x,stroke_.y,reach)*(pair==2?.45:1.),fold=.24+.3*beat_;
    vec3 g=vec3(side*(.06+q.x)*cos(fold),q.y+.2*q.x*beat_,-q.x*sin(fold)*.8);
    g=g*8.8+vec3(0.,.4,pair==0?-.7:pair==1?-.4:.75);
    g.xy=turn(fly_.w)*g.xy;
    return wing_.xyz+g;
  }
`;

export function seraph(w) {
  return sheet(
    w,
    6,
    60,
    10,
    /* glsl */ `
    int pair=idx/2;
    float r=max(st.y*min(1.,1.6*smoothstep(.2,1.,forms.y)),.001);
    p=spreadOut(wingAt(pair,st.x,r),mod(id,2.)*2.-1.,pair);
    paint=vec3(st.x,r,float(pair)+8.*mod(id,2.));
    alpha=smoothstep(.25,.85,forms.y);
    if(alpha<=0.)p=vec3(0.,-60.,0.); // nothing to paint by day
  `,
    {
      code: wingGLSL + 'uniform vec4 forms;',
      order: 1,
      material: { transparent: true, depthWrite: false },
      fragmentCode: light + 'uniform vec4 forms;',
      fragment: /* glsl */ `
      float a=paint.x,r=paint.y,left_=step(6.,paint.z),kind=paint.z-8.*left_;
      int pair=int(kind+.5);
      float n=pair==0?${quills[0]}.:pair==1?${quills[1]}.:${quills[2]}.;
      float cell=min(floor(a*n),n-1.),x=2.*(a*n-cell)-1.,s=abs(x);
      float own=fract(cell*.618+kind*.37);
      // Long quills, parted toward their ends.
      float end=1.-.05*own-.2*s*s*s-.03*x;
      float slot=1.-.3*smoothstep(.45,1.,r);
      float dx=max(fwidth(a*n)*2.,1e-4),dr=max(fwidth(r),1e-4);
      float shape=sat((slot-s)/dx+.5)*sat((end-r)/dr+.5);
      if(shape<.01)discard;
      float u=s/slot;
      // Barbs, as long as they can be told apart.
      float comb=r*95.-u*14.,fine=smoothstep(2.6,.7,fwidth(comb));
      float barb=mix(.5,.5+.5*sin(comb),fine);
      // The fire is in the shoulder and goes out along the quills with the music.
      float heat=exp(-r*mix(3.4,2.1,own))*(.55+.75*lightBand(int(cell+.5)+pair*5))*exp(-1.1*a*(1.-r));
      vec3 vane=mix(vec3(.012,.007,.016),vec3(.034,.012,.018),barb*(1.-u));
      vane+=mix(vec3(1.,.035,.02),vec3(1.5,.42,.05),sat(heat*1.5))*heat*(.12+.5*barb*barb)*(1.-.7*u);
      // An oily light on the black.
      vane+=(.5+.5*cos(vec3(0.,2.1,4.2)+5.*r+2.*u+cell*.7+.5*clock))*vec3(.02,.017,.028)*(1.-u*.6);
      float shaft=exp(-pow(s/max(.055*(1.-.7*r),dx*.6),2.));
      vane+=vec3(1.6,.5,.09)*shaft*(.5*exp(-2.2*r)+.02);
      // A second row of short feathers over the roots.
      float m=a*n*1.5+.25,c2=floor(m),y=2.*fract(m)-1.;
      float tip=.36+.05*fract(c2*.618)-.09*y*y;
      float over=smoothstep(tip+dr,tip-dr,r);
      float lip=exp(-pow((r-tip)/(.02+dr),2.));
      vane=mix(vane*(1.-.5*smoothstep(tip+.12,tip,r)*(1.-over)),vane*(.55+.5*r/tip),over);
      vane+=vec3(.9,.14,.02)*lip*.2;
      if(pair==2)vane*=.6;
      // The moon has the edge.
      vane+=vec3(.12,.15,.17)*smoothstep(.72,1.,u)*smoothstep(.3,.9,r)*(.4+.6*barb);
      // Eyes have broken out in some of the quills, no two alike and not the same
      // on both sides: small and large, askew, half shut. All look one way.
      vec4 lot=a<=.1?vec4(1.):vec4(hash21(vec2(cell+3.,kind+left_*5.)),hash21(vec2(cell+31.,kind+left_*7.)),hash21(vec2(cell+57.,kind+left_*3.)),hash21(vec2(cell+83.,kind+left_*9.)));
      if(lot.x<.56&&a>.1){
        float big=mix(.75,1.4,lot.y);
        vec2 e=vec2(x*.62*slot+.1*(lot.z-.5),(r-mix(.42,.8,lot.w))*7.5)/big;
        e.x+=.16*(lot.z-.5)*e.y;
        float when=fract(lot.y*3.7+.045*clock),blink_=1.-smoothstep(.03,.0,abs(when-.5));
        float open_=smoothstep(.72+.2*own,.86+.13*own,forms.y)*blink_*mix(.55,1.,lot.z);
        float px=dx*.45/big;
        // The upper lid hangs lower than the other one.
        float arch=max(0.,1.-e.y*e.y),lid=.5*open_*pow(arch,mix(.8,1.7,lot.w));
        float ball=smoothstep(-px,px,min(lid-e.x,lid*.75+e.x))*step(abs(e.y),1.);
        vec2 at_=vec2(e.x,e.y-.22*sin(.37*clock)-.1);
        float ring=length(at_*vec2(1.,.8));
        float ray_=mix(.5,noise(vec2(atan(at_.y,at_.x)*7.,cell)),smoothstep(1.2,.3,px*12.));
        // From amber through blood to some that are black all through.
        vec3 iris=mix(mix(vec3(1.7,.72,.12),vec3(1.25,.2,.04),smoothstep(.45,.9,lot.y)),vec3(.09,.012,.01),step(.88,lot.w));
        iris=mix(iris,iris*vec3(.5,.18,.12),smoothstep(.12,.42,ring))*(.55+.8*ray_);
        iris=mix(iris,vec3(.2,.05,.035),smoothstep(.4,.5,ring));
        float slit=lot.x<.3?abs(at_.x)+.09*at_.y*at_.y:length(at_*vec2(1.,.62))-.04;
        iris*=1.-.97*smoothstep(.13+px,.1-px,slit)*step(lot.w,.88);
        iris*=.35+.65*smoothstep(0.,.16,lid-e.x);
        vane*=1.-.85*exp(-dot(e*vec2(1.6,.8),e*vec2(1.6,.8)))*(.3+.7*open_);
        vane=mix(vane,iris*(.7+.45*lightBand(int(cell)+3)),ball);
        // The lids are raw, and closed they are a scar.
        vane+=vec3(.6,.07,.02)*exp(-pow((abs(e.x)-lid*.9)/(.05+px),2.))*smoothstep(1.,.6,abs(e.y))*(.25+.4*(1.-open_));
      }
      gl_FragColor=vec4(vane,alpha*shape*mix(.97,.9,r));
    `,
    },
  );
}
