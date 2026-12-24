import * as T from 'three';
import { batch, sheet, scatter, additive } from './stage.js';
import { coupe, kinds } from './coupe.js';
import { townGLSL } from './metropolis-town.js';
import { garageGLSL } from './metropolis-fittings.js';

const bridge = 14,
  road = 24,
  // An avenue lane's loop: from inside a house, where nobody sees it turn
  // over, to far beyond what the mist leaves of a lamp.
  loop = 255;
export const deck = { z: 76, y: 2.3 };

// Cars on the causeway in front, and cars in the avenue. place() gives the
// spot and the heading of a car: 1 is to the right, or into the town.
const trafficGLSL = /* glsl */ `
  ${garageGLSL}
  // Which way an avenue car's nose points, set by place().
  vec2 heading;
  uniform float drive;
  uniform float rush; // Seconds the cars are ahead since the light came back
  const float bridge=${bridge}.;
  vec4 place(float car){
    if(car<bridge){
      float lane=mod(car,2.),dir=1.-2.*lane;
      float pace=lane<.5?7.4:6.2;
      float x=mod(car*17.7+salt+dir*pace*(swift+rush),130.)-65.;
      return vec4(x,${deck.y.toFixed(1)}+.03,${deck.z.toFixed(1)}+(lane<.5?1.7:-1.5),dir);
    }
    float k=car-bridge,lane=mod(k,2.),dir=1.-2.*lane;
    float row=floor(k/2.);
    // Those who go our way are a little slower, the others come towards us.
    float step_=${(loop / (road / 2)).toFixed(4)};
    float s=dir>0.?mod(row*step_+7.*(swift+rush),${loop}.):${loop}.-mod(row*step_+5.4*(swift+rush),${loop}.);
    vec4 way=doorway(s,dir,lane<.5?1.72:1.78);
    heading=way.zw*dir;
    return vec4(way.x,.02,way.y,dir);
  }
  // How far the wheels of this car have turned: the road covered over their radius.
  float wheel(float car){
    float lane=mod(car<bridge?car:car-bridge,2.);
    float pace=car<bridge?(lane<.5?7.4:6.2):(lane<.5?7.:5.4);
    return mod(pace*(swift+rush)/(car<bridge?.375:.335),6.2831853);
  }
  // From the coupe, which looks towards -z, into the world.
  vec3 settle(vec3 v,vec4 spot,float car){
    if(car<bridge)v=vec3(-v.z*spot.w,v.y,v.x*spot.w);
    else v.xz=v.x*vec2(-heading.y,heading.x)-v.z*heading;
    return v+spot.xyz;
  }
`;

export function traffic(w) {
  batch(
    w,
    coupe(),
    bridge + road,
    /* glsl */ `
    vec4 spot=place(id);
    kindOf=kind;shell=position;
    rolled=wheel(id);
    vec3 n=normal;
    // Wheels turn, bodies lean a little over the bumps of the road.
    if(kind!=${kinds.rubber}.)p.y+=.012*sin(7.*swift+id*2.);
    if(id<bridge)p*=1.12;
    p=settle(p,spot,id);
    facing=settle(n,vec4(0.,0.,0.,spot.w),id);
    paint=mix(dye[int(mod(id,3.))],vec3(hash21(vec2(id,2.))),.5)*mix(.04,.16,hash21(vec2(id,5.)));
    if(distance(spot.xyz,cameraPosition)<2.6)p=vec3(0.,-50.,0.);
  `,
    {
      code: `${townGLSL}${trafficGLSL}attribute float kind;varying float kindOf,rolled;varying vec3 shell,facing;`,
      fragmentCode: `${townGLSL}varying float kindOf,rolled;varying vec3 shell,facing;`,
      fragment: /* glsl */ `
    int k=int(kindOf+.5);
    vec3 n=normalize(facing),v=normalize(cameraPosition-at);
    if(dot(n,v)<0.)n=-n;
    vec3 r=reflect(-v,n);
    float fresnel=pow(1.-sat(dot(n,v)),4.);
    // The town in the paint: rows of windows, a bright skyline, a pale moon.
    float sky=smoothstep(-.05,.35,r.y);
    float rows=step(.45,fract(r.y*13.))*step(.4,hash21(floor(vec2(r.x*17.+.35*at.x,r.y*13.)+salt)));
    vec3 image=mix(dye[2],dye[0],sat(.5+.6*r.x))*(.2+.9*rows*bell(3.4*(r.y-.22)))+haze(20.)*.7*sky;
    image+=vec3(1.,.72,.42)*.8*bell(9.*(fract(.11*at.x+.09*at.z)-.5))*smoothstep(.4,.9,r.y);
    vec3 c;
    if(k==${kinds.paint}){
      c=paint*(.1+.24*sat(n.y)+.17*sat(n.z))+image*(.2+.75*fresnel)*mix(vec3(1.),paint*1.6,.45);
      c*=.45+.55*smoothstep(.2,.55,shell.y);
      float seam=bell((abs(shell.z)-.42)*60.)*step(shell.y,.86)*step(.9,abs(shell.x));
      c*=1.-.6*seam;
    }else if(k==${kinds.glass}){
      c=vec3(.006,.009,.016)+image*(.32+.9*fresnel);
      c+=vec3(1.,.6,.25)*.035*step(shell.y,.98);
    }else if(k==${kinds.tail}){
      vec2 q=vec2(abs(shell.x),shell.y);
      float bar=smoothstep(.2,.24,q.x)*(1.-smoothstep(.82,.86,q.x))*smoothstep(.66,.69,q.y)*(1.-smoothstep(.79,.82,q.y));
      float slats=.55+.45*step(.25,fract(q.x*14.));
      c=vec3(.012)+vec3(1.,.045,.012)*bar*slats*(2.3+.9*punch.x);
    }else if(k==${kinds.lamp})c=vec3(.3,.31,.34)*(.2+image);
    else if(k==${kinds.plate})c=vec3(.36,.4,.46);
    else{
      // The nose carries the head lamps.
      float nose=smoothstep(-2.24,-2.249,shell.z);
      float lamp=smoothstep(.34,.37,abs(shell.x))*(1.-smoothstep(.68,.71,abs(shell.x)))*smoothstep(.33,.35,shell.y)*(1.-smoothstep(.43,.45,shell.y));
      c=vec3(.006,.007,.01)+image*.04;
      c+=nose*lamp*vec3(1.,.93,.78)*3.2;
      // One hub at each end, and as many turns as the road takes.
      vec2 hub=vec2(shell.z-sign(shell.z)*1.42,shell.y-.335);
      float r_=length(hub),turning=atan(hub.y,hub.x+.0001)-rolled;
      float rim=step(r_,.25)*step(.97,abs(shell.x));
      c+=rim*vec3(.26,.28,.32)*(.3+.7*step(.0,cos(3.*turning)))*step(.06,r_)+rim*vec3(.5)*step(abs(r_-.23),.02);
    }
    gl_FragColor=vec4(mix(c,haze(at.y),veil(at)),1.);
  `,
    },
  );
  // Light that lies on the road before and behind each car.
  sheet(
    w,
    (bridge + road) * 2,
    1,
    1,
    /* glsl */ `
    float car=floor(id/2.),front=mod(id,2.);
    vec4 spot=place(car);
    vec3 v=vec3(position.x*2.5,.05,front>.5?-2.2-3.4*(position.y+.5):2.1+1.7*(position.y+.5));
    p=settle(v*(car<bridge?1.12:1.),spot,car);
    st=vec2(position.x*2.,position.y+.5);
    paint=front>.5?vec3(1.,.86,.62)*.34:vec3(1.,.05,.015)*.42;
    alpha=1.-veil(p);
    if(distance(spot.xyz,cameraPosition)<4.)alpha=0.;
  `,
    {
      code: townGLSL + trafficGLSL,
      material: additive,
      order: 3,
      fragment: 'gl_FragColor=vec4(paint,alpha*bell(st.x*1.7)*sq(1.-st.y)*smoothstep(0.,.12,st.y));',
    },
  );
  // Halos of the lamps, seen when they face us.
  scatter(
    w,
    (bridge + road) * 4,
    /* glsl */ `
    float car=floor(id/4.),front=mod(id,2.),side=mod(floor(id/2.),2.)*2.-1.;
    vec4 spot=place(car);
    vec3 v=front>.5?vec3(.53*side,.39,-2.3):vec3(.55*side,.74,2.2);
    p=settle(v,spot,car);
    vec3 way=settle(vec3(0.,0.,front>.5?-1.:1.),vec4(0.,0.,0.,spot.w),car);
    float d=distance(p,cameraPosition);
    float facing=smoothstep(-.1,.9,dot(way,normalize(cameraPosition-p)));
    size=mix(.34,.8,smoothstep(6.,60.,d))*(front>.5?1.25:1.);
    paint=front>.5?vec3(1.,.88,.68):vec3(1.,.05,.015);
    alpha=facing*(1.-veil(p))*smoothstep(3.,7.,d)*.85;
  `,
    { code: townGLSL + trafficGLSL, order: 6 },
  );
}

// The causeway: a deck on piers, with a railing and lamp posts.
export function causeway(w) {
  batch(
    w,
    new T.BoxGeometry(),
    1 + 2 + 90 + 13 * 3,
    /* glsl */ `
    float z=${deck.z.toFixed(1)},y=${deck.y.toFixed(1)};
    lampAt=0.;
    if(idx==0)p=p*vec3(170.,.55,8.6)+vec3(0.,y-.275,z);
    else if(idx<3)p=p*vec3(170.,.09,.09)+vec3(0.,y+.42+.3*float(idx-1),z-4.1);
    else if(idx<93)p=p*vec3(.07,.8,.07)+vec3((id-47.5)*1.8,y+.35,z-4.1);
    else{
      int kind=(idx-93)%3;
      float x=(floor((id-93.)/3.)-6.)*13.+4.;
      if(kind==0){p=p*vec3(.2,4.6,.2)+vec3(x,y+2.3,z-4.2);lampAt=-1.;}
      else if(kind==1)p=p*vec3(.1,.1,1.5)+vec3(x,y+4.6,z-3.6);
      else{p=p*vec3(.3,.1,.9)+vec3(x,y+4.52,z-3.1);lampAt=1.;}
    }
    facing=normal;
  `,
    {
      code: townGLSL + 'varying vec3 facing;varying float lampAt;',
      fragmentCode: townGLSL + 'varying vec3 facing;varying float lampAt;',
      fragment: /* glsl */ `
    vec3 c=vec3(.008,.009,.016)+haze(6.)*.09*(1.+facing.z);
    if(facing.y>.5&&at.y<${(deck.y + 0.05).toFixed(2)}){
      float z=at.z-${deck.z.toFixed(1)};
      float wet=fbm(at.xz*vec2(.25,1.3)+salt);
      float pool=bell(1.7*(fract((at.x-4.)/13.+.5)-.5)*2.);
      c=vec3(.012,.013,.022)+vec3(1.,.66,.32)*.085*pool*(.5+wet);
      c+=mix(dye[1],dye[0],.4)*.05*smoothstep(.45,.75,wet);
      c+=vec3(.6,.55,.45)*.3*(bell((z-.1)*14.)*step(.45,fract(at.x*.22))+bell((abs(z)-3.5)*16.));
    }
    vec3 warm=vec3(1.,.72,.38);
    // A dark head that shines downwards only.
    c+=max(0.,lampAt)*warm*(2.6*step(facing.y,-.5)+.08);
    // Dark posts that catch their own lamp just under the head, and a foot.
    if(lampAt<-.5){
      float up=sat((at.y-${deck.y.toFixed(1)})/4.6);
      c=vec3(.012,.013,.022)+warm*(.004+.075*pow(up,14.)+.02*bell(up*16.))*(.6+.4*sat(facing.z+abs(facing.x)*.4));
    }
    gl_FragColor=vec4(c,1.);
  `,
    },
  );
}
