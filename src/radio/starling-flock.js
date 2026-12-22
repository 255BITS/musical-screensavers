import * as T from 'three';
import { noCull, shader, uniform } from '../world.js';
import { sheet, stageGLSL } from './stage.js';
import { dreamGLSL, figures } from './dream.js';
import { DEEP, LENGTH } from './starling-tale.js';

const wide = 128;
export const birds = 14080;

// Where every bird is. One small pass works it out for the lake and the sky.
const flight = /* glsl */ `
  ${stageGLSL}
  ${dreamGLSL}
  uniform vec4 cove;      // light, flock, side of the sun, height of the sun
  uniform vec4 forms;     // whale, moth, bird, eye
  uniform vec4 whale_;    // nose, height, mouth, start of the dive
  uniform vec4 moth_,bird_,eye_,sunAt;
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
    float turn_=max(0.,u-whale_.w)/${DEEP.toFixed(1)};
    ahead=vec2(cos(turn_),-sin(turn_));
    vec2 p=turn_>0.?vec2(whale_.w,whale_.y-${DEEP.toFixed(1)})+${DEEP.toFixed(1)}*vec2(sin(turn_),cos(turn_)):vec2(u,whale_.y);
    return vec3(p,0.);
  }
  vec4 whale(){
    float r1=rnd(.7548777),r2=rnd(.5698403),r3=rnd(.3819660),kind=rnd(.2360680);
    const float L=${LENGTH.toFixed(1)},jaw=.27;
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
    float nose=whale_.x+q.x;
    vec3 c=along(min(nose,whale_.x+3.),ahead);
    vec2 up=vec2(-ahead.y,ahead.x);
    c.xy+=up*q.y;
    c.x*=cove.z;
    return vec4(c.x,c.y,-35.+q.z,1.-gone);
  }

  vec3 moth(){
    vec2 q=dream(0,latent(0,id*.1455,.5*clock));
    float span=abs(q.x),fold=.3+.55*sin(moth_.w-.5*span);
    vec3 g=vec3(q.x*cos(fold),q.y+.05*sin(moth_.w),span*sin(fold));
    g+=.022*vec3(A.x,B.y,C.z);
    g.yz=turn(-.35)*g.yz;
    g.xy=turn(.24*sin(.9*clock))*g.xy;
    g.xz=turn(.3*sin(.7*clock+1.))*g.xz;
    return moth_.xyz+3.9*g;
  }
  vec3 great(){
    vec2 q=dream(1,latent(1,id*.1455,.5*clock));
    float span=abs(q.x),raise=sin(bird_.w-1.15*span);
    vec3 g=vec3(q.x*(1.-.16*span*sq(raise)),q.y+.42*raise*pow(span,1.5)+.1*span,.3*raise*span);
    g+=.016*vec3(A.x,B.y,C.z);
    // A short tail over the sun, which hangs under it.
    if(g.y<-.2)g.y=-.2+.55*(g.y+.2);
    g.y*=.86;
    g.xy=turn(cove.z*.5)*g.xy;
    return bird_.xyz+8.6*g;
  }
  // The sun is the iris. Birds draw the lids, the lashes and what it looks at.
  vec4 eye(){
    float r1=rnd(.7548777),r2=rnd(.5698403),kind=rnd(.2360680),skip=1.;
    float R=sunAt.w*1.02,W=3.5*R;
    float x=2.*r1-1.,arch=pow(max(0.,1.-x*x),.8);
    float upper=1.62*R*arch*eye_.x-.12*R,lower=-1.2*R*arch*mix(.45,1.,eye_.x);
    vec2 q;
    if(kind<.2)q=vec2(x*W,upper+(.34*r2-.05)*R*(.35+arch));
    else if(kind<.3)q=vec2(x*W,lower-.16*r2*R*(.3+arch));
    else if(kind<.52){
      // The upper lid comes down over the sun like a blind.
      q=vec2(x*W,mix(upper,1.62*R*arch-.12*R,r2));
    }else if(kind<.72){
      // Lashes, in tufts.
      float n=floor(r1*15.)+.5,c=2.*n/15.-1.;
      float a=pow(max(0.,1.-c*c),.8),l=r2;
      vec2 way=normalize(vec2(c*1.3,mix(-.55,1.,smoothstep(.1,.6,eye_.x))));
      q=vec2(c*W,1.62*R*a*eye_.x)+way*l*R*(.75+.35*a)+vec2(rnd(.713)-.5,rnd(.391)-.5)*.2*R*(1.-l);
    }else{
      float a=tau*r1,l=sqrt(r2);
      q=vec2(cos(a),sin(a))*l*.43*R+vec2(eye_.y*.5,eye_.z*.36)*R;
      // A glint is left out of the pupil.
      if(length(q-vec2(eye_.y*.5+.15,eye_.z*.36+.17)*R)<.12*R)skip=0.;
      if(q.y>upper)q=vec2(x*W,upper+.1*R*r2);
    }
    return vec4(sunAt.xy+q,sunAt.z+3.+.3*A.z,skip);
  }
  void main(){
    id=floor(gl_FragCoord.x)+${wide}.*floor(gl_FragCoord.y);
    int i=int(id);
    ivec2 a=fieldCell(field1,i&2047),b=fieldCell(field2,(i*137)&1023),c=fieldCell(field3,(i*43)&1023);
    A=texelFetch(neuralA,a,0);B=texelFetch(neuralB,a,0);C=texelFetch(neuralA,b,0);D=texelFetch(neuralB,b,0);
    E=texelFetch(neuralA,c,0);
    vec3 p=wheel(),at=p;
    float wait=.4*rnd(.7548),free_=step(.04,rnd(.3819)),in_=0.;
    vec4 k=smoothstep(vec4(wait),vec4(wait+.6),forms)*free_;
    // They arrive in a curl, not in a straight line.
    #define JOIN(place,w_) {vec3 to=place;vec3 curl=vec3(-(to-at).y,(to-at).x,.5);at=mix(at,to,w_)+.45*cove.z*curl*w_*(1.-w_);in_=max(in_,w_);}
    if(k.x>0.){
      vec4 g=whale();
      // Whoever goes under turns round at once and skims away.
      float dry=smoothstep(-2.5,.4,g.y);
      if(g.w>.5)JOIN(vec3(g.x,max(g.y,.25),g.z),k.x*dry)
    }
    if(k.y>0.)JOIN(moth(),k.y)
    if(k.z>0.)JOIN(great(),k.z)
    if(k.w>0.){vec4 g=eye();if(g.w>.5)JOIN(g.xyz,k.w)}
    gl_FragColor=vec4(at,in_);
  }
`;

export function flock(w) {
  figures(w, ['moth', 'falcon']);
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
    float size=(.21+.1*(.5+.5*A.x))*mix(1.,.88,here.w);
    p=here.xyz+bird*size*mix(1.,.62,forms.y);
    // They are only shapes against the sky, until a light falls on them.
    paint=mix(vec3(.004,.003,.012),dye[0]*.05,.5);
    vec3 far=here.xyz-lamp_.xyz;
    vec3 beam=vec3(cos(lamp_.w),0.,sin(lamp_.w));
    float l=dot(far,beam),off=length(far-beam*l)/(.5+.07*abs(l));
    float night=1.-day_.x;
    vec3 amber=vec3(1.,.58,.2);
    paint+=night*amber*.62*exp(-off*off)*exp(-.02*abs(l));
    // The wings of the moth go from gold to rose, away from the lamp.
    float d2=dot(far,far);
    paint+=night*forms.y*mix(amber,vec3(1.,.3,.34),smoothstep(3.,26.,d2))*(2.6/(1.2+.4*d2)+.07)*(.5+.8*fract(id*.37));
    vec3 toCore=here.xyz-core_.xyz;
    paint+=vec3(1.,.42,.1)*core_.w*exp(-.11*dot(toCore,toCore))*.9;
    // The bird that carries the sun is edged with it.
    vec3 toSun=here.xyz-sunAt.xyz;
    paint+=vec3(1.,.45,.12)*forms.z*day_.y*exp(-.035*dot(toSun,toSun))*(.25+.5*fract(id*.77));
  `,
    {
      code: 'uniform highp sampler2D seats;uniform vec4 lamp_,day_,core_,sunAt,forms;',
      material: { side: T.DoubleSide },
      order: 2,
    },
  );
  return (renderer) => {
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
  };
}
