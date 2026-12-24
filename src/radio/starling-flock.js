import * as T from 'three';
import { noCull, shader, uniform } from '../world.js';
import { sheet, stageGLSL } from './stage.js';
import { DEEP, LENGTH } from './starling-tale.js';
import { writersGLSL } from './starling-words.js';

// A wing from its root: a goes over the fan of veins, r out along them. Fore
// wings and hind wings, the hind ones with a tail.
export const wingGLSL = /* glsl */ `
  uniform vec4 wing_,fly_;
  uniform vec2 stroke_; // the recorded stroke at the root and, later, at the tip
  vec2 wingAt(bool hind,float a,float r){
    float th,R;
    if(hind){
      th=mix(-1.4,.2,a);
      R=.6+.13*sin(pi*pow(a,.8))+.26*bell((a-.2)/.055);
      R-=.025*(1.-abs(sin(6.*pi*a)))*step(.3,a);
      th+=.1*sin(pi*r)*(a-.6);
    }else{
      th=mix(.06,1.06,a)+.2*sin(pi*r)*(a-.35);
      R=.72+.36*pow(a,1.6)-.2*pow(a,14.);
      R-=.02*(1.-abs(sin(7.*pi*a)));
    }
    return r*R*vec2(cos(th),sin(th));
  }
  // On the tower, folded as far as the beat has it.
  vec3 spreadOut(vec2 q,float side){
    float beat_=mix(stroke_.x,stroke_.y,sat(q.x)),fold=.3+.5*beat_;
    vec3 g=vec3(side*(.075+q.x)*cos(fold),q.y+.1*q.x*beat_,-q.x*sin(fold)*.8);
    g=g*8.8+vec3(0.,.1,-.5);
    g.xy=turn(fly_.w)*g.xy;
    return wing_.xyz+g;
  }
`;
// The way of the light between the place of the sun and the lamp.
export const emberGLSL = /* glsl */ `
  uniform vec4 ember_,lamp_; // how far, how much and which way, where from, lamp lit
  vec3 emberAt(float k){
    return mix(vec3(ember_.z,-1.4,-38.),lamp_.xyz,k)+vec3(0.,5.2*4.*k*(1.-k),0.);
  }
`;

const wide = 128;
export const birds = 14080;

// Where every bird is. One small pass works it out for the lake and the sky.
const flight = /* glsl */ `
  ${stageGLSL}
  ${wingGLSL}
  ${emberGLSL}
  ${writersGLSL}
  uniform vec4 cove;      // light, flock, side of the sun, height of the sun
  uniform vec4 forms;     // whale, wings, cat, eye
  uniform vec4 whale_;    // nose, height, mouth, start of the dive
  uniform vec4 cat_,eye_,sunAt;
  uniform vec4 startle_;
  uniform vec3 pawAt;
  uniform vec2 migration; // speed, how low they fly
  vec4 A,B,C,D,E;
  float id;
  float rnd(float k){return hash21(vec2(id,k*97.));}

  vec3 wheel(){
    float group=fract(id*.618033);
    float turn1=swift*.32*migration.x;
    float q=(group-.5)*6.7+.59*A.y;
    float swirl=turn1+.58*q+.78*movement.y+.27*wash.y;
    float arc=.53*turn1+.61*q;
    float width=.51+.42*cos(arc*2.6+turn1)+.24*beat(int(id))+(.142*punch.x+.168*mass.x)*bell(2.4*sin(q+turn1));
    vec2 eddy=turn(swirl*1.91)*vec2(A.x+.74*E.y,B.z+.67*C.z);
    float x=1.77*q+.94*sin(1.6*swirl)+.67*B.x+width*eddy.x;
    float y=.69+1.07*sin(swirl)+.62*cos(1.73*arc)+.39*cos(3.5*arc+movement.x);
    y+=width*eddy.y+.31*D.y+.18*B.z+.44*movement.w;
    float z=1.93*cos(swirl)+1.48*C.x+1.1*E.z+A.z;
    if(cove.y==1.){
      // Two streams that part and meet.
      float wing=mod(id,2.)*2.-1.;
      float track=wing*.81*q+turn1+.31*tideOut.x;
      x=1.79*q+1.1*sin(track)+.71*width*eddy.x+.29*B.x;
      y=.53+wing*(.64+.54*sin(turn1*.51))+.97*sin(track)+.27*D.y+.47*movement.w+.71*width*eddy.y;
      z+=1.12*wing*cos(track);
    }else if(cove.y==2.){
      float angle=group*tau+.93*turn1+.19*A.y;
      float round_=1.+.17*sin(3.*angle-.74*turn1)+.12*tideOut.y;
      x=(3.74+.32*movement.z)*cos(angle)*round_+.72*width*eddy.x+.72*B.x;
      y=.66+1.94*sin(angle)*round_+.53*cos(2.*angle+turn1)+.27*movement.w+.39*D.y+.81*width*eddy.y;
      z+=2.12*cos(angle+.47*turn1);
    }
    vec3 gust=chordAt(cove.y==2.?.5+.5*cos(tau*group):group,group);
    float front=group*tau-turn1;
    x+=.24*gust.x*eddy.x+.17*strain().x*cos(front);
    y+=.22*gust.x*eddy.y+.33*gust.y*sin(arc*2.)+(.22*strain().y+.084*inflect.y)*sin(front);
    float up=8.2+3.*y;
    // Over the dark water they keep close to it.
    up=mix(up,4.+1.7*y,migration.y);
    return vec3(3.7*x,.7+sqrt(up*up*.25+1.)+up*.5-.7,-36.+2.*z);
  }

  // The back of the whale follows its nose along the way down.
  vec3 along(float u,out vec2 ahead){
    // Up out of the lake round one circle, and down again round another.
    float rise=whale_.w-9.;
    float turn_=clamp((max(0.,u-whale_.w)+min(0.,u-rise))/${DEEP.toFixed(1)},-2.6,2.6);
    ahead=vec2(cos(turn_),-sin(turn_));
    vec2 p=vec2(clamp(u,rise,whale_.w),whale_.y-${DEEP.toFixed(1)})+${DEEP.toFixed(1)}*vec2(sin(turn_),cos(turn_));
    return vec3(p,0.);
  }
  vec4 whale(){
    float r1=rnd(.7548777),r2=rnd(.5698403),r3=rnd(.3819660),kind=rnd(.2360680);
    const float L=23.,K=${(LENGTH / 23).toFixed(4)},jaw=.27;
    float s=1.-sqrt(1.-.998*r1),phi=tau*r2,stroke=1.7*clock;
    float gone=0.;
    vec3 q;// along, up, towards us, from the nose
    if(kind<.78){
      float r=3.9*pow(sat(s*6.5),.5)*mix(1.,.15,pow(smoothstep(.2,.96,s),.85));
      float b=r*cos(phi);
      b*=b<0.?.94-.18*smoothstep(.3,0.,s):.86;
      q=vec3(-s*L,b,r*.8*sin(phi));
      // Pleats run along the throat.
      if(b<-.25*r&&s<.5&&fract(-b/r*7.)<.3)gone=1.;
      if(s<jaw){
        float side;
        // The line of the mouth.
        float line=-.9;
        side=b>line?1.:-1.;
        if(abs(b-line)<.3)gone=1.;
        vec2 hinge=vec2(-jaw*L,line);
        q.xy=turn(side*whale_.z*(side>0.?.48:.74))*(q.xy-hinge)+hinge;
      }
      if(length(vec2(s*L-(jaw+.035)*L,b-.6))<.78)gone=1.;
    }else if(kind<.89){
      // A long flipper on the near side.
      float l=r1,w_=(r3-.5)*1.7*(1.-.75*l*l);
      float flap=.35*sin(stroke-.8);
      vec2 way=normalize(vec2(-.62,-.62+flap));
      q=vec3(-.37*L,-1.9,2.2)+vec3(way*5.6*l+vec2(-way.y,way.x)*w_,1.2*l);
    }else{
      float l=2.*r1-1.,a=abs(l);
      float chord=(r3-.35)*2.1*(1.-.8*a);
      vec3 lateral=normalize(vec3(0.,.8,.6));
      q=vec3(-L-.35-1.9*pow(a,1.4)+chord,0.,0.)+lateral*3.4*l;
      s=1.;
    }
    q.y+=1.*s*s*sin(stroke-2.4*s);
    // A small fin far back.
    vec2 ahead;
    q*=K;
    float nose=whale_.x+q.x;
    vec3 c=along(min(nose,whale_.x+3.),ahead);
    vec2 up=vec2(-ahead.y,ahead.x);
    c.xy+=up*q.y;
    c.x*=cove.z;
    return vec4(c.x,c.y,-35.+q.z,1.-gone);
  }

  // Wings for the lighthouse: the tower is the body between them. The birds sit
  // along the edges and the veins, and the light fills what is between.
  vec3 wings(){
    float side=mod(id,2.)*2.-1.,r=rnd(.4431),a=rnd(.7548777),b=rnd(.5698403),c=rnd(.3819660);
    // Two feelers over the roof.
    if(r<.035){
      float l=r/.035;
      vec3 g=vec3(side*(.12+2.4*l*l+.25*sin(3.*l)*sin(wing_.w)),3.4+3.4*l-.9*l*l,-.4)+.06*(vec3(a,b,c)-.5);
      if(l>.94)g+=.35*(vec3(a,b,c)-.5);
      g.xy=turn(fly_.w)*g.xy;
      return wing_.xyz+g;
    }
    bool hind=c>.56;
    float n=hind?6.:7.;
    vec2 at_;
    if(r<.5)at_=vec2(a,mix(.955,1.012,b));
    else if(r<.62)at_=vec2(a<.5?.0:1.,b)+vec2(.012*(rnd(.17)-.5),0.);
    else if(r<.86)at_=vec2((floor(a*(n-1.))+1.)/n+(rnd(.17)-.5)*.022/(.25+b),.06+.92*b);
    else at_=vec2(a,.47+.05*sin(a*n*tau)+.02*(b-.5));
    return spreadOut(wingAt(hind,sat(at_.x),at_.y),side)+vec3(0.,0.,.12)+.05*vec3(A.x,B.y,C.z);
  }
  // Half an eye. The sun on the horizon is the iris, and the lake has the rest.
  vec4 eye(){
    float r1=rnd(.7548777),r2=rnd(.5698403),r3=rnd(.3819660),kind=rnd(.2360680),open=eye_.x;
    const float W=12.2,H=5.1;
    float x=2.*r1-1.;
    // The outer corner is the lower one.
    #define ARCH(x) pow(max(0.,1.-pow(abs((x)-.1*cove.z*(1.-(x)*(x))),2.1)),.92)
    float arch=ARCH(x),lid=H*arch*open;
    vec2 q;
    if(kind<.5){
      // The lid is thickest at its edge and thins out upward.
      float thick=mix(.3+2.3*arch*(1.-.25*x*cove.z),max(.3,H*arch*(1.-open)+.5),smoothstep(.75,.1,open));
      q=vec2(x*W,lid+thick*pow(r2,mix(2.5,1.,smoothstep(.75,.1,open))));
    }else if(kind<.76){
      // Lashes in long uneven sweeps, more of them outside.
      float n=floor(r1*25.),j=hash21(vec2(n,5.3)),j2=hash21(vec2(n,9.1));
      float c=(n+.5+.7*(j-.5))/12.5-1.;
      float a=ARCH(c),l=pow(r2,.8),long_=(2.+1.7*j2)*(.6+.4*a)*(1.+.38*c*cove.z);
      vec2 foot=vec2(c*W,H*a*open+.12);
      float way=(c*1.05+.25*(j-.5));
      float up=mix(-.55,1.,smoothstep(.12,.7,open));
      q=foot+long_*l*vec2(sin(way)+.55*l*sign(c)*abs(c),cos(way)*up*(1.-.22*l));
      q+=(vec2(r3,rnd(.71))-.5)*.42*(1.-.9*l);
    }else if(kind<.88){
      // The brow.
      q=vec2(x*W*.92+cove.z*.5,H*1.72+2.*pow(max(0.,1.-x*x*.96),.8)-.75+(r2-.5)*(.35+1.1*sat(.62-.5*x*cove.z)*sat(3.-3.*abs(x))));
      q.y-=.5*(1.-open);
    }else{
      // The pupil. A glint is left out of it.
      float a=pi*r1,l=sqrt(r2)*1.5;
      q=vec2(cos(a),sin(a))*l+vec2(eye_.y*1.15,0.);
      if(length(q-vec2(eye_.y*1.15+.6,.78))<.3)return vec4(0.);
      if(q.y>lid)q.y=lid+.3*r3;
    }
    q.y=max(q.y,.06);
    return vec4(sunAt.x+q.x,q.y,sunAt.z+1.4+.25*A.z,1.);
  }
  // A cat that sits on the horizon with the lake for a floor. It is put together
  // of round limbs; the unit is its height.
  vec2 limb(vec2 a,vec2 b,float ra,float rb){
    float t=rnd(.7548777),g=tau*rnd(.5698403),r=rnd(.611)<.3?1.:sqrt(rnd(.3819660));
    return mix(a,b,t)+mix(ra,rb,t)*r*vec2(cos(g),sin(g));
  }
  vec2 about(vec2 q,vec2 o,float a){return turn(a)*(q-o)+o;}
  vec4 cat(){
    float kind=rnd(.2360680),k=kind;
    float sway=sin(cat_.w);
    vec2 q;
    const vec2 neck=vec2(.15,.72);
    if(k<.24)q=limb(vec2(-.12,.27),vec2(.07,.6),.205,.125); // back
    else if(k<.38)q=limb(vec2(-.13,.2),vec2(-.09,.19),.2,.19); // haunch
    else if(k<.42)q=limb(vec2(-.08,.045),vec2(.09,.04),.05,.038); // hind foot
    else if(k<.5)q=limb(vec2(.06,.36),vec2(.12,.58),.12,.1); // chest
    else if(k<.56)q=limb(vec2(.12,.45),vec2(.135,.05),.065,.04);
    else if(k<.58)q=limb(vec2(.135,.036),vec2(.185,.034),.036,.034);
    else if(k<.68){
      // The arm with the paw: on the ground, up, and on the ball.
      // It comes down on the rim of the sun, wherever that is.
      vec2 paw=cat_.y<1.?mix(vec2(.21,.045),vec2(.35,.68),cat_.y):mix(vec2(.35,.68),pawAt.xy,cat_.y-1.);
      vec2 top=vec2(.13,.55),elbow=mix(top,paw,.5)+vec2(.01,-.05)*min(cat_.y,1.);
      float one=rnd(.4931);
      q=one<.4?limb(top,elbow,.07,.05):one<.72?limb(elbow,paw,.05,.036):limb(paw,paw+vec2(.028,-.004),.044,.04);
    }else if(k<.72)q=limb(vec2(.09,.63),vec2(.17,.76),.105,.095); // neck
    else if(k<.9){
      float one=rnd(.4931);
      if(one<.62)q=limb(vec2(.175,.81),vec2(.205,.805),.134,.126);
      else if(one<.74)q=limb(vec2(.275,.768),vec2(.315,.762),.068,.054); // snout
      else if(one<.98){
        // Two ears, wide at the root.
        float t=rnd(.7548777),s=2.*rnd(.5698403)-1.,near=step(.5,rnd(.8191));
        vec2 root=mix(vec2(.24,.9),vec2(.115,.9),near),tip=mix(vec2(.272,1.02),vec2(.078,1.03),near);
        tip.x-=.03*near*smoothstep(.9,1.,sin(1.3*cat_.w));
        q=mix(root,tip,t)+vec2(s*.062*(1.-t),0.);
      }else{
        // Whiskers.
        float s=floor(3.*rnd(.5698403))-1.;
        q=vec2(.33,.765)+rnd(.7548777)*vec2(.16,.035*s-.02);
      }
      // The sky looks through its eye.
      if(length((q-vec2(.25,.835))*vec2(1.,1.5))<.031)return vec4(0.);
      q=about(q,neck,cat_.z);
    }else{
      // The tail behind it, and its tip that cannot keep still.
      float t=rnd(.7548777),g=tau*rnd(.5698403);
      vec2 a=vec2(-.2,.05),b=vec2(-.5,.0),c=vec2(-.52-.03*sway,.34),d=vec2(-.4-.12*sway,.52);
      vec2 e=mix(a,b,t),f=mix(b,c,t),h=mix(c,d,t);
      q=mix(mix(e,f,t),mix(f,h,t),t)+(.042-.012*t)*sqrt(rnd(.3819660))*vec2(cos(g),sin(g));
    }
    q*=10.4;
    return vec4(cat_.x+cove.z*q.x,max(q.y,.06),-36.+.2*A.z,1.);
  }
  void main(){
    id=floor(gl_FragCoord.x)+${wide}.*floor(gl_FragCoord.y);
    int i=int(id);
    ivec2 a=fieldCell(field1,i&2047),b=fieldCell(field2,(i*137)&1023),c=fieldCell(field3,(i*43)&1023);
    A=texelFetch(neuralA,a,0);B=texelFetch(neuralB,a,0);C=texelFetch(neuralA,b,0);D=texelFetch(neuralB,b,0);
    E=texelFetch(neuralA,c,0);
    vec3 p=wheel(),at=p;
    float wait=.4*rnd(.7548),free_=step(.03,rnd(.4913)),in_=0.;
    vec4 k=smoothstep(vec4(wait),vec4(wait+.6),forms)*free_;
    // They arrive in a curl, not in a straight line.
    #define JOIN(place,w_) {vec3 to=place;vec3 curl=vec3(-(to-at).y,(to-at).x,.5);at=mix(at,to,w_)+.45*cove.z*curl*w_*(1.-w_);in_=max(in_,w_);}
    if(k.x>0.){
      vec4 g=whale();
      // Whoever goes under turns round at once and skims away.
      float dry=smoothstep(-2.5,.4,g.y);
      if(g.w>.5)JOIN(vec3(g.x,max(g.y,.25),g.z),k.x*dry)
    }
    if(k.y>0.)JOIN(wings(),k.y)
    if(k.z>0.){vec4 g=cat();if(g.w>.5)JOIN(g.xyz,k.z)}
    if(k.w>0.){vec4 g=eye();if(g.w>.5)JOIN(g.xyz,k.w)}
    float lot=rnd(.3313);
    if(ember_.y!=0.&&lot<.42){
      // A comet of them, with the light at its head.
      float late=.42*rnd(.7548)*rnd(.2217),far=ember_.x-late*sign(ember_.y),g=tau*rnd(.5698)+3.*clock;
      vec3 to=emberAt(clamp(far,0.,1.))+(.45+5.*late)*sqrt(rnd(.3819))*vec3(cos(g),sin(g),.6*sin(2.*g));
      to.y=max(to.y,.3);
      JOIN(to,smoothstep(.5*lot,.5*lot+.7,abs(ember_.y)))
    }
    // The pat throws off the loose birds that are by it. Those that make up the
    // cat hold together, or there would be no paw to see.
    if(startle_.z>0.){
      vec2 from=at.xy-startle_.xy;
      float d=length(from);
      at.xy+=from/max(d,.1)*startle_.z*(1.-in_)*exp(-d*d/4.)*(.4+1.2*rnd(.2217));
      at.y=max(at.y,.06);
    }
    vec3 pen=writer(int(id));
    if(pen.z<1.)at=giveRoom(at,int(id));
    if(pen.z>0.){
      vec3 to=perchOf(pen.xy,int(id)),curl=vec3(-(to-at).y,(to-at).x,.5);
      at=mix(at,to,pen.z)+.3*cove.z*curl*pen.z*(1.-pen.z);
    }
    gl_FragColor=vec4(at,in_*(1.-pen.z));
  }
`;

export function flock(w) {
  const target = new T.WebGLRenderTarget(wide, birds / wide, {
    type: T.FloatType,
    minFilter: T.NearestFilter,
    magFilter: T.NearestFilter,
    depthBuffer: false,
  });
  const scene = new T.Scene(),
    camera = new T.Camera();
  const material = shader(w.uniforms, 'void main(){gl_Position=vec4(position.xy,0.,1.);}', flight, {
    depthTest: false,
    depthWrite: false,
    blending: T.NoBlending,
  });
  const plane = noCull(new T.PlaneGeometry(2, 2), material);
  scene.add(plane);
  w.uniforms.seats = uniform(target.texture);
  const { dispose } = w;
  w.dispose = () => {
    target.dispose();
    material.dispose();
    plane.geometry.dispose();
    dispose?.call(w);
  };
  sheet(
    w,
    birds,
    4,
    1,
    /* glsl */ `
    vec4 here=texelFetch(seats,ivec2(idx%${wide},idx/${wide}),0);
    float s=2.*st.x-1.,bend=abs(s);
    float flap=sin(11.*swift+id*6.7+.42*B.w+2.*beat(idx));
    float tip=.7*flap*bend+.5*sin(bend*pi);
    vec3 bird=vec3(s,tip+.26*st.y*(1.-.79*bend),st.y*.5*(1.-bend));
    float way=.6*sin(id*2.39+.8*clock);
    bird.xy=turn(way+.4*B.z)*bird.xy;
    bird.xz=turn(.9*sin(id*1.7+.3*clock))*bird.xz;
    float size=(.21+.1*(.5+.5*A.x))*mix(1.,.88,here.w)*(1.-.3*forms.y*here.w);
    p=here.xyz+bird*size*mix(1.,.62+.3*forms.z,here.w*max(max(forms.y,forms.z),forms.w));
    // A writer draws in its wings to the width of a stroke.
    float pen=writer(idx).z;
    if(pen>0.){
      // Upright enough to be seen for a bird: two wings and the sky between them.
      vec3 small_=vec3(s,.7*flap*bend+.55*sin(bend*pi)+.46*st.y*(1.-.7*bend),0.);
      small_.xy=turn(.4*sin(id*2.39+.6*clock))*small_.xy;
      p=here.xyz+mix(p-here.xyz,small_*wordsAt.w*(.084+.034*fract(id*.618)),pen);
    }
    // They are only shapes against the sky, until a light falls on them.
    paint=mix(vec3(.004,.003,.012),dye[0]*.05,.5);
    vec3 far=here.xyz-lamp_.xyz;
    vec3 beam=vec3(cos(lamp_.w),0.,sin(lamp_.w));
    float l=dot(far,beam),off=length(far-beam*l)/(.5+.07*abs(l));
    float night=1.-day_.x;
    // The moon has a little silver for each back.
    paint+=night*vec3(.05,.075,.13)*(.35+.65*sat(.5+flap*.5+.3*s));
    vec3 amber=vec3(1.,.58,.2);
    paint+=night*amber*.62*exp(-off*off)*exp(-.02*abs(l));
    // Along the wings they glow from gold to rose, away from the lamp.
    float d2=dot(far,far);
    paint+=night*forms.y*mix(vec3(1.,.72,.3),vec3(1.,.3,.42),smoothstep(6.,75.,d2))*(4./(3.+.2*d2)+.34)*(.6+.7*fract(id*.37))*here.w;
    vec3 toCore=here.xyz-core_.xyz;
    paint+=vec3(1.,.42,.1)*core_.w*(exp(-.11*dot(toCore,toCore))*.9+.34*here.w*exp(-.016*dot(toCore,toCore)));
    // Whoever is near the sun is edged with it.
    vec3 toSun=here.xyz-sunAt.xyz;
    paint+=vec3(1.,.45,.12)*(.35+forms.z*.4+forms.w*.15)*day_.y*exp(-.07*dot(toSun,toSun))*(.1+.3*fract(id*.77));
    // Against the sunset they are black; at night their backs take the moon.
    paint=mix(paint,mix(vec3(.004,.002,.008),vec3(.55,.68,.95)*(.7+.6*fract(id*.37)+.3*flap),night),pen);
  `,
    {
      code: writersGLSL + 'uniform highp sampler2D seats;uniform vec4 lamp_,day_,core_,sunAt,forms;',
      material: { side: T.DoubleSide },
      order: 2,
    },
  );
  return (renderer) => {
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
  };
}
