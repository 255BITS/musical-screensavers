import * as T from 'three';
import { sheet, scatter, batch } from './stage.js';
import { globe, normals } from './ocean.js';
import { coil } from './chamber-tale.js';

const f = (x) => x.toFixed(4);
// house: lamps lit, chambers open, how near we are, how much of it is a boat.
export const spiral = /* glsl */ `
  uniform vec4 house;
  const float growth=${f(coil.growth)},PORCH=${f(coil.porch)},STEP=${f(coil.step)};
  const float sweep=6.48*pi;
  float coilAt(float a){return ${f(coil.radius)}*exp(growth*a);}
  // Walls between the rooms bow towards the mouth.
  float roomOf(float a,float r){return (-a-PORCH)/STEP+.2*r*r-.1;}
`;
const chamber = /* glsl */ `
  vec3 chamber(float u,float v){
    float a=(u-1.)*sweep;
    float theta=a+${f(coil.mouth)};
    float radius=coilAt(a),breadth=radius*${f(coil.wide)};
    float rim=.05*bell(110.*(u-.994));
    float ribs=.011*sin(a*24.+.47*sin(v))*smoothstep(.56,.95,u)*(1.-house.w);
    vec2 q=turn(theta)*vec2(radius+cos(v)*(breadth+rim+ribs),0.);
    return vec3(q,(breadth*1.26+rim+ribs)*sin(v));
  }
`;
const metal = /* glsl */ `
  // A brass thing in deep water: light from above, the dark below.
  vec3 brassy(vec3 base,vec3 n,vec3 eye){
    vec3 r=reflect(-eye,n);
    float up=smoothstep(-.35,.8,r.y);
    vec3 c=base*mix(vec3(.06,.07,.12),vec3(1.,.98,.86),up*up);
    c+=base*vec3(1.4,1.25,1.)*bell((r.y-.55)*4.5)*smoothstep(-.6,.5,r.x);
    c+=vec3(1.,.95,.8)*pow(sat(dot(r,normalize(vec3(.45,.75,.5)))),40.)*.9;
    return c;
  }
`;

const lacquer = /* glsl */ `
  float x=st.x,v=st.y*tau,a=(x-1.)*sweep,out_=cos(v),room=roomOf(a,out_);
  // The near side opens, from the mouth inwards.
  float gone=house.y-1.-room+.5*noise(vec2(a*9.,v*5.));
  if(shape.z>0.&&room>-.02&&gone>0.)discard;
  if(shape.z>0.&&room<=-.02&&house.z>.92)discard;
  vec3 n=normalize(smoothN),eye=normalize(cameraPosition-at);
  n*=dot(n,eye)<0.?-1.:1.;
  vec3 key=normalize(vec3(.46,.77,.63));
  float facing=sat(dot(n,eye));
  float light=.32+.72*sat(dot(n,key));
  float gloss=pow(sat(dot(n,normalize(key+eye))),37.);
  float rim=sq(1.-facing);
  vec2 path=vec2(a,out_);
  vec4 tide=fieldAt(neuralA,field1,16,path*vec2(1.18,1.63)+salt+.08*swift);
  vec4 grain=fieldAt(neuralB,field3,8,vec2(1.61*a,2.11*sin(v))-.088*swift);
  // Flames of rust run from the back of the shell and fade on the flanks.
  float branch=noise(vec2(a*4.,4.*out_+.29*a)+salt);
  float band=.26*sin(1.23*a)+.058*cos(4.*v)+.181*branch-.16*out_+.05*noise(vec2(a*19.,out_*7.)+salt);
  float theta=21.*(a+band*.52)+salt;
  float stripes=sin(theta)+.3*sin(2.*theta+.42*branch)+.2*noise(path*vec2(9.,5.)+salt);
  float feather=smoothstep(-.05,.95,out_+.3*(branch-.5));
  float stain=smoothstep(1.05-1.45*feather,1.2-1.45*feather,stripes);
  float rough=fbm(vec2(a*34.,5.*out_)+.31*branch);
  float chalk=.86+.2*rough;
  vec3 porcelain=vec3(1.,.87,.68)*chalk;
  vec3 rust=mix(vec3(.28,.035,.012),dye[0],.35+.4*rough);
  vec3 pigment=mix(porcelain,rust,stain*smoothstep(.013,.112,-a));
  float shimmer=.5+.5*cos(11.8*dot(eye,n)+2.56*tide.x+2.91*grain.y+.61*swift+1.76*strain().z*out_);
  vec3 pearl=mix(dye[1],dye[2],shimmer);
  float interior=1.-smoothstep(-.95,-.45,out_);
  pigment=mix(pigment,mix(vec3(.62,.5,.46),pearl,.4)*chalk,interior*.7);
  // Growth lines, and the deep seam where one turn lies on the next.
  pigment*=.93+.07*sin(130.*a+5.*out_);
  float seam=smoothstep(.72,1.,-out_);
  pigment*=1.-.75*seam;
  vec3 lighted=pigment*(light+.12*mass.y);
  lighted+=pearl*(.2*rim+.5*gloss*(.57+lightLevel.w));
  lighted*=.55+.45*facing;
  lighted+=vec3(.05,.1,.17)*rim;
  float edge=bell(115.*(x-.993));
  lighted=mix(lighted,vec3(1.,.78,.5)*light,.7*edge);
  // Somebody is at home. Lamplight comes through the thin wall, room by room.
  float cell=floor(room),in_=fract(room),lamp=smoothstep(cell-.1,cell+.35,house.x)*step(0.,cell);
  float hearth=bell(1.7*(in_-.5))*bell(.8*(out_-.1));
  float wall=smoothstep(.06,.015,min(in_,1.-in_));
  float flick=.8+.2*sin(5.*clock+cell*2.4)+.55*beat(int(cell)+48);
  vec3 warm=mix(vec3(1.,.42,.1),vec3(1.,.72,.3),hearth);
  lighted*=1.-.35*lamp*(1.-house.w);
  lighted+=warm*pigment*lamp*(hearth*1.5+.12)*(1.-.7*wall)*flick*(1.-house.w)*1.15;
  // Nemo's day: plates of brass, rivets and a round window to every room.
  if(house.w>0.){
    float turned=smoothstep(-.02,.02,house.w*1.25-.12-sat(-a/17.)+.1*(noise(path*vec2(8.,5.))-.5));
    float hot=bell(16.*(house.w*1.25-.12-sat(-a/17.)))*step(.02,house.w)*step(house.w,.98);
    vec3 plate=mix(vec3(.78,.42,.16),vec3(.9,.62,.26),hash21(vec2(cell,floor(v*1.6))));
    plate=mix(plate,vec3(.16,.42,.36),.45*smoothstep(.5,.75,fbm(path*vec2(3.,2.)+3.)));
    float lineA=abs(fract(room*2.)-.5)*2.,lineV=abs(fract(v*1.6)-.5)*2.;
    float joint=max(smoothstep(.94,.985,lineA),smoothstep(.93,.98,lineV));
    vec2 rv=vec2(fract(room*2.*7.)-.5,(1.-lineV)*3.2-.55);
    float rivet=max(smoothstep(.3,.2,length(rv)),smoothstep(.3,.2,length(vec2(fract(v*1.6*6.)-.5,(1.-lineA)*3.2-.55))));
    vec3 brass=brassy(plate,n,eye)*(1.-.75*joint)*(.82+.25*noise(path*vec2(60.,9.)));
    brass+=plate*.9*rivet*(.3+light);
    // The windows sit on the flank that we see.
    vec2 w=vec2((in_-.5)*STEP*1.02,(v-1.42)*.52);
    float r=length(w);
    float frame_=smoothstep(.27,.255,r),glass=smoothstep(.2,.19,r);
    brass=mix(brass,brassy(vec3(1.,.74,.32),normalize(n+vec3(w*2.4,0.)),eye),frame_*step(0.,cell)*(1.-step(.0,-sin(v))));
    vec3 inside=vec3(1.,.62,.22)*(1.1+.5*beat(int(cell)+48)-2.6*r)+vec3(.2,.5,.6)*gloss;
    inside*=1.-.8*smoothstep(.012,.004,min(abs(w.x),abs(w.y)));
    brass=mix(brass,inside,glass*step(0.,cell)*(1.-step(0.,-sin(v))));
    lighted=mix(lighted,brass,turned)+vec3(1.,.5,.12)*hot*1.6;
  }
  // A bright lip where it has been opened.
  lighted+=vec3(1.,.8,.5)*smoothstep(-.35,0.,gone)*step(-.02,room)*step(.01,shape.z)*step(.01,house.y)*1.2;
  gl_FragColor=vec4(lighted,1.);
`;

// The frame of the head: c in the middle of the mouth of the shell, x forward,
// y up along the mouth and z towards us.
const c0 = [coil.radius * Math.cos(coil.mouth), coil.radius * Math.sin(coil.mouth)];
const face = /* glsl */ `
  uniform float breath,nod;
  vec3 headAt(vec3 q){
    // It draws in for a boat, and a little on every jet.
    float small=1.-.8*smoothstep(0.,.8,house.w);
    q=q*small-vec3(1.*house.w+.07*breath,0.,0.);
    q.xy=turn(nod)*q.xy;
    vec2 F=vec2(${f(-Math.sin(coil.mouth))},${f(Math.cos(coil.mouth))}),U=vec2(-F.y,F.x);
    return vec3(vec2(${f(c0[0])},${f(c0[1])})+F*q.x+U*q.y,q.z);
  }
  float dome(float x){return .97*mix(.5,1.,smoothstep(-1.1,-.05,x))*pow(max(0.,1.-pow(sat((x+.12)/1.34),2.3)),.56);}
`;
const flesh = /* glsl */ `
  // Skin: warm cream, rust above, small pale warts, wet all over.
  vec3 fleshy(vec2 uv,float back,vec3 n,vec3 eye){
    float patchy=fbm(uv*1.4+salt),fine=noise(uv*17.);
    vec2 g=uv*5.,cell=floor(g);
    vec2 d=fract(g)-.5-.5*(vec2(hash21(cell),hash21(cell+9.))-.5);
    float wart=smoothstep(.3,.12,length(d)/(.5+.6*hash21(cell+4.)));
    float blot=smoothstep(.36,.54,patchy+.2*(back-.5));
    vec3 cream=vec3(.95,.66,.44),rust=mix(vec3(.42,.075,.022),dye[0]*.8,.45);
    vec3 c=mix(cream,rust,blot*smoothstep(.12,.55,back));
    c=mix(c,vec3(1.,.84,.62),.75*wart*smoothstep(.3,.7,back));
    c*=.86+.22*fine;
    float key=dot(n,normalize(vec3(.34,.84,.52)));
    c*=.2+.85*sat((key+.35)/1.35);
    // Light leaks through where it is thin.
    c+=vec3(.5,.12,.05)*sq(1.-sat(dot(n,eye)))*.5;
    c+=vec3(.6,.8,.85)*pow(sat(dot(n,normalize(normalize(vec3(.34,.84,.52))+eye))),44.)*.5;
    c+=dye[2]*pow(1.-sat(dot(n,eye)),3.)*.3;
    return c;
  }
`;

export function creature(w, parent) {
  sheet(
    w,
    1,
    520,
    96,
    /* glsl */ `
    float v=tau*st.y;
    p=chamber(st.x,v);
    shape=p;
    vec3 along=chamber(st.x+.0006,v)-chamber(st.x-.0006,v),round_=chamber(st.x,v+.02)-chamber(st.x,v-.02);
    smoothN=mat3(modelMatrix)*cross(along,round_);
  `,
    {
      ...parent,
      code: 'varying vec3 shape,smoothN;' + spiral + chamber,
      fragmentCode: 'varying vec3 shape,smoothN;' + normals + spiral + metal,
      fragment: lacquer,
    },
  );
  const skin = {
    ...parent,
    code: spiral + chamber + face + globe,
    fragmentCode: normals + spiral + metal + flesh,
  };
  // The lip of the shell.
  sheet(
    w,
    1,
    96,
    10,
    /* glsl */ `
    float a=tau*st.x,phi=tau*st.y;
    p=chamber(1.,a)+.05*vec3(cos(a)*cos(phi)*.42+sin(phi),-cos(a)*cos(phi),sin(a)*cos(phi));
    paint=p;
  `,
    {
      ...skin,
      fragment: /* glsl */ `
      if(paint.z>0.&&house.z>.92)discard;
      vec3 n=viewNormal(at);
      vec3 c=mix(dye[1]*.6,vec3(1.,.86,.66),.5+.5*n.y)*(.62+.5*sq(.5+.5*n.y));
      c=mix(c,brassy(vec3(.95,.62,.24),n,normalize(cameraPosition-at)),step(.5,house.w));
      gl_FragColor=vec4(c,1.);
    `,
    },
  );
  // The dark behind the head.
  sheet(
    w,
    1,
    84,
    16,
    /* glsl */ `
    vec3 q=chamber(.985,st.x*tau);
    p=mix(chamber(.93,0.)*.5+chamber(.93,pi)*.5,q,.96*st.y);
  `,
    {
      ...skin,
      fragment:
        'if(house.z>.92)discard;gl_FragColor=vec4(vec3(.03,.01,.012)+vec3(.24,.12,.07)*pow(st.y,6.),1.);',
    },
  );
  // Body: it fills the mouth and closes in front in a blunt face.
  const bare = 'if(house.z>.92||house.w>.93)discard;vec3 n=viewNormal(at),eye=normalize(cameraPosition-at);';
  sheet(
    w,
    1,
    96,
    72,
    /* glsl */ `
    float x=-.5+1.71*st.x,a=tau*st.y,r=dome(x);
    float jaw=1.-.16*smoothstep(0.,1.,-sin(a))*smoothstep(-.2,.8,x);
    p=headAt(vec3(x,r*sin(a)*.98*jaw,r*cos(a)*1.2));
    paint=vec3(x,sin(a),cos(a));
  `,
    {
      ...skin,
      fragment:
        bare +
        /* glsl */ `
      vec3 c=fleshy(vec2(paint.x*2.2,atan(paint.y,paint.z)*1.6),.18+.2*paint.y,n,eye);
      c*=.62+.38*smoothstep(-.35,.15,paint.x);
      // Folds in front of the eye.
      c*=1.-.24*bell(3.*sin(paint.x*26.+3.*paint.y))*smoothstep(.5,.9,paint.x);
      gl_FragColor=vec4(c,1.);
    `,
    },
  );
  // The hood, a leather shield over the back of the head.
  sheet(
    w,
    1,
    90,
    64,
    /* glsl */ `
    float x=-.55+1.62*st.x,k=st.y*2.-1.;
    // It ends in a point in front and turns up at the sides.
    float width=mix(1.38,.7,smoothstep(-.3,1.02,x));
    float a=pi/2.+k*width;
    float hem=smoothstep(.78,1.,max(abs(k),smoothstep(.55,1.07,x)));
    float r=dome(x*.93-.03)+.13*(1.-sq(hem))+.035*hem;
    r+=.018*sin(9.*x+4.*k)*(1.-hem);
    p=headAt(vec3(x+.05*sin(a)-.05*abs(k),r*sin(a)*.99+.02,r*cos(a)*1.21));
    paint=vec3(x,k,hem);
  `,
    {
      ...skin,
      fragment:
        bare +
        /* glsl */ `
      vec3 c=fleshy(vec2(paint.x*2.4,paint.y*3.2)+7.,.95-.25*paint.z,n,eye);
      c=mix(c,vec3(.98,.66,.38)*(.35+.65*sat(n.y+.4)),.55*smoothstep(.55,1.,paint.z));
      c*=1.-.45*bell((paint.z-.5)*7.);
      gl_FragColor=vec4(c,1.);
    `,
    },
  );
  // Eyes: a soft raised lid, a gold iris and a level pupil.
  sheet(
    w,
    2,
    56,
    40,
    /* glsl */ `
    float side=idx==0?1.:-1.;
    float r=st.x,a=tau*st.y;
    // A flat dome inside, then the lid, which hangs over a little on top.
    float bulge=r<.72?.13*sqrt(1.-sq(r/.72))+.035:.035+.085*sin(pi*(r-.72)/.28);
    float size_=.34*(1.+.03*punch.x);
    vec2 q=size_*r*vec2(cos(a)*1.06,sin(a)*(.93-.05*step(.72,r)*step(0.,sin(a))));
    p=headAt(vec3(.38+q.x,.03+q.y,side*(1.075+bulge-.26*sq(q.x/.4)*.3-.08*q.x)));
    paint=vec3(r*cos(a),r*sin(a),side);
  `,
    {
      ...skin,
      fragment:
        bare +
        /* glsl */ `
      float r=length(paint.xy)/.72,a=atan(paint.y,paint.x);
      vec3 c;
      if(r>1.){
        c=fleshy(vec2(a*1.4,r*3.)+3.,.55,n*sign(n.z*paint.z),eye)*1.15;
        c*=.55+.45*smoothstep(1.,1.1,r);
      }else{
        float ray=.5+.5*sin(46.*a+2.*sin(9.*a));
        c=mix(vec3(.55,.2,.03),vec3(1.,.72,.2),.35*ray+.65*smoothstep(1.,.45,r));
        c*=smoothstep(1.02,.86,r)*.85+.1;
        vec2 slit=(paint.xy/.72-vec2(.05*sin(.6*swift),0.))*vec2(1.,1.65);
        c=mix(vec3(.004,.003,.01),c,smoothstep(.45,.5,length(slit)-.05*mass.x));
        // The lid casts a shadow, and the water a light.
        c*=1.-.5*smoothstep(.25,.95,paint.y/.72);
        c+=vec3(.95,1.,1.)*(smoothstep(.17,.12,length(paint.xy/.72-vec2(.3,.36)))+.35*smoothstep(.1,.04,length(paint.xy/.72+vec2(.3,.34))));
      }
      gl_FragColor=vec4(c,1.);
    `,
    },
  );
  // Arms without suckers, in two rows round the mouth, each in its sheath.
  sheet(
    w,
    76,
    56,
    8,
    /* glsl */ `
    float x=st.x,a=tau*st.y;
    float row=floor(id/38.),k=mod(id,38.)/37.*2.-1.;
    float round_=k*(2.7-.35*row);
    vec2 seat=vec2(cos(round_)*(.36-.13*row)-.17,sin(round_)*(.74-.2*row));
    float from=.62+.28*row-.12*abs(k);
    float time=swift*(.8+.12*sin(id))+id*1.7;
    vec3 fans=chordAt(x,fract(id*.618));
    float reach=(1.25+.55*fract(id*.618)+.3*C.x+.2*A.z-.3*abs(k))*(1.-.12*breath);
    // They part like a fountain, sink, and curl up at the tips.
    float open=.42+.1*mass.x+.3*fans.y*x+.14*D.z;
    vec3 q=vec3(from+reach*(x-.17*x*x),seat.x,seat.y);
    q.y+=(seat.x+.17)*open*2.2*x-.34*x*x+.1*sin(time-4.6*x)*x;
    q.z+=seat.y*open*1.25*x+.09*cos(time*.9-4.2*x+id)*x;
    float curl=smoothstep(.5,1.,x)*(.13+.09*C.w);
    float angle=5.6*(x-.5)*(fract(id*.37)>.5?1.:-1.)+.5*sin(time*.6)+1.6*fans.z;
    q.xy+=curl*vec2(sin(angle)-.4,1.-cos(angle))*sign(sin(id*2.4)+.6);
    float sheath=smoothstep(.27,.2,x);
    float r=mix(.034*(1.-.72*x)+.005,.07*(1.-.6*x),sheath)*(1.+.12*E.z);
    r*=smoothstep(1.,.985,x);
    q.yz+=vec2(sin(a),cos(a))*r;
    p=headAt(q);
    paint=vec3(x,fract(id*.618),sheath);
  `,
    {
      ...skin,
      fragment:
        bare +
        /* glsl */ `
      float rings=.5+.5*sin(90.*paint.x);
      vec3 c=mix(vec3(1.,.72,.5),vec3(.82,.3,.16),smoothstep(.3,.9,paint.y)*.55);
      c=mix(c,c*vec3(.72,.42,.34),.4*rings*(1.-paint.z));
      c=mix(c,vec3(.7,.2,.08)*(.8+.5*noise(vec2(paint.x*70.,st.y*9.))),.8*paint.z);
      c*=.24+.86*sat(.5+.5*n.y+.2*n.z);
      c+=mix(dye[1],dye[2],paint.y)*smoothstep(.75,1.,paint.x)*(.2+.5*glintHit.z+.3*lightLevel.y);
      c+=vec3(.6,.8,.85)*pow(sat(dot(n,normalize(vec3(.3,.8,.6)+eye))),30.)*.4;
      gl_FragColor=vec4(c,1.);
    `,
    },
  );
  // The funnel it swims with.
  sheet(
    w,
    1,
    30,
    32,
    /* glsl */ `
    float x=st.x,a=tau*st.y;
    float back=smoothstep(.86,1.,x),along=min(x,.86)/.86;
    float r=(.27-.05*along+.07*bell((along-1.)*7.)-.055*breath*along)*(1.-.35*back);
    vec3 q=vec3(.35+.98*along-.3*back,-.76-.16*along-.12*along*along,0.);
    q+=vec3(-.32*sin(a),.95*sin(a),1.1*cos(a))*r;
    p=headAt(q);
    paint=vec3(along,back,a);
  `,
    {
      ...skin,
      fragment:
        bare +
        /* glsl */ `
      vec3 c=fleshy(vec2(paint.z,paint.x*2.)+11.,.3,n,eye);
      gl_FragColor=vec4(mix(c,vec3(.05,.012,.012),paint.y),1.);
    `,
    },
  );
  boat(w, skin);
  // Every jet leaves bubbles.
  scatter(
    w,
    46,
    /* glsl */ `
    float t=fract(id*.618+.23*swift);
    float k=sin(id*2.4),far=.6+.8*fract(id*.37);
    vec3 q=headAt(vec3(1.35+(1.9*far+.3*sin(9.*t+id))*t,-1.05-.5*t+(1.5+.9*k)*t*t,.6*k*t));
    p=(modelMatrix_*vec4(q,1.)).xyz;
    size=(.02+.06*pow(fract(id*.37),3.))*(1.-house.z)*(1.-house.w);
    paint=vec3(.7,.95,1.);
    alpha=.8*falloff(t);
  `,
    {
      code: 'uniform mat4 modelMatrix_;' + spiral + face,
      fragment:
        'float r=length(st);gl_FragColor=vec4(paint,alpha*(exp(-19.*abs(r-.8))+.8*exp(-28.*dot(st-.4,st-.4))));',
    },
  );
}

// A door, a screw, a periscope and a lamp: what the boat has and the animal not.
function boat(w, skin) {
  const bare = 'if(house.w<.02)discard;vec3 n=viewNormal(at),eye=normalize(cameraPosition-at);';
  sheet(
    w,
    1,
    40,
    96,
    /* glsl */ `
    // A dished door in the mouth of the shell.
    float r=st.x,a=tau*st.y,shut=smoothstep(.45,.8,house.w);
    float hatch=mix(-1.6,.12,shut);
    vec2 F=vec2(${f(-Math.sin(coil.mouth))},${f(Math.cos(coil.mouth))}),U=vec2(-F.y,F.x);
    float q=hatch+.42*(1.-r*r);
    p=vec3(vec2(${f(c0[0])},${f(c0[1])})+F*q+vec2(U*r*sin(a)*1.02)*mix(.3,1.,shut),r*cos(a)*1.3*mix(.3,1.,shut));
    paint=vec3(r*cos(a),r*sin(a),r);
  `,
    {
      ...skin,
      fragment:
        bare +
        /* glsl */ `
      float a=atan(paint.y,paint.x),r=paint.z;
      vec3 plate=mix(vec3(.8,.46,.18),vec3(.95,.68,.3),step(.5,fract(a*8./tau)));
      vec3 c=brassy(plate,n,eye);
      c*=1.-.6*smoothstep(.93,.99,abs(fract(a*8./tau)-.5)*2.)*step(.3,r);
      c*=1.-.6*bell((r-.32)*60.)-.5*bell((r-.8)*70.);
      vec2 g=vec2(fract(a*40./tau)-.5,(r-.9)*7.);
      c+=plate*smoothstep(.3,.2,length(g))*.8;
      gl_FragColor=vec4(c,1.);
    `,
    },
  );
  // Four blades on a boss.
  sheet(
    w,
    5,
    30,
    24,
    /* glsl */ `
    float shut=smoothstep(.6,1.,house.w),t=st.x;
    float spin=8.*clock+3.*travel;
    vec3 q;
    if(idx==4){
      float a=tau*st.y,r=.17*sqrt(max(0.,1.-pow(t,3.)));
      q=vec3(.3+.75*t,r*sin(a),r*cos(a));
    }else{
      float a=tau*.25*float(idx)+spin,y=st.y*2.-1.;
      float wide_=.36*pow(sin(pi*min(1.,.1+.88*t)),.7);
      float twist=.95-.5*t;
      vec3 e=vec3(0.,sin(a),cos(a)),f_=vec3(0.,cos(a),-sin(a));
      q=vec3(.74,0.,0.)+e*(.1+.86*t)+(f_*cos(twist)+vec3(sin(twist),0.,0.))*y*wide_;
    }
    q.x+=.05;
    q.yz*=shut;
    q.x=mix(-1.,q.x,shut);
    vec2 F=vec2(${f(-Math.sin(coil.mouth))},${f(Math.cos(coil.mouth))}),U=vec2(-F.y,F.x);
    p=vec3(vec2(${f(c0[0])},${f(c0[1])})+F*q.x+U*q.y,q.z);
  `,
    {
      ...skin,
      fragment:
        bare + 'if(dot(n,eye)<0.)n=-n;gl_FragColor=vec4(brassy(vec3(1.,.72,.34),n,eye)*(.8+.3*st.x),1.);',
    },
  );
  // The periscope comes up through the roof.
  sheet(
    w,
    1,
    60,
    20,
    /* glsl */ `
    float up=smoothstep(.75,1.,house.w),t=st.x,a=tau*st.y;
    vec3 way=vec3(0.,1.,0.);
    float h=min(1.,t*1.4),bend=max(0.,t*1.4-1.)/.4;
    vec3 c=vec3(-.35,1.1+1.2*up*h,0.);
    float turn_=bend*1.5708;
    c+=vec3(.22*(1.-cos(turn_))+.2*max(0.,bend-.9)*10.,.22*sin(turn_),0.);
    way=vec3(sin(turn_),cos(turn_),0.);
    float r=.085+.05*smoothstep(.85,1.,bend)+.03*bell((h-.5)*30.);
    p=c+r*(cos(a)*vec3(0.,0.,1.)+sin(a)*vec3(way.y,-way.x,0.));
    paint=vec3(bend,h,up);
  `,
    {
      ...skin,
      fragment:
        bare +
        'if(paint.z<.01)discard;if(dot(n,eye)<0.)n=-n;gl_FragColor=vec4(brassy(vec3(.95,.62,.26),n,eye),1.);',
    },
  );
  // Its beam sweeps the water.
  sheet(
    w,
    1,
    1,
    24,
    /* glsl */ `
    vec3 from=vec3(.17,2.52,0.),aim=vec3(7.,-.4-1.8*sin(.45*clock),1.2);
    vec3 side=normalize(cross(aim,cameraPosition-from));
    p=from+aim*st.y+side*(2.*st.x-1.)*mix(.1,1.5,st.y);
  `,
    {
      ...skin,
      order: 6,
      finish: '',
      material: { transparent: true, depthWrite: false, blending: T.AdditiveBlending },
      fragment: /* glsl */ `
      float edge=sq(1.-sq(2.*st.x-1.));
      float dust=.75+.5*noise(vec2(5.*st.x,16.*st.y-1.2*clock));
      gl_FragColor=vec4(vec3(1.,.86,.56),smoothstep(.985,1.,house.w)*edge*dust*(.8*exp(-4.*st.y)+.2)*(1.-smoothstep(.72,1.,st.y)));
    `,
    },
  );
}

const roomGLSL = /* glsl */ `
${spiral}
uniform highp sampler2D scenery,lodger;
uniform float waterline;
uniform sampler2D outside;
uniform vec4 sway,pane,pivot;
uniform vec2 frame;
`;
// One room, and the same again a dozen doors further in.
export function furnished(w, parent, maps, room, place, window_) {
  const own = {
    place: { value: place },
    scenery: { value: maps[0] },
    lodger: { value: maps[1] },
    sway: { value: new T.Vector4(...room.sway) },
    pane: { value: new T.Vector4(...(window_ ?? [0, 0, 0, 0])) },
  };
  const mesh = batch(
    w,
    new T.PlaneGeometry(1, 1, 48, 20),
    2,
    /* glsl */ `
    float n=place+13.*id;
    float r=st.y*2.-1.;
    float a=-(PORCH+(n+1.-st.x-.2*r*r+.1)*STEP);
    float R=coilAt(a);
    p=vec3(turn(a+${f(coil.mouth)})*vec2(R*(1.+r*${f(coil.wide)}),0.),-.0012*a);
    // Height above the centre in world space, in radii. The meniscus
    // stays level as each chamber rolls under the camera.
    float mid=-(PORCH+(n+.6)*STEP);
    vec2 centre=turn(mid+${f(coil.mouth)})*vec2(coilAt(mid),0.);
    elevation=(mat3(modelMatrix)*vec3(p.xy-centre,0.)).y/max(1e-5,length(modelMatrix[0].xyz)*coilAt(mid));
    paint=vec3(st.x,1.-st.y,n);
    vec3 back=normalize((modelMatrix*vec4(0.,0.,1.,0.)).xyz);
    vec3 eye_=normalize(cameraPosition-(modelMatrix*vec4(p,1.)).xyz);
    vec2 u_=turn(a+${f(coil.mouth)})*vec2(1.,0.);
    vec3 across=normalize((modelMatrix*vec4(-u_.y,u_.x,0.,0.)).xyz),down=normalize((modelMatrix*vec4(u_,0.,0.)).xyz);
    slant=vec2(dot(eye_,across),-dot(eye_,down))/max(.4,dot(eye_,back));
  `,
    {
      ...parent,
      order: 0.5,
      code: 'uniform float place;varying vec2 slant; varying float elevation;' + spiral,
      fragmentCode: 'varying vec2 slant; varying float elevation;' + roomGLSL,
      fragment: /* glsl */ `
      vec2 q=paint.xy;
      float n=paint.z;
      if(n+.7>house.y)discard;
      // Walls of nacre between the rooms, with a gilded edge.
      vec2 px=fwidth(q);
      vec2 rim=min(q,1.-q)*vec2(1.,1.05);
      float wall=.034+.012*bell((q.x-.5)*5.)*step(rim.y,rim.x);
      float d=min(rim.x,rim.y)-wall;
      // The picture lies deep in the room: it slides against the frame.
      vec2 s=(q-.5)*.93+.5;
      vec2 deep=s-slant*.085;
      vec3 c=texture(scenery,clamp(deep,.004,.996)).rgb;
      float on=smoothstep(n-.1,n+.4,house.x),note=beat(int(n)+48);
      vec2 u=s-vec2(sway.x*.001,1.-sway.y*.001);
      u-=slant*.03;
      float time=.58*swift+n;
      u=turn(sway.z*sin(time)*(1.+1.2*note))*u;
      u.y-=.001*sway.w*(sin(time*1.5)+.82*note);
      u.y/=1.+.05*note;
      u+=vec2(sway.x*.001,1.-sway.y*.001);
      vec4 who=texture(lodger,clamp(u,.002,.998))*(pane.w>0.?1.-pivot.w:1.);
      // Its soft shadow on what is behind.
      float shadow=textureLod(lodger,clamp(u+vec2(.02,.018),.002,.998),4.).a;
      c*=1.-.42*shadow*on;
      c=mix(c,who.rgb/max(who.a,.02),who.a);
      float tide=waterline+.014*sin(.51*swift+n*pi)+.02*note;
      float wet=elevation-tide,aa=max(.001,fwidth(elevation));
      float ripple=sin(17.*deep.x+swift+cos(23.*deep.y-.65*swift));
      float line=bell(wet/(.004+aa));
      c*=.38+(.82+.34*note)*on;
      if(pane.w==0.){
        vec3 below=c*vec3(.58,.95,1.17)+vec3(.011,.033,.05)*(.55+.45*ripple);
        c=mix(below,c,smoothstep(-aa,aa,wet));
        c+=vec3(.36,.88,1.)*on*line*(.67-.49*who.a)*min(1.,.024/aa);
      }
      if(pane.w>0.){
        // A window on the open sea.
        vec2 g=(deep-pane.xy)/pane.z;
        float r=length(g);
        if(r<1.01){
          vec2 v_=(gl_FragCoord.xy/frame-pivot.xy)/pivot.z+.5;
          vec3 sea=texture(outside,v_).rgb;
          sea*=1.-.35*smoothstep(.86,1.,r)*(1.-pivot.w);
          float over=who.a;
          c=mix(mix(sea,c,over),c,smoothstep(1.,1.01,r));
        }
      }
      c*=.55+.45*smoothstep(0.,.09,d);
      vec3 nacre=mix(vec3(1.,.86,.68),mix(dye[1],dye[2],.5+.5*sin(n*2.+9.*(q.x+q.y))),.28);
      nacre*=.34+.4*smoothstep(-wall,0.,d)+.3*on*bell(d*60.)+.25*note*on;
      c=mix(nacre*.8,c,smoothstep(-px.x,px.x,d));
      // The edge of the opening is still hot.
      c+=vec3(1.,.7,.35)*exp(-1.6*max(0.,house.y-n-.7))*.7;
      gl_FragColor=vec4(c,1.);
    `,
    },
  );
  mesh.material.uniforms = { ...w.uniforms, ...own };
  return mesh;
}
