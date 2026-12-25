import * as T from 'three';
import { noCull, shader, uniform } from '../world.js';
import { sheet, stageGLSL } from './stage.js';
import { quills, wingGLSL } from './starling-seraph.js';
import { DEEP, LENGTH } from './starling-tale.js';
import { writersGLSL } from './starling-words.js';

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
  uniform vec4 forms;     // whale, wings, hand, eye
  uniform vec4 whale_;    // nose, height, mouth, start of the dive
  uniform vec4 hand_,eye_,sunAt; // hand: where, how far shut, how high, round what
  uniform vec4 startle_,core_;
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
    // The fire in it shows its bones: the birds crowd on the ribs, and it shines
    // through the hide between them.
    float bone=(floor(s*24.)+.5)/24.;
    s=mix(s,bone+.4*(s-bone),core_.w*step(kind,.78)*smoothstep(.27,.33,s)*smoothstep(.8,.7,s));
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
        if(abs(b-line)<.38)gone=1.;
        vec2 hinge=vec2(-jaw*L,line);
        q.xy=turn(side*whale_.z*(side>0.?.48:.74))*(q.xy-hinge)+hinge;
      }
      if(length(vec2(s*L-(jaw+.035)*L,b-.6))<.92)gone=1.;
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

  // Six wings for the belfry. The birds sit along the arms and the edges of the
  // quills, and the fire fills what is between.
  vec3 wings(){
    float side=mod(id,2.)*2.-1.,r=rnd(.4431),a=rnd(.7548777),b=rnd(.5698403),c=rnd(.3819660);
    if(r<.1){
      // A ring of thorns behind the head.
      float l=r/.1,round_=a*tau;
      vec2 g=vec2(cos(round_),sin(round_))*(2.75+.12*(b-.5));
      if(l>.5){
        float thorn=(floor(a*24.)+.5)/24.*tau,out_=b*(mod(floor(a*24.),3.)==0.?1.5:.7);
        thorn+=(c-.5)*.05*(1.-out_/1.6);
        g=vec2(cos(thorn),sin(thorn))*(2.75+out_);
      }
      g=turn(.05*clock)*g;
      vec3 to=vec3(g.x,2.05+g.y,-1.3);
      to.xy=turn(fly_.w)*to.xy;
      return wing_.xyz+to;
    }
    int pair=c<.36?0:c<.76?1:2;
    float n=pair==0?${quills[0]}.:pair==1?${quills[1]}.:${quills[2]}.;
    vec2 at_;
    if(r<.3)at_=vec2(a,.05*b*b); // the arm
    else{
      float quill=floor(a*n),y=pow(b,.7),s=rnd(.17)<.5?-1.:1.;
      float end=1.-.05*fract(quill*.618+float(pair)*.37)-.2;
      if(r<.44){s*=rnd(.29);y=(end+.2-.2*abs(s*s*s))/1.;}
      at_=vec2((quill+.5+.5*s*(1.-.5*smoothstep(.5,1.,y)))/n,y*(r<.44?1.:end+.02));
    }
    return spreadOut(wingAt(pair,sat(at_.x),at_.y),side,pair)+vec3(0.,0.,.1)+.05*vec3(A.x,B.y,C.z);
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
  // A hand that comes up out of the lake with the sun in it. The fingers lie
  // along a ball: down its far side they would be hidden, and are left out.
  vec4 hand(){
    float kind=rnd(.2360680),t=rnd(.7548777),g=tau*rnd(.5698403),r=rnd(.611)<.34?1.:sqrt(rnd(.3819660));
    float R=hand_.w,grip=hand_.y;
    vec2 q;
    // Four fingers on the one side, the thumb on the other, all bone.
    #define JOINT(k_) (R*(1.14+(wide_-1.)*(k_)*(k_))*vec2(sin(mix(.62,bend,k_))*sin(az),-cos(mix(.62,bend,k_))))
    float wide_=mix(1.42,1.02,grip);
    if(kind<.62){
      float f=floor(kind/.62*5.);
      bool thumb=f<.5;
      float az=thumb?-1.32:f<1.5?-.34:f<2.5?.2:f<3.5?.74:1.38;
      float bend=mix(1.42,2.72,grip)*(thumb?.74:f<1.5?.97:f<2.5?1.1:f<3.5?1.03:.88)+.05*sin(1.3*clock+f*1.7);
      float joint=min(2.,floor(t*3.)),l=t*3.-joint;
      q=mix(JOINT(joint/3.),JOINT((joint+1.)/3.),l);
      // Knuckles, and a nail to end on.
      float thick=mix(thumb?.3:.24,.11,t)+.12*bell((t-.02)*10.)+.12*bell((t-.34)*16.)+.09*bell((t-.67)*18.);
      thick*=1.-.92*smoothstep(.84,1.,t);
      q+=thick*r*vec2(cos(g),sin(g));
    }else if(kind<.8){
      // The palm, from the roots of the fingers to the wrist.
      float f=floor(5.*rnd(.4931)),az=f<.5?-1.32:f<1.5?-.34:f<2.5?.2:f<3.5?.74:1.38,bend=.62;
      q=mix(vec2(mix(-.45,.5,f/4.),-R*1.14-1.9),JOINT(0.),t);
      q+=(.2+.1*t)*r*vec2(cos(g),sin(g));
    }else{
      // The wrist and the arm, all sinew, down to the water.
      float l=t*max(.5,hand_.z-R*1.14-1.6);
      float half_=.52+.1*bell((l-.1)*2.)+.3*smoothstep(.8,6.,l);
      float x=2.*rnd(.5698403)-1.;
      x=mix(x,floor(x*2.5+.5)/2.5,.5);
      q=vec2(x*half_+.16*l+.02*l*l,-R*1.14-1.6-l);
    }
    q.x*=cove.z;
    q+=vec2(hand_.x,hand_.z);
    // What is not up yet stays with the others.
    return vec4(q.x,max(q.y,.06),-36.+.25*A.z,smoothstep(-.7,.1,q.y));
  }
  void main(){
    id=floor(gl_FragCoord.x)+${wide}.*floor(gl_FragCoord.y);
    int i=int(id);
    ivec2 a=fieldCell(field1,i&2047),b=fieldCell(field2,(i*137)&1023),c=fieldCell(field3,(i*43)&1023);
    A=texelFetch(neuralA,a,0);B=texelFetch(neuralB,a,0);C=texelFetch(neuralA,b,0);D=texelFetch(neuralB,b,0);
    E=texelFetch(neuralA,c,0);
    vec3 p=wheel(),at=p;
    // They peel off in streams, neighbour after neighbour.
    float wait=.4*(.68*fract(id*.618033)+.32*rnd(.7548)),free_=step(.03,rnd(.4913)),in_=0.;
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
    if(k.z>0.){vec4 g=hand();if(g.w>.5)JOIN(g.xyz,k.z)}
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
    // hand hold together.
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
  // Where they are, and where they were a frame ago.
  const targets = [0, 1].map(
    () =>
      new T.WebGLRenderTarget(wide, birds / wide, {
        type: T.FloatType,
        minFilter: T.NearestFilter,
        magFilter: T.NearestFilter,
        depthBuffer: false,
      }),
  );
  let now = 0,
    begun = false;
  const scene = new T.Scene(),
    camera = new T.Camera();
  const material = shader(w.uniforms, 'void main(){gl_Position=vec4(position.xy,0.,1.);}', flight, {
    depthTest: false,
    depthWrite: false,
    blending: T.NoBlending,
  });
  const plane = noCull(new T.PlaneGeometry(2, 2), material);
  scene.add(plane);
  w.uniforms.seats = uniform(targets[0].texture);
  w.uniforms.seatsThen = uniform(targets[0].texture);
  const { dispose } = w;
  w.dispose = () => {
    for (const target of targets) target.dispose();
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
    ivec2 seat_=ivec2(idx%${wide},idx/${wide});
    vec4 here=texelFetch(seats,seat_,0);
    vec3 went=here.xyz-texelFetch(seatsThen,seat_,0).xyz;
    float far_=length(went);
    went*=min(1.,.9/max(far_,1e-4))*step(far_,6.);
    float s=2.*st.x-1.,bend=abs(s);
    // Before the disc of the sun they are lost in its glare until they have
    // settled, and then they sit still.
    vec3 look_=normalize(here.xyz-cameraPosition),to_=sunAt.xyz-cameraPosition;
    float glare=day_.y*smoothstep(1.7,.85,length(cross(look_,to_))/sunAt.w)*step(.1,sunAt.y+sunAt.w);
    float sat_=smoothstep(.8,1.,here.w),between=4.*here.w*(1.-here.w);
    float flap=mix(1.,.5,here.w)*(1.-.8*glare*sat_)*(1.-.8*between)*sin(9.*swift+id*6.7+.42*B.w+2.*beat(idx));
    float tip=.7*flap*bend+.5*sin(bend*pi);
    // How much of a pixel the wing covers from edge to edge. One that is thinner
    // is drawn a pixel wide, and paler by as much.
    float size=(.21+.1*(.5+.5*A.x))*mix(1.,.88,here.w)*(1.-.42*forms.y*here.w);
    size*=mix(1.,.62+.3*forms.z,here.w*max(max(forms.y,forms.z),forms.w));
    float px=2.*frame.y*length(here.xyz-cameraPosition)/projectionMatrix[1][1];
    float chord=.5*size,least=1.5*px,fat=max(1.,least/chord);
    alpha=1./fat;
    float v_=(st.y-.5)*(1.+px/(chord*fat))*fat+.5;
    vec3 bird=vec3(s,tip+.26*v_*(1.-.79*bend),v_*.5*(1.-bend));
    float way=.6*sin(id*2.39+.8*clock);
    bird.xy=turn(way+.4*B.z)*bird.xy;
    bird.xz=turn(.9*sin(id*1.7+.3*clock))*bird.xz;
    // Its flight across the open shutter: longer, and thinner by as much.
    float gone_=.8*length(went);
    vec3 smear=went*.8*min(1.,.8*size/max(gone_,1e-4));
    alpha*=1./(1.+1.3*(1.-.8*here.w)*gone_/size);
    alpha*=1.-glare*(1.-sat_)*mix(.35,.94,max(forms.w,here.w));
    // Between one shape and the next they are a haze, not a crowd of specks.
    alpha*=1.-.45*between*(1.-forms.y);
    p=here.xyz+bird*size-smear*(1.-st.y);
    st=vec2((st.y-.5)*(chord*fat+px)/px,.5*chord*fat/px);
    // A writer draws in its wings to the width of a stroke.
    float pen=writer(idx).z;
    if(pen>0.){
      // Upright enough to be seen for a bird: two wings and the sky between them.
      vec3 small_=vec3(s,.7*flap*bend+.55*sin(bend*pi)+.46*uv.y*(1.-.7*bend),0.);
      small_.xy=turn(.4*sin(id*2.39+.6*clock))*small_.xy;
      p=here.xyz+mix(p-here.xyz,small_*wordsAt.w*(.084+.034*fract(id*.618)),pen);
      alpha=mix(alpha,1.,pen);
      st.y=mix(st.y,40.,step(.02,pen));
    }
    // They are only shapes against the sky, until a light falls on them.
    paint=mix(vec3(.004,.002,.006),dye[0]*.05,.5);
    vec3 far=here.xyz-lamp_.xyz;
    vec3 beam=vec3(cos(lamp_.w),0.,sin(lamp_.w));
    float l=dot(far,beam),off=length(far-beam*l)/(.5+.07*abs(l));
    float night=1.-day_.x;
    // The moon has a little silver for each back.
    paint+=night*vec3(.045,.06,.075)*(.35+.65*sat(.5+flap*.5+.3*s));
    paint+=night*vec3(1.,.42,.1)*.4*exp(-off*off)*exp(-.03*abs(l));
    // Along the wings they are embers near the fire and ash away from it.
    float d2=dot(far,far);
    paint+=night*forms.y*mix(vec3(1.3,.42,.08),vec3(.4,.04,.03),smoothstep(5.,60.,d2))*(1.1/(3.+.2*d2)+.035)*(.25+1.4*pow(fract(id*.37),3.))*here.w;
    vec3 toCore=here.xyz-core_.xyz;
    paint+=vec3(1.,.36,.07)*core_.w*mix(exp(-.11*dot(toCore,toCore))*.9,
      // On the whale most stay black against the fire; a few have an edge of it.
      (.03+.5*pow(fract(id*.37),6.))*exp(-.02*dot(toCore,toCore)),here.w*forms.x);
    // Whoever is near the sun is edged with it.
    vec3 toSun=here.xyz-sunAt.xyz;
    paint+=vec3(1.,.3,.06)*(.25+forms.z*.2+forms.w*.1)*day_.y*exp(-.07*dot(toSun,toSun))*.2;
    // Against the sunset they are black; at night their backs take the moon.
    paint=mix(paint,mix(vec3(.004,.002,.008),vec3(.55,.68,.95)*(.7+.6*fract(id*.37)+.3*flap),night),pen);
  `,
    {
      code:
        writersGLSL +
        'uniform highp sampler2D seats,seatsThen;uniform vec4 lamp_,day_,core_,sunAt,forms;uniform vec2 frame;',
      material: { side: T.DoubleSide, transparent: true, depthWrite: false },
      fragment: /* glsl */ `
      float a=alpha*sat(st.y+.5-abs(st.x));
      if(a<.004)discard;
      gl_FragColor=vec4(paint,a);
    `,
      order: 2,
    },
  );
  return (renderer) => {
    const u = w.uniforms;
    now = 1 - now;
    const target = targets[now];
    u.seats.value = u.seatsThen.value = null;
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    u.seats.value = target.texture;
    u.seatsThen.value = targets[begun ? 1 - now : now].texture;
    begun = true;
  };
}
