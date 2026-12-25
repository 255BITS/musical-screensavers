import * as T from 'three';
import { uniform } from '../world.js';
import { sheet } from './stage.js';
import { globe, normals } from './ocean.js';
import { cast, ground } from './cuttle-skin.js';
import { beats, beatGLSL } from './cuttle-gait.js';

const shoal = 26;

// Those who do not know who lies there: a crab that walks up a bump in the
// floor, and a mixed flock of reef fishes that grazes on it. Where they go is
// worked out in cuttle-guests.js; here is what they look like.
const sun = /* glsl */ `
  float shine(vec3 n,vec3 v,float power){return pow(sat(dot(n,normalize(v+normalize(vec3(-.42,.82,.38))))),power);}
  vec3 sunlit(vec3 c,vec3 n){
    float d=sat(.2+.85*dot(n,normalize(vec3(-.42,.82,.38))));
    return c*(vec3(.08,.16,.2)+vec3(1.25,1.15,.9)*d*d);
  }
  // Roughness that is in the light and not only in the color.
  vec3 rough(vec3 n,vec3 q,float deep){
    float a=noise(q.xy+q.z*1.7),b=noise(q.yz+q.x*1.3+9.),c=noise(q.zx+q.y*1.9+21.);
    return normalize(n+deep*(vec3(a,b,c)-.5));
  }
`;
const crabGLSL = /* glsl */ `
  // Where it is and which way it looks; where in its stride it is, how high it
  // hops, how far its claws are up.
  uniform vec4 crab,gait;
  varying vec3 norm,skin0;
  uniform vec4 tilt;
  // Low in the middle of each side's stance, twice in each stride.
  float ride(){return -.06*cos(2.*tau*(gait.x-.25))*gait.w*smoothstep(0.,.3,tilt.z)-.24*tilt.w;}
  vec3 onCrab(vec3 q){
    q*=.42*min(1.,gait.w);
    q.yz=turn(tilt.x)*q.yz;
    q.xy=turn(tilt.y)*q.xy;
    q.xz=turn(crab.w)*q.xz;
    return crab.xyz+q;
  }
  vec3 leanOn(vec3 n){n.yz=turn(tilt.x)*n.yz;n.xy=turn(tilt.y)*n.xy;n.xz=turn(crab.w)*n.xz;return normalize(n);}
  // The carapace, from a point of the unit ball: a heart, broad behind and
  // drawn out to a beak in front, ridged down the middle and all in lumps.
  vec3 shell(vec3 n){
    vec3 q=n;
    float front=max(0.,n.z);
    q.x*=1.04*(1.-.5*front*front);
    q.z=n.z*(n.z>0.?.92:.78);
    q.y*=n.y>0.?.56:.4;
    float lump=sin(5.3*n.x+1.)*sin(6.1*n.z+.6)+.6*sin(11.*n.x+2.)*sin(9.7*n.z);
    q*=1.+.085*lump*smoothstep(-.3,.3,n.y);
    q.y+=.42+.1*exp(-30.*n.x*n.x)*smoothstep(0.,.8,n.y)*(1.-front);
    return q;
  }
  uniform vec4 feet[8],knees[8];
  // A leg or the arm of a claw: a place on it, and which way it runs there.
  // Where the feet and knees are is worked out in cuttle-gait.js from what the
  // crab network paints.
  vec3 limb(int n,float x,out vec3 d){
    float s=float(n%2)*2.-1.;
    int j=n/2;
    vec3 hip,knee,foot;
    if(j<4){
      hip=onCrab(vec3(s*.7,.42+ride(),(.45-.33*float(j))*.9));
      knee=onCrab(knees[n].xyz+vec3(0.,.5*ride(),0.));
      foot=feet[n].xyz;
    }else{
      hip=onCrab(vec3(s*.66,.45+ride(),.5));
      knee=onCrab(vec3(s*1.3,.56+.4*gait.z+ride(),.6));
      foot=onCrab(vec3(s*(1.12+.14*gait.z),.45+.95*gait.z+ride(),1.-.35*gait.z));
    }
    d=normalize(mix(knee-hip,foot-knee,x)+vec3(0.,1e-5,0.));
    return mix(mix(hip,knee,x),mix(knee,foot,x),x);
  }
  float stout(int n,float x){
    // Swollen at the joints, a needle at the end.
    float r=n<8?.105*(1.-.8*x*x)*(1.+.35*bell((x-.5)*9.)):.12*(1.+.3*x);
    return r*.42*min(1.,gait.w);
  }
`;
const horn = /* glsl */ `
  varying vec3 norm,skin0;
  // Old armor: near black, blood brown where it is worn, and grown over with
  // everything that settles on a stone.
  vec3 crust(vec3 q,float up){
    float a=fbm(q.xy*2.1+q.z*1.6),b=fbm(q.zy*3.3+q.x*1.9+5.);
    vec3 c=mix(vec3(.04,.018,.02),vec3(.19,.045,.03),smoothstep(.38,.7,a));
    c*=.65+.7*noise(q.xz*11.+q.y*6.);
    c=mix(c,vec3(.07,.085,.03),.85*smoothstep(.5,.66,b)*smoothstep(-.2,.5,up));
    c=mix(c,vec3(.15,.07,.11)*(.7+.6*noise(q.xy*17.)),.8*smoothstep(.61,.67,fbm(q.zx*2.4+31.)));
    // Barnacles.
    vec2 g=(q.xz+q.y*.3)*6.4,id=floor(g),f=fract(g)-.5-.4*(vec2(hash21(id+3.),hash21(id.yx+8.))-.5);
    float d=length(f),on=step(.8,hash21(id+77.))*smoothstep(.45,.75,up);
    c=mix(c,vec3(.36,.32,.25),on*smoothstep(.24,.2,d));
    return mix(c,vec3(.02),on*smoothstep(.1,.07,d));
  }
`;
// The same backs, roughly and roundly, for each fish of the shoal to stay above.
const backsGLSL = `
  uniform vec4 places[${cast}],moods[${cast}];
  float backs(vec2 q){
    float top=${ground.toFixed(2)};
    for(int i=0;i<${cast};i++){
      vec4 a=places[i];
      if(a.y<-9.||a.w<=0.)continue;
      float yaw=moods[i].w;
      vec2 d=q-a.xz;
      d=vec2(cos(yaw)*d.x-sin(yaw)*d.y,sin(yaw)*d.x+cos(yaw)*d.y)/a.w;
      float r=min(length((d-vec2(-.75,0.))/vec2(2.2,1.2)),length((d-vec2(1.6,0.))/vec2(1.7,1.)));
      top=max(top,mix(${ground.toFixed(2)},a.y+.62*a.w,smoothstep(1.4,.7,r)));
    }
    return top;
  }
`;
export function guests(w) {
  const u = w.uniforms;
  u.crab = uniform(new T.Vector4(0, -50, 0, 0));
  u.gait = uniform(new T.Vector4());
  u.tilt = uniform(new T.Vector4());
  const eight = () => uniform(Array.from({ length: 8 }, () => new T.Vector4(0, -50, 0, 0)));
  u.feet = eight();
  u.knees = eight();
  u.school = uniform(new T.Vector4(0, 1, -5, 0));
  u.course = uniform(new T.Vector4(1, 0, 0, 0));
  const look = { code: globe + crabGLSL, fragmentCode: normals + sun + horn };
  // The shell, two pincers of two fingers each, one far heavier than the
  // other, and two small eyes on short stalks under the brow.
  sheet(
    w,
    9,
    28,
    18,
    `
    vec3 q=orb(st),n=q;
    float s=mod(id,2.)*2.-1.,up=gait.z;
    paint=vec3(0.);
    if(idx==8){
      vec3 e=normalize(cross(n,vec3(.31,.2,.93))),f=cross(n,e);
      q=shell(n);
      n=normalize(cross(shell(normalize(n+.04*e))-q,shell(normalize(n+.04*f))-q));
      if(dot(n,orb(st))<0.)n=-n;
    }else if(idx<4){
      // They open when it is startled. The lower finger grows out of the palm.
      float low=step(1.5,id),big=s>0.?1.25:.86;
      vec3 at0=vec3(s*(1.12+.14*up),.45+.95*up,.95-.35*up);
      float z=q.z*.5+.5;
      float thick=low>.5?mix(1.,.2,smoothstep(.35,1.,z)):mix(.75,.16,smoothstep(.2,1.,z));
      q.xy*=thick;
      // Teeth along the biting edge.
      float teeth=.05*abs(sin(17.*z))*smoothstep(.45,.6,z);
      q*=vec3(.17,.17+.05*low,.56)*big;
      q.y+=(low>.5?-1.:1.)*(-.06*z*z+(sign(q.y)==(low>.5?1.:-1.)?-teeth:0.));
      n=normalize(n*vec3(1.,1.,.4));
      q.z+=.4*big;
      float open=(low>.5?.1:-.12)-(low>.5?-1.:1.)*(.26+.35*up+.1*sin(5.*swift)*sin(.7*swift));
      q.yz=turn(open+1.1*up)*q.yz;n.yz=turn(open+1.1*up)*n.yz;
      q.xz=turn(s*.6)*q.xz;n.xz=turn(s*.6)*n.xz;
      q+=at0;
      paint=vec3(1.,z,0.);
    }else if(idx<6){
      q*=vec3(.05,.12,.05);
      q.xy=turn(-.5*s)*q.xy;
      q+=vec3(s*.25,.68,.68);
    }else{
      q=q*.05+vec3(s*.29,.775,.71);
      paint=vec3(2.,0.,0.);
    }
    norm=leanOn(n);
    skin0=q;
    p=onCrab(q+vec3(0.,ride(),0.));
    alpha=n.y;
  `,
    {
      ...look,
      fragment: `
      vec3 n=normalize(norm),v=normalize(cameraPosition-at);
      vec3 c;
      float gloss=.12;
      if(paint.x>1.5){c=vec3(.006,.004,.006);gloss=.55;}
      else{
        n=rough(n,skin0*13.,.75);
        c=crust(skin0,alpha);
        // Under the brow it is dark, with the bristles of the mouth.
        float mouth=(1.-min(1.,paint.x))*smoothstep(.42,.66,skin0.z)*smoothstep(.72,.5,skin0.y);
        c*=1.-mouth*(.72+.25*sin(skin0.x*64.));
        // The fingers go to worn black horn with bone at the points.
        c=mix(c,vec3(.012),paint.x*.85*smoothstep(.5,.66,paint.y));
        c=mix(c,vec3(.3,.25,.18),paint.x*smoothstep(.88,1.,paint.y));
      }
      c=sunlit(c,n)+vec3(.6,.9,.85)*gloss*shine(n,v,paint.x>1.5?60.:22.);
      c+=vec3(.045,.16,.17)*pow(1.-sat(dot(n,v)),3.);
      gl_FragColor=vec4(c,1.);
    `,
    },
  );
  // Eight walking legs and the arms of the claws.
  sheet(
    w,
    10,
    24,
    8,
    `
    float x=st.x,a=tau*st.y;
    vec3 d,q=limb(idx,x,d);
    vec3 e=normalize(cross(d,leanOn(vec3(0.,0.,1.)))),f=cross(d,e);
    vec3 n=cos(a)*e+sin(a)*f;
    // Three-edged, like a blade that has been hammered.
    p=q+stout(idx,x)*(1.+.22*cos(3.*a+4.*x))*n;
    norm=n;
    skin0=vec3(2.6*x+id*1.7,.3*cos(a),.3*sin(a));
    paint=vec3(x,idx<8?1.:0.,n.y);
  `,
    {
      ...look,
      fragment: `
      vec3 n=rough(normalize(norm),skin0*15.,.7),v=normalize(cameraPosition-at);
      float x=paint.x;
      vec3 c=crust(skin0,paint.z);
      // Pale rings at the joints, bare horn toward the point.
      c=mix(c,vec3(.2,.085,.045),.6*(bell((x-.5)*22.)+bell((x-.78)*30.))*paint.y);
      c=mix(c,vec3(.23,.17,.1),smoothstep(.88,1.,x)*paint.y);
      c=sunlit(c,n)+vec3(.6,.9,.85)*.1*shine(n,v,20.)+vec3(.04,.14,.15)*pow(1.-sat(dot(n,v)),3.);
      gl_FragColor=vec4(c,1.);
    `,
    },
  );
  // Thorns on shell, legs and claws; and the weed it has planted on its back,
  // for it too would like to be taken for something else.
  const thorns = 78,
    weed = 16;
  sheet(
    w,
    thorns + weed,
    5,
    6,
    `
    float x=st.x,a=tau*st.y,h=fract(id*.61803),g=fract(id*.7549);
    vec3 base,d,e,f;
    float scale=.42*min(1.,gait.w),long1,thin;
    if(idx<30||idx>=${thorns}){
      bool plant=idx>=${thorns};
      vec3 n;
      if(idx<18){float b=tau*(id+.5)/18.;n=normalize(vec3(sin(b),.12+.1*sin(5.*b),cos(b)));}
      else if(plant){float b=2.4*id;n=normalize(vec3(.75*sqrt(h)*cos(b),.8,.6*sqrt(h)*sin(b)-.25));}
      else{float b=2.4*id;n=normalize(vec3(.8*cos(b)*sqrt(g),.7,.75*sin(b)*sqrt(g)));}
      base=onCrab(shell(n)*vec3(1.,1.,1.)+vec3(0.,ride(),0.)-.03*n);
      d=normalize(n+vec3(0.,.25,idx<18?.25:-.1));
      // The beak: two long thorns between the eyes.
      if(idx==0||idx==17)d=normalize(vec3(idx==0?.16:-.16,.3,1.));
      d=leanOn(d);
      long1=(idx==0||idx==17?.46:idx<18?.2+.16*h:.15+.13*h)*scale;
      thin=.045*scale;
      if(plant){long1=(.45+.55*g)*scale;thin=(.016+.014*h)*scale;}
    }else{
      int n=(idx-30)%10,k=(idx-30)/10;
      float at0=.24+.13*float(k)+.05*h;
      vec3 along,mid=limb(n,at0,along);
      vec3 out0=normalize(cross(along,cross(leanOn(vec3(0.,1.,.25*sin(id*2.))),along)));
      base=mid+.6*stout(n,at0)*out0;
      d=normalize(out0+.45*along);
      long1=(.13+.09*h)*scale;thin=.032*scale;
    }
    e=normalize(cross(d,vec3(.31,.2,.93)));f=cross(d,e);
    vec3 q=base+d*long1*x;
    if(idx>=${thorns}){
      vec3 sway=vec3(sin(1.3*swift+id+2.*x),.2,cos(1.1*swift+2.*id+2.*x));
      q+=sway*.32*long1*x*x;
      q.x-=.5*long1*x*x*sin(crab.w)*tilt.z;
    }else q+=f*long1*.18*x*x;
    norm=cos(a)*e+sin(a)*f;
    p=q+norm*thin*(1.-.9*x)*(idx>=${thorns}?1.+.5*sin(9.*x+id):1.);
    skin0=vec3(id,x,h);
    paint=vec3(x,idx>=${thorns}?1.:0.,h);
  `,
    {
      ...look,
      fragment: `
      vec3 n=normalize(norm),v=normalize(cameraPosition-at);
      float x=paint.x;
      vec3 c=mix(vec3(.05,.014,.014),vec3(.38,.29,.19),smoothstep(.35,1.,x));
      vec3 frond=mix(vec3(.02,.035,.018),mix(vec3(.09,.1,.03),vec3(.22,.05,.1),step(.6,paint.z)),x);
      c=mix(c,frond,paint.y);
      c=sunlit(c,n)+paint.y*smoothstep(.75,1.,x)*.3*dye[2];
      gl_FragColor=vec4(c+vec3(.02,.1,.11)*pow(1.-sat(dot(n,v)),3.),1.);
    `,
    },
  );
  // Its shadow, and that of nobody else: the great ones cast their own.
  sheet(
    w,
    1,
    1,
    1,
    `
    float r=1.05*(1.+.8*gait.y);
    p=vec3(crab.x,crab.y-gait.y+.015,crab.z)+vec3(position.x,0.,position.y)*2.*r+vec3(.3,0.,-.25)*gait.y;
    alpha=.62*min(1.,gait.w)/(1.+2.*gait.y);
  `,
    {
      code: crabGLSL,
      order: 1,
      material: { transparent: true, depthWrite: false },
      fragment: `
      float r=length(st-.5)*2.;
      gl_FragColor=vec4(0.,.004,.008,alpha*smoothstep(1.,.1,r));
    `,
    },
  );
  // Five kinds that feed together: a high dusky batfish, a slender steel one, a
  // red one that hunts at night, a barred grouper and a small dark damsel.
  const fish = beats(w, 'Carangiform', 2.5);
  u.beats = fish.map;
  u.swum = uniform(new T.Vector4(fish.length, 0, 0, 0));
  sheet(
    w,
    shoal,
    26,
    12,
    `
    float h=fract(id*.61803+.31),g=fract(id*.7549),s=st.x*2.-1.,a=tau*st.y;
    // Which kind: few of the large ones.
    int kind=idx<2?3:idx<5?0:idx<12?1:idx<18?2:4;
    // half its length, its height, where it is highest, thickness, fins
    vec4 form=kind==0?vec4(.27,.62,.12,.15):kind==1?vec4(.23,.24,.25,.13):kind==2?vec4(.2,.4,.3,.17):kind==3?vec4(.37,.36,.3,.2):vec4(.12,.52,.2,.18);
    float fin0=kind==0?.62:kind==1?.1:kind==2?.26:kind==3?.17:.24,fork=kind==1?.5:kind==4?.4:kind==2?.32:.08;
    float size=form.x*(.8+.4*h);
    float x0=(s-form.z)/(s>form.z?1.-form.z:.62+form.z);
    float body=pow(max(0.,1.-pow(abs(x0),s>form.z?2.1:1.7)),s>form.z?.62:.95);
    float tail=smoothstep(-.6,-1.,s),stalk=.05+.04*form.y;
    float high=max(form.y*body,stalk*smoothstep(-.99,-.9,s)),thick=max(form.w*body,.018);
    float ca=cos(a),sa=sin(a),edge=pow(abs(sa),14.);
    // The fins stand up out of the ridge of the back and the keel.
    float spiny=.8+.2*abs(sin(s*34.));
    float back=smoothstep(.42,.2,s)*smoothstep(-.62,-.34,s)*(sa>0.?spiny*(1.+.6*smoothstep(.1,.35,s)*step(1.5,float(kind))):.85*smoothstep(.12,-.12,s));
    if(kind==0)back*=.35+1.2*smoothstep(.35,-.4,s);
    float up=high*sa+sign(sa)*edge*(fin0*back*.5+tail*(kind==1?.3:kind==0?.34:.27));
    vec3 q=vec3(s-fork*.5*tail*(abs(up)/.3)*1.2+fork*.2*tail-.18*back*edge*fin0*2.,up,thick*ca*(1.-.9*edge));
    // Each keeps its own room: turned round like the seeds of a sunflower.
    float b=2.39996*id+.6*h,far=sqrt((id+.7)/${shoal}.);
    vec3 seat=vec3(cos(b)*far*2.5,1.15*(g-.45),sin(b)*far*1.5);
    seat+=.12*vec3(sin(.9*swift+id),sin(1.3*swift+2.*id),cos(.8*swift+id));
    float away=scatter1();
    // The beat of a filmed fish, one length of tail for so much water covered.
    float covered=(swum.y+2.7*away)/(2.*size*swum.x);
    q.z+=2.*midline(idx%4,(1.-s)*.5,covered+(.6+.5*g)*swift+7.*h);
    vec3 out1=normalize(vec3(cos(b),.35+.3*g,.7*sin(b)));
    vec3 way=normalize(course.xyz+vec3(.18*sin(swift+id),.16*sin(.7*swift+2.*id),.25*sin(.43*swift+3.*id)));
    // Grazing, each turns as it likes, its nose down.
    // The noses go down, but the flock keeps one way. Startled, each turns
    // outward by the shorter side, and falls in again afterward.
    float feed=smoothstep(.4,.9,school.w),flee=smoothstep(.0,.3,course.w)*smoothstep(2.4,1.1,course.w);
    float head0=atan(way.z,way.x)+.9*feed*sin(3.*id+.5*swift),off=atan(out1.z,out1.x)-head0;
    head0+=flee*atan(sin(off),cos(off));
    way.y=mix(mix(way.y,-.2-.3*h,feed),out1.y,flee);
    way=normalize(vec3(cos(head0),way.y,sin(head0)));
    vec3 right=normalize(cross(way,vec3(0.,1.,0.))),rise=cross(right,way);
    norm=normalize(vec3(-.3*sign(s-form.z)*x0*x0,.55*sa,ca+.001));
    norm=norm.x*way+norm.y*rise+norm.z*right;
    // Over whoever lies there, never through: each keeps its own height above the back.
    vec3 c=school.xyz+seat*mix(1.,.86,school.w)+out1*2.7*away;
    float top=max(backs(c.xz),max(backs(c.xz+way.xz*size),backs(c.xz-way.xz*size)));
    float floor0=top+(.3+form.y)*size+.08+.75*fract(id*.5698)*(1.-.35*school.w);
    c.y=.5*(c.y+floor0+sqrt(sq(c.y-floor0)+.03));
    p=c+size*(q.x*way+q.y*rise+q.z*right);
    paint=vec3(s,up,id);
    alpha=max(edge*max(back,tail),smoothstep(-.72,-.86,s));
    build=vec4(float(kind),high,h,sa);
  `,
    {
      code: `uniform vec4 school,course,swum;varying vec3 norm;varying vec4 build;
        ${beatGLSL}
        ${backsGLSL}
        float scatter1(){return (1.-exp(-14.*course.w*course.w/(1.+2.*course.w)))*exp(-.75*course.w);}`,
      fragmentCode: normals + sun + 'varying vec3 norm;varying vec4 build;',
      fragment: `
      vec3 n=normalize(norm),v=normalize(cameraPosition-at);
      if(dot(n,v)<0.)n=normalize(n-1.8*dot(n,v)*v);
      float s=paint.x,y=paint.y,k=floor(build.x+.5),fin=sat(alpha),h=build.z;
      float ry=y/max(build.y,.05);
      // Scales in rows; from afar only their average.
      vec2 g=vec2(s*21.,y*30.);g.x+=.5*mod(floor(g.y),2.);
      vec2 f=fract(g)-.5;
      float near=1.-smoothstep(.25,.7,fwidth(s)*21.);
      float scale0=mix(.5,smoothstep(.55,.2,length(f+vec2(.2,0.))),near*(1.-fin));
      vec3 dark,pale;float gloss=.35;
      if(k<.5){
        dark=vec3(.025,.022,.03);pale=vec3(.42,.36,.27);
        pale=mix(pale,dark,.88*max(bell((s-.52)*13.),bell((s-.18)*9.)));
      }else if(k<1.5){dark=vec3(.015,.035,.06);pale=vec3(.6,.72,.7);gloss=1.1;
        pale=mix(pale,vec3(.02,.05,.08),smoothstep(.05,-.05,abs(ry-.12)-.1));
      }else if(k<2.5){dark=vec3(.15,.012,.016);pale=vec3(.5,.075,.05);
        pale=mix(pale,vec3(.55,.3,.2),.5*smoothstep(.5,.9,abs(sin(ry*9.)))*near);
      }else if(k<3.5){dark=vec3(.045,.032,.02);pale=vec3(.46,.38,.24);
        float bars=smoothstep(.35,.65,.5+.5*sin(s*15.+1.6*noise(vec2(s,y)*6.+h*9.)));
        pale=mix(pale,dark,.75*bars);dark*=1.-.4*bars;
      }else{dark=vec3(.012,.014,.03);pale=mix(vec3(.16,.14,.3),dye[1]*.5,.4);}
      // Dark above, pale below, as things are that hide in open water.
      vec3 c=mix(pale,dark,smoothstep(-.55,.75,ry+.25*(noise(vec2(s*7.,y*9.)+h*20.)-.5)));
      c*=.72+.5*scale0;
      // The gill, the mouth, a small dark eye with a thin ring.
      c*=1.-.55*bell((length(vec2(s-.86,y*1.1))-.36)*26.)*step(s,.72)*(1.-fin);
      c*=1.-.6*bell((y+.05+.2*(s-.95))*50.)*smoothstep(.8,.86,s);
      float eye=length(vec2(s-.74,y-.07-.05*build.y));
      float r0=k>1.5&&k<2.5?.075:.052;
      c=mix(c,vec3(.32,.26,.12),smoothstep(r0+.018,r0+.004,eye));
      c=mix(c,vec3(.004),smoothstep(r0,r0-.012,eye));
      // Fins: rays with thin dark skin between them.
      float rays=mix(.5,.5+.5*sin((s*.7+abs(y)*.25)*120.),1.-smoothstep(.2,.6,fwidth(s)*20.));
      c=mix(c,mix(dark*1.4,pale*.55,rays*.7),fin*.85);
      // They have to be seen from across a room.
      vec3 lit=1.3*sunlit(c,n)+c*vec3(.12,.2,.23);
      lit+=vec3(.55,.85,.8)*gloss*.3*shine(n,v,18.)*(.4+.6*scale0)*(1.-fin);
      lit+=c*.5*fin*vec3(.3,.8,.8);
      // Light from the windows behind draws their outline.
      lit+=vec3(.2,.42,.4)*pow(1.-sat(dot(n,v)),2.5)*(1.-.6*fin);
      gl_FragColor=vec4(mix(lit,vec3(.003,.06,.08),1.-exp(-.035*max(0.,distance(at,cameraPosition)-9.))),1.);
    `,
    },
  );
}
