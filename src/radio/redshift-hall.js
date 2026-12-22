// The house where the film of the hare is shown, and those who came to see it.
import * as T from 'three';
import { batch, sheet } from './stage.js';
import { hallGLSL } from './redshift-glsl.js';

const seats = 11,
  rows = 5;

export function theater(w, listener) {
  const crowd = batch(
    w,
    listener,
    seats * rows,
    /* glsl */ `
    float row=float(idx/${seats}),seat=float(idx%${seats})-${(seats - 1) / 2}.+.5*mod(row,2.)-.25;
    float own=hash21(vec2(id,salt)),other=hash21(vec2(id+7.,salt+3.));
    float body=joint.x,along=joint.y,side=body==1.?1.:-1.;
    bool ear_=body==1.||body==2.;
    vec3 home=vec3(anchor.x+seat*1.2,-2.+.47*row,3.9+1.16*row);
    // What a jump does to the ears below it.
    float near=smoothstep(1.4,2.6,runner.z)*exp(-sq((runner.z-home.z-.2)/1.5)-sq((runner.x-home.x)/3.4));
    vec3 n=normal;
    if(ear_){
      float k=along*along;
      // Now and then one of them turns an ear; some let one hang.
      p.z+=side*k*(.35*A.x+.22*sin(.6*clock+9.*own+side)+.5*punch.w*step(.6,other));
      p.x-=k*(.15+.35*other+1.9*near);
      p.y-=k*1.25*near;
      if(own>.8&&side>0.){float b=smoothstep(.42,1.,along);p.y-=2.7*b*b;p.z+=.75*sin(pi*min(1.,b*.8));p.x-=.3*b;}
    }
    if(body<2.5){
      float nod=.05*sin(.8*clock+7.*own)+.05*B.y-.06*beat(idx)-.1*near,tip=.09*sin(.5*clock+11.*other)+.06*C.x;
      p.xy=turn(nod)*p.xy;n.xy=turn(nod)*n.xy;
      p.yz=turn(tip)*p.yz;n.yz=turn(tip)*n.yz;
      p.y+=.22*beat(idx)+.12*mass.x-.8*near;
    }
    fur=p;
    float big=tone_.w>6.5?.3:.3*mix(.84,1.12,other);
    p=home+vec3(p.z,p.y,-p.x)*big;
    p.y-=3.2*(1.-smoothstep(0.,.75,anchor.z));
    norm_=vec3(n.z,n.y,-n.x);
    coat_=tone_;
    self=vec3(own,along,ear_?1.:0.);
  `,
    {
      code: 'uniform vec4 anchor;uniform vec3 runner;attribute vec4 joint,tone_;varying vec3 norm_,fur,self;varying vec4 coat_;',
      fragmentCode: hallGLSL + 'varying vec3 norm_,fur,self;varying vec4 coat_;',
      order: 2,
      material: { side: T.DoubleSide },
      fragment: /* glsl */ `
      vec3 n=normalize(norm_),v=normalize(cameraPosition-at);
      if(dot(n,v)<0.)n=-n;
      int matter=int(coat_.w+.5),k=filmAt(scope.x);
      vec3 l=vec3(anchor.x+clamp(at.x-anchor.x,-3.,3.),.3,0.)-at;
      float d=length(l);l/=d;
      vec3 lamp=screenLight(k)*(5.6/(d+1.2));
      float own=self.x;
      // Brown ones, grey ones, a few white ones.
      vec3 pelt=own<.42?vec3(.44,.27,.15):own<.68?vec3(.36,.35,.35):own<.86?vec3(.66,.52,.36):vec3(.82,.79,.74);
      float day=sat(dot(n,l)*.62+.38);
      vec3 c,glow=vec3(0.);
      float rim=pow(1.-abs(dot(n,v)),2.5)*sat(.55+dot(-v,l));
      if(matter==5){
        vec2 q=coat_.xy;
        float s=q.x<0.?-1.:1.;
        vec2 o=vec2(abs(q.x)-.47,q.y),b=abs(o)-vec2(.27,.42);
        float pane=length(max(b,0.))+min(max(b.x,b.y),0.)-.1,e=fwidth(pane)+.002;
        // A notch for the nose.
        if(q.y<-.25&&abs(q.x)<.16&&coat_.z<.5&&abs(q.x)<.1+.12*(-q.y-.25))discard;
        c=vec3(.88,.85,.78)*(lamp*day*1.05+.02);
        c*=.8+.2*smoothstep(0.,.06,abs(pane-.05));
        if(pane<e&&abs(q.y)<.9&&dot(vec3(norm_),v)>0.&&coat_.z<.5){
          // Red for one eye, blue for the other; and what they see is in both.
          vec3 tint=s<0.?vec3(1.7,.1,.07):vec3(.05,.75,1.6);
          vec2 look=vec2(-o.x*8.4,o.y*3.6-.1);
          vec3 seen=develop(filmWorld(k,look,reel.z+scope.x*3.1,.05),k);
          vec2 h=look-vec2(.05,-.75);
          float hare=max(max(disc(h*vec2(1.3,.9),.58,.05),disc(h-vec2(.12,.86),.33,.05)),max(dash(h,vec2(.02,1.1),vec2(-.12,1.75),.1,.05),dash(h,vec2(.2,1.1),vec2(.3,1.75),.1,.05)));
          seen=mix(seen,vec3(.02),hare*step(runner.z,.4));
          float bright=dot(seen,vec3(.35,.5,.25));
          vec3 lens=tint*(.05+.95*bright)*reel.w+seen*.1;
          lens+=vec3(.5)*smoothstep(.05,.0,abs(o.x+.3*o.y+.17))*.35*reel.w;
          c=mix(c,lens,smoothstep(e,-e,pane));
        }
      }else if(matter==7){
        c=vec3(.2,.014,.024)*(lamp*day*.8+.03)+vec3(.5,.06,.05)*lamp*rim*.35;
        c+=vec3(.7,.42,.12)*lamp*bell((coat_.x-.985)*60.)*.35;
      }else if(matter==6){
        vec3 cloth=mix(mix(dye[0],dye[2],fract(own*7.)),vec3(.12,.16,.3),.55)*.5;
        // A white shirt front, and for some a bow tie.
        float front_=smoothstep(.03,-.03,abs(fur.z)-.5+.14*(fur.y+1.2))*step(.2,fur.x);
        vec2 tie=vec2(abs(fur.z),fur.y+1.32);
        float bow_=step(.35,own)*smoothstep(.02,-.02,max(tie.x-.46,abs(tie.y)-.07-.42*tie.x))*step(.2,fur.x);
        vec3 base=mix(mix(cloth,vec3(.8,.76,.68),front_),mix(dye[1],vec3(.7,.06,.08),step(.7,own))*.7,bow_);
        c=base*(lamp*day*.6+.015)+cloth*lamp*rim*.8;
      }else if(matter==2){
        c=vec3(.45,.16,.15)*(lamp*day+.02)+.3*lamp*pow(sat(dot(n,normalize(l+v))),20.);
      }else{
        vec3 base=mix(pelt,vec3(.86,.8,.7),coat_.x*.85);
        float fine=noise(vec2(atan(fur.z,fur.y)*13.,fur.x*9.+own*40.));
        base*=(.72+.5*fine)*mix(1.,.82+.36*coat_.z,1.-self.z);
        if(self.z>.5)base=mix(base,base*.3,coat_.y*step(own,.68));
        if(matter==1)base=mix(vec3(.82,.42,.37),base,.25)*(.62+.5*smoothstep(0.,.55,self.y))*(.8+.35*noise(vec2(fur.z*9.,fur.y*1.6)));
        c=base*(lamp*day*1.15+.045);
        c+=(base*.8+.12)*lamp*rim*(self.z>.5?2.2:1.7);
        // Light comes through their ears; the veins are darker.
        if(self.z>.5){
          float through=sat(dot(-v,l)*1.2)*sat(.35-dot(n,l)*.9+.3);
          float vein=noise(vec2(fur.z*5.+2.*noise(fur.zy*1.7+own*9.),fur.y*1.1));
          glow=vec3(1.,.4,.27)*(.75+.7*pow(1.-abs(dot(n,v)),1.5))*(.82+.25*smoothstep(.25,.6,vein))*through*(1.-.75*coat_.y);
          glow*=mix(.55,1.,step(.42,own));
        }
        c+=glow*lamp*.62;
      }
      gl_FragColor=vec4(max(c,vec3(0.)),1.);`,
    },
  );
  // Around and behind them, up to the little window that the light comes from.
  const wall = sheet(
    w,
    1,
    72,
    2,
    /* glsl */ `
    float a=(st.x-.5)*3.5;
    p=vec3(anchor.x+16.*sin(a),mix(-7.,17.,st.y),16.*cos(a));
    body=vec2(a*16.,p.y);
  `,
    {
      code: 'uniform vec4 anchor;varying vec2 body;',
      fragmentCode: hallGLSL + 'varying vec2 body;',
      order: 1,
      fragment: /* glsl */ `
      vec2 q=body;
      float each=4.2,x=q.x/each+.5,i=floor(x);
      vec2 o=vec2((x-i-.5)*each,q.y);
      vec3 lamp=screenLight(filmAt(scope.x));
      // Panels of cloth between gilded pillars, a lamp on each pillar.
      float panel=1.75-abs(o.x),fold=.5+.5*cos(o.x*9.);
      vec3 c=mix(vec3(.05,.02,.016),vec3(.13,.012,.022)*(.45+.55*fold),smoothstep(-.02,.02,panel));
      c=mix(c,vec3(.36,.2,.07)*(.4+.6*fold),bell((panel-.05)*13.)*.8);
      c=mix(c,vec3(.36,.2,.07),bell((o.y-3.95)*8.)+.7*bell((o.y+1.)*9.));
      c*=.16+.42*lamp;
      vec2 s=vec2(2.1-abs(o.x),o.y-1.95);
      float fan=length(s*vec2(1.,.8));
      c+=vec3(1.,.5,.16)*(.8+.35*lightBand(int(mod(i+24.,12.))))*(.55*exp(-3.2*fan)+1.1*smoothstep(.26,.2,length(s*vec2(1.,.62)-vec2(0.,.05)))*step(0.,s.y+.12));
      c*=smoothstep(12.,4.,o.y);
      // The projector, and its rays through the dust.
      vec2 b=q-vec2(0.,3.15);
      float r=length(b),angle_=atan(b.y,b.x);
      float ray=noise(vec2(angle_*9.+3.,.4*clock))*noise(vec2(angle_*23.,-.7*clock+7.));
      float beam=(.35*exp(-.55*r)+1.5*exp(-3.4*r))*(.35+1.5*ray)*(.92+.08*noise(vec2(clock*11.,1.)));
      c+=(lamp*.6+.25)*beam*reel.w;
      vec2 w_=abs(b)-vec2(.3,.2);
      c+=vec3(1.6,1.5,1.3)*reel.w*smoothstep(.03,-.03,max(w_.x,w_.y));
      gl_FragColor=vec4(c,1.);`,
    },
  );
  return [crowd, wall];
}

// Other films, far out: those behind him go red, those ahead come blue.
export function coils(w) {
  return sheet(
    w,
    5,
    220,
    1,
    /* glsl */ `
    float side=idx%2==0?-1.:1.,own=fract(id*.618+.13*salt);
    float k=st.x,long_=46.,a=k*(9.+7.*own)+.05*swift*(own-.5)+id*2.;
    float r=(1.7+1.5*own)*(.55+.9*k)*(1.+.12*A.x);
    vec3 middle=vec3(anchor.x*.86+side*(8.+9.*id*.5)+(k-.5)*13.*side,mix(-9.,10.,fract(id*.381+.2+.09*B.y))+7.*(k-.5)*(own-.3),-25.-3.*id);
    vec3 round_=vec3(sin(a)*.42,cos(a),.9*sin(a));
    p=middle+r*round_+vec3(side*.8,0.,.25)*(st.y-.5)*2.;
    body=vec3(k*(9.+7.*own)*r/1.95,(st.y-.5)*2.,own);
    paint=side<0.?vec3(1.25,.26,.1):vec3(.13,.45,1.5);
    alpha=falloff(k);
  `,
    {
      code: 'uniform vec4 anchor;varying vec3 body;',
      fragmentCode: 'varying vec3 body;',
      order: -20,
      material: { side: T.DoubleSide, transparent: true, depthWrite: false },
      fragment: /* glsl */ `
      float x=fract(body.x),y=abs(body.y);
      vec2 h=vec2(fract(body.x*5.)-.5,(y-.86)*2.4);
      float hole=smoothstep(.2,.26,max(abs(h.x)*.8,abs(h.y)*1.5));
      float pane=max(abs(x-.5)-.44,y-.7),e=fwidth(pane)+.01;
      float f=floor(body.x)+body.z*31.;
      vec2 q=vec2(x-.5,body.y);
      float sun=exp(-7.*dot(q-vec2(.18,.2),q-vec2(.18,.2)));
      float hill=smoothstep(.04,-.04,q.y+.3-.25*noise(vec2(q.x*4.+f,2.)));
      vec3 c=paint*(.035+.3*smoothstep(e,-e,pane)*(.4+1.3*sun)*(1.-.6*hill)*(.7+.6*hash21(vec2(f,1.))+.6*lightBand(int(mod(f,12.)))));
      gl_FragColor=vec4(c*.75,alpha*hole);`,
    },
  );
}
