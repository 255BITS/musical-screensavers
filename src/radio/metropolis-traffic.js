import * as T from 'three';
import { batch, sheet, scatter, additive } from './stage.js';
import { carGLSL, sedan } from './metropolis-car.js';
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
  // From the car, which looks towards -z, into the world.
  vec3 settle(vec3 v,vec4 spot,float car){
    if(car<bridge)v=vec3(-v.z*spot.w,v.y,v.x*spot.w);
    else v.xz=v.x*vec2(-heading.y,heading.x)-v.z*heading;
    return v+spot.xyz;
  }
`;

export function traffic(w) {
  batch(
    w,
    sedan(),
    bridge + road,
    /* glsl */ `
    vec4 spot=place(id);
    kindOf=kind;shell=position;
    rolled=wheel(id);
    vec3 n=normal;
    // Heavy bodies: they sink and rise slowly, the wheels stay on the road.
    if(kind<3.5)p.y+=.01*sin(2.1*swift+id*2.)-.004*p.z*sin(1.3*swift+id);
    if(id<bridge)p*=1.12;
    p=settle(p,spot,id);
    facing=settle(n,vec4(0.,0.,0.,spot.w),id);
    // Nearly black: oxblood, petrol, bare iron.
    paint=mix(vec3(.05),dye[int(mod(id,3.))],.45+.3*hash21(vec2(id,2.)))*mix(.05,.16,hash21(vec2(id,5.)));
    if(distance(spot.xyz,cameraPosition)<3.)p=vec3(0.,-50.,0.);
  `,
    {
      code: `${townGLSL}${trafficGLSL}attribute float kind;varying float kindOf,rolled;varying vec3 shell,facing;`,
      fragmentCode: `${townGLSL}varying float kindOf,rolled;varying vec3 shell,facing;${carGLSL}`,
      fragment: /* glsl */ `
    vec3 c=bodywork(normalize(facing),normalize(cameraPosition-at),paint,rolled);
    gl_FragColor=vec4(mix(c,haze(at.y),veil(at)),1.);
  `,
    },
  );
  // The road under a car is dark, and as heavy as the car.
  sheet(
    w,
    bridge + road,
    1,
    1,
    /* glsl */ `
    vec4 spot=place(id);
    p=settle(vec3(position.x*2.9,.03,position.y*6.4)*(id<bridge?1.12:1.),spot,id);
    st=position.xy*2.;
    alpha=distance(spot.xyz,cameraPosition)<3.?0.:.94*(1.-veil(p));
  `,
    {
      code: townGLSL + trafficGLSL,
      material: { transparent: true, depthWrite: false },
      order: 2,
      fragment: `
    vec2 q=smoothstep(vec2(1.),vec2(.55,.76),abs(st));
    gl_FragColor=vec4(vec3(.002),alpha*q.x*q.y);`,
    },
  );
  // Light on the wet road before and behind each car. The asphalt breaks it up.
  sheet(
    w,
    (bridge + road) * 2,
    1,
    1,
    /* glsl */ `
    float car=floor(id/2.),front=mod(id,2.);
    vec4 spot=place(car);
    vec3 v=vec3(position.x*(front>.5?3.4:3.8),.05,front>.5?-2.5-6.2*(position.y+.5):2.45+4.2*(position.y+.5));
    p=settle(v*(car<bridge?1.12:1.),spot,car);
    st=vec2(position.x*2.,position.y+.5);
    paint=front>.5?vec3(.86,.9,1.)*.3:vec3(1.,.035,.012)*.62;
    alpha=1.-veil(p);
    if(distance(spot.xyz,cameraPosition)<4.)alpha=0.;
  `,
    {
      code: townGLSL + trafficGLSL,
      material: additive,
      order: 3,
      fragment: `
    float wet=.25+1.5*smoothstep(.25,.75,fbm(at.xz*vec2(1.1,2.3)+salt));
    float edge=smoothstep(1.,.35,abs(st.x)/(.55+.45*st.y));
    gl_FragColor=vec4(paint,alpha*edge*wet*(.75*exp(-5.*st.y)+.35*sq(1.-st.y))*smoothstep(1.,.8,st.y)*smoothstep(0.,.03,st.y));`,
    },
  );
  // Spray that hangs behind the wheels and takes the colour of the lamps.
  scatter(
    w,
    (bridge + road) * 3,
    /* glsl */ `
    float car=floor(id/3.),k=mod(id,3.);
    vec4 spot=place(car);
    float age=fract(.55*swift+k/3.+.37*car);
    p=settle(vec3(.5*sin(3.*id),.22+.45*age,2.5+4.2*age)*(car<bridge?1.12:1.),spot,car);
    float d=distance(p,cameraPosition);
    size=.5+1.1*age;
    shape=vec2(1.35,.62);
    paint=vec3(1.,.075,.04)*exp(-2.2*age)+vec3(.12,.1,.1);
    alpha=.15*smoothstep(0.,.15,age)*sq(1.-age)*(1.-veil(p))*smoothstep(4.,9.,d);
  `,
    {
      code: townGLSL + trafficGLSL,
      order: 5,
      fragment: 'float r2=dot(st,st);gl_FragColor=vec4(paint,alpha*exp(-3.2*r2)*smoothstep(1.,.6,r2));',
    },
  );
  // Halos of the lamps, seen when they face us.
  scatter(
    w,
    (bridge + road) * 4,
    /* glsl */ `
    float car=floor(id/4.),front=mod(id,2.),side=mod(floor(id/2.),2.)*2.-1.;
    vec4 spot=place(car);
    vec3 v=(front>.5?vec3(.55*side,.4,-2.66):vec3(.6*side,.7,2.66))*(car<bridge?1.12:1.);
    p=settle(v,spot,car);
    vec3 way=settle(vec3(0.,0.,front>.5?-1.:1.),vec4(0.,0.,0.,spot.w),car);
    float d=distance(p,cameraPosition);
    float facing=smoothstep(-.1,.9,dot(way,normalize(cameraPosition-p)));
    size=mix(.3,.8,smoothstep(6.,60.,d))*(front>.5?1.25:1.);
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
