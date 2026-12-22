import * as T from 'three';
import { clamp, mix, TAU } from '../random.js';
import { studio, backdrop, sheet, batch, additive } from './stage.js';
import { concourse } from './encounters.js';
import { heavens } from './sky.js';
import { omens } from './dream.js';
import { filmStrip, filmGLSL } from './redshift-film.js';

const ease = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));

// The walls of this tunnel are strips of film. Slowly they go by as pictures,
// each one a little further on than the last. At speed the pictures stand still
// beside us and what is on them starts to run, as in a tunnel of the subway.
export function redshift(models, seed) {
  const w = studio(models, seed, 'redshift', { bloom: 0.161 });
  const passage = concourse(w.design);
  if (passage.hall === 2) w.palette([0x13efc9, 0x384597, 0xffc655], [0xf6bb42, 0x6d145b, 0x5ceafa]);
  else if (passage.hall === 1) w.palette([0xc6efff, 0x6552c8, 0xff8d55], [0x85fcfc, 0x16499a, 0xf7b04c]);
  else
    w.palette([0x34e5ff, 0x4522c2, 0xff5341], [0x87ffd9, 0x1126ba, 0xff9c15], [0x329bff, 0xdb1a7a, 0xffd66e]);
  const { hall, side, fold, twist, tilt, speed } = passage;
  w.uniforms.passage = { value: new T.Vector4(hall, fold, twist * side, speed) };
  w.uniforms.outlook = { value: new T.Vector2(side, tilt) };
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const omen = omens(w, { rest: 40, first: 13, rise: 1.6, hold: 9, fall: 2 });
  const ride = travel(w, still);
  filmStrip(w);
  backdrop(
    w,
    `${heavens}
    uniform vec4 passage;
    uniform vec2 outlook;
    vec3 sky(vec3 ray,vec2 xy){
      float r=length(ray.xy);
      vec3 c=heavens(ray)+dye[1]*.33*bell(12.*r)+dye[0]*.19*bell(43.*r);
      if(passage.x!=1.)return c*.5;
      // An orbit seen through successive windows. The view belongs
      // to the sky so the horizon cannot rotate with the carriage.
      vec2 uv=ray.xy/max(.31,-ray.z);
      vec2 center=vec2(outlook.x*(1.16+.21*sin(.14*swift)),outlook.y+.23*cos(.17*swift));
      vec2 q=turn(.28*outlook.x+.26*outlook.y)*(uv-center)/.83;
      float d=length(q);
      float air=bell(8.*(d-1.));
      c+=mix(dye[0],dye[1],.31)*air*.63;
      if(d<1.){
        vec3 n=vec3(q,sqrt(max(0.,1.-d*d)));
        vec2 p=q+vec2(.12*swift,.17*n.z);
        float gas=fbm(p*vec2(4.2,12.));
        float bands=.5+.5*cos(23.*p.y+2.75*gas+.61*n.x);
        float day=sat(dot(n,normalize(vec3(-.73*outlook.x,.67,-.24))));
        vec3 land=mix(dye[1]*.39,dye[2],sat(.96*gas+.34*bands));
        c=mix(vec3(.006,.011,.039),land,.096+.88*day)+.43*air*dye[0];
      }
      float satellite=length(uv+center*.67)-.133;
      c+=dye[2]*.59*bell(61.*satellite);
      if(satellite<0.) c=mix(c,vec3(.012,.008,.031),smoothstep(.0,.009,-satellite));
      return c;
    }`,
  );
  // Twelve faces run on separate bands. The center of the passage
  // follows a smooth rail and the carriage leans into each turn.
  const rail = /* glsl */ `
    uniform vec4 passage,ride;
    vec3 route(float z,float facet,float radius,float side){
      float a=(facet+.5)*tau/12.+passage.z*sin(z*.058+swift*.18)+.2*lens.w+.037*wash.y+.024*tideOut.y+.029*lean.z;
      a+=passage.y*2.33*sin(.097*z+.29*swift);
      // A concertina motion down the tunnel. Sample by depth so
      // adjacent faces still share both corners.
      vec3 foldWave=chordAt((3.-z)*.016,.089*z);
      a+=.032*foldWave.y+.026*strain().y*sin(.29*z+.73*swift);
      radius+=-.16*foldWave.x+.047*mass.x*sin(.37*z+2.14*swift)+.094*wash.z;
      vec2 center=vec2(1.3*sin(z*.064+.41*swift),.86*cos(z*.076+.31*swift));
      // Interpolate between the two radii at shared corners. All
      // twelve faces meet even when alternate vertices fold inward.
      float fold=(passage.y+.024*foldWave.z)*cos(facet*pi);
      vec2 pos=turn(a)*vec2(1.-fold*side,(side-fold)*.26794919)*radius;
      return vec3(pos+center,z);
    }
  `;
  sheet(
    w,
    12,
    4,
    152,
    /* glsl */ `
    p=route(7.-st.y*123.,id,4.9,2.*st.x-1.);
    paint=mix(dye[0],dye[2],smoothstep(-.08,.08,C.x+A.z+.44*movement.z));
    alpha=lightBand(idx);
    // Birds overhead, fish below and hares on both sides, all of them upright.
    float place=(id+.5)*tau/12.;
    lane=vec4(sin(place)>.6?1.:sin(place)<-.6?2.:0.,cos(place)>0.?1.:-1.,fract(id*.618),0.);
  `,
    {
      code: rail + 'varying vec4 lane;',
      fragmentCode: rail + filmGLSL + walls,
      material: { transparent: hall === 1, side: T.DoubleSide },
      order: -1,
      fragment: 'gl_FragColor=wall();',
    },
  );
  batch(
    w,
    new T.BoxGeometry(),
    12 * 23 * 2,
    /* glsl */ `
    int face=(idx/2)%12;
    int kind=idx%2;
    float f=float(face), ring=float(idx/24);
    float z=5.-mod(ring*5.-ride.x,115.);
    float strength=beat(face);
    vec3 q=position;
    float r=kind==0?4.74+q.y*.4:4.5+q.y*.05;
    // At speed the ribs are a blur. They sink into the wall and leave the film.
    r+=.55*ride.z;
    q.z*=1.-ride.z;
    r-=.05*strength+.036*mass[face%3]+.04*movement.x;
    p=ride.z>.86?vec3(0.,0.,99.):route(z+q.z*(kind==0?.5:.15),f,r,2.02*q.x);
    vec3 hue=mix(dye[0],dye[2],smoothstep(-.43,.53,A.x+.71*D.z+.43*movement.z));
    float d=smoothstep(14.,106.,-p.z);
    float hot=.394*strength+.391*crest(f/12.)+.49*glintHit[face%3]+.073*punch.y;
    paint=mix(vec3(.024,.046,.081)*(.88+.39*normal.z),hue*(.6+.5*F.y)*shimmer(hot),float(kind));
    if(passage.x==1.)paint*=mix(1.26,.82,float(kind));
    paint=mix(paint,dye[1]*.14,d);
    alpha=float(kind);
  `,
    {
      code: rail,
      fragment: `
    float rim=min(min(st.x,1.-st.x),min(st.y,1.-st.y));
    gl_FragColor=vec4(max(paint,vec3(0.))+vec3(.093,.156,.29)*bell(rim*35.)*(1.-alpha),1.);
  `,
    },
  );
  // Widen distant trails in proportion to their depth and conserve
  // their energy. A subpixel ribbon otherwise vanishes for a whole
  // frame each time its center falls between two pixel centers.
  w.uniforms.railHeight = { value: 720 };
  const trails = sheet(
    w,
    1700,
    1,
    4,
    /* glsl */ `
    float z=5.-mod(120.*fract(id*.3821)-ride.x*1.31,120.);
    float k=fract(id*.1637);
    float dist=3.1+1.1*k+.27*E.y;
    float taper=.012*(.16+st.y)*(.92+.27*D.w);
    float a=mod(id,12.)+.43*C.y+.15*B.x;
    float atZ=z+(st.y-1.)*(1.+.8*A.z+1.1*mass.x)*(1.+9.*ride.z);
    float width=max(taper*1.78,21.*max(1.,-atZ+.6)/(dist*railHeight*projectionMatrix[1][1]));
    p=route(atZ,a,dist,(st.x-.5)*width);
    // Light that comes towards us is blue, light that falls behind is red.
    paint=mix(dye[0],dye[2],sat(.52+.73*B.y+.31*F.w));
    paint=mix(paint,atZ<-9.?vec3(.35,.6,1.3):vec3(1.3,.42,.22),.55*ride.y);
    alpha=(.5+.61*lightBand(idx)+.21*glintHit.z)*st.y*smoothstep(-87.,-22.,z)*taper/width;
    alpha*=1.-.5*ride.y;
  `,
    {
      code: rail + 'uniform float railHeight;',
      material: additive,
      fragment: `
      float kernel=(1.-smoothstep(.04,.5,abs(st.x-.5)))*1.85;
      gl_FragColor=vec4(paint,kernel*alpha);`,
    },
  );
  escape(w, rail, side, hall, still);
  trails.onBeforeRender = (renderer) => {
    w.uniforms.railHeight.value = (renderer.getRenderTarget() || renderer.domElement).height;
  };
  w.updates.push((_, fraction) => {
    const v = w.movement.pose;
    const look = side * ride(fraction);
    const x = 1.3 * Math.sin(0.41 * w.time),
      y = 0.86 * Math.cos(0.31 * w.time);
    const eye = [x + 0.5 * v[4] - 1.7 * look, y + 0.4 * v[5], 0.6];
    // Ahead the rail bends away. Beside us the film is square to the eye.
    const yaw = 1.12 * look;
    const ahead = [
      1.3 * Math.sin(0.41 * w.time - 0.77) - eye[0],
      0.86 * Math.cos(0.31 * w.time - 0.92) - eye[1],
      -12.6,
    ];
    const turned = 12.6 * Math.sin(yaw) + ahead[0] * Math.cos(yaw);
    w.view(
      eye,
      [
        eye[0] + turned,
        eye[1] + ahead[1] * (1 - Math.abs(look)),
        eye[2] - 12.6 * Math.cos(yaw) + ahead[0] * Math.sin(yaw) * 0.3,
      ],
      mix(73 + 6 * v[6], 62, Math.abs(look)),
      1.01,
    );
    // Gravity follows the hare once round the tunnel.
    const age = omen.value.y;
    if (age > 0 && !still) {
      w.camera.rotateZ(-side * TAU * ease((age - 1.4) / 9));
      w.camera.updateMatrixWorld();
    }
  });
  return w;
}

// Slow, then fast enough for the film to run, then slow again. A strong beat in
// a slow stretch opens the throttle early.
// ride = (distance, how far the film has come alive, blur, time on the film)
function travel(w, still) {
  const uniformRide = (w.uniforms.ride = { value: new T.Vector4() });
  const slow = still ? 1.2 : 3,
    fast = still ? 9 : 44;
  let speed = slow,
    way = 40 * w.rng(),
    clock = 0,
    age = 0,
    running = false,
    span = 6.5,
    look = 0,
    alive = 0,
    bed = 0;
  const last = { way, clock, look, alive };
  w.simulations.push((dt) => {
    Object.assign(last, { way, clock, look, alive });
    const { punch } = w.meter.response,
      hit = 0.6 * punch[0] + 0.4 * punch[3];
    bed += (hit - bed) * -Math.expm1(-1.5 * dt);
    age += dt;
    if (age > span || (!running && age > 4.5 && hit - bed > 0.3)) {
      running = !running;
      age = 0;
      span = running ? 13 + 4 * w.rng() : 7.5 + 3 * w.rng();
    }
    const show = w.uniforms.omen.value.x > 0;
    const goal = running || show ? fast : slow * (1 + 0.6 * w.meter.drive);
    speed += (goal - speed) * -Math.expm1(-dt * (goal > speed ? 0.75 : 1.1));
    way += speed * dt;
    clock += dt * (0.95 + 0.5 * w.meter.drive);
    alive = ease((speed / fast - 0.22) / 0.4);
    const aim = show ? 0 : alive * (still ? 0.5 : 1);
    look += (aim - look) * -Math.expm1(-dt * (show ? 2.2 : 0.95));
  });
  return (fraction) => {
    const at = (key, now) => mix(last[key], now, fraction);
    const on = at('alive', alive);
    uniformRide.value.set(at('way', way), on, on, at('clock', clock));
    return at('look', look);
  };
}

const walls = /* glsl */ `
varying vec4 lane;
uniform vec4 omen;
const vec2 panel=vec2(5.,2.63);
float pane(float u,float x){
  vec2 k=abs((vec2(fract(u/5.),x)-.5)*panel)-vec2(2.13,.97);
  return length(max(k,0.))+min(max(k.x,k.y),0.)-.16;
}
// One picture at u along the wall: distances to the outline, the trunk, the eye.
vec3 shot(float u,float phase){
  vec2 q=vec2(fract(u/5.)-.5,(st.x-.5)*lane.y)*panel*.575;
  return frameAt(lane.x,phase,q);
}
// The same a little higher up. The difference tells how the back faces the light.
float above(float u,float phase){
  vec2 q=vec2(fract(u/5.)-.5,(st.x-.5)*lane.y)*panel*.575+vec2(-.012,.03);
  return frameAt(lane.x,phase,q).x;
}
vec4 wall(){
  float u=-at.z,passing=u+ride.x,beside=u-.35*ride.w;
  float fwU=fwidth(u),fw=clamp(max(fwU,fwidth(st.x)*2.63),.004,.2);
  float live=ride.y,smear=2.6*live;
  // The frame of a window: it streaks past, or stands still with its picture.
  float edgeA=0.,inkA=0.;
  vec3 now=vec3(9.);
  float up=0.;
  if(live<1.){
    for(int i=0;i<4;i++){
      float v=passing+smear*(float(i)*.25);
      edgeA+=.25*smoothstep(-fw,fw,pane(v,st.x));
      vec3 d=shot(v,floor(v/5.)/16.);
      inkA+=.25*smoothstep(fw*.6,-fw*.6,d.x);
      if(i==0){now=d;up=above(v,floor(v/5.)/16.)-d.x;}
    }
  }
  float edge=edgeA,ink=inkA;
  if(live>0.){
    float rate=lane.x==0.?1.:lane.x==1.?.62:.7;
    vec3 d=shot(beside,ride.w*rate+floor(beside/5.)/16.+lane.z);
    edge=mix(edge,smoothstep(-fw,fw,pane(beside,st.x)),live);
    ink=mix(ink,smoothstep(fw*.6,-fw*.6,d.x),live);
    if(live>.5){now=d;up=above(beside,ride.w*rate+floor(beside/5.)/16.+lane.z)-d.x;}
  }
  float shown=lane.x==0.?1.-smoothstep(0.,.35,omen.x):1.-.7*omen.x;
  ink*=shown;
  float x=mix(fract(passing/5.),fract(beside/5.),live)-.5;
  float y=(st.x-.5)*lane.y*2.;
  float hit=lightBand(int(lane.z*11.99));
  // Behind the figure: a low sun over hills, clouds, or light through water.
  vec3 deep=dye[1]*.42,warm=mix(paint,dye[2],passage.x==2.?.12:.35);
  float scroll=mix(passing,beside+ride.x*.11,live);
  float level=y;
  vec3 back;
  float sun=length(vec2(x*5.-.9,(y-.28)*1.31))-.44;
  if(lane.x==0.){
    back=mix(warm,deep,smoothstep(-.75,.85,level));
    back+=dye[2]*(.55*smoothstep(fw,-fw,sun)+.3*exp(-2.4*max(0.,sun)));
    float hill=-.42+.34*noise(vec2(scroll*.55,3.))-.1*noise(vec2(scroll*2.3,9.));
    back=mix(back,mix(deep,warm,.34),smoothstep(-.02,.02,hill-y));
    back=mix(back,deep*.3,smoothstep(-.02,.02,-.62+.05*noise(vec2(scroll*4.,1.))-y));
  }else if(lane.x==1.){
    float cloud=noise(vec2(scroll*.5+2.,y*5.))*.6+.4*noise(vec2(scroll*1.3,y*13.));
    back=mix(deep*.8,warm,.25+.5*smoothstep(.45,.8,cloud));
    back+=dye[2]*.28*exp(-2.6*max(0.,sun));
  }else{
    float ripple=sin(scroll*2.1+3.*noise(vec2(scroll*.7,y*2.+.3*clock)))+sin(y*9.-scroll*1.4+clock);
    back=mix(deep*.6,warm*.75,smoothstep(-1.1,1.,y+.22*ripple));
    back+=dye[2]*.3*pow(sat(.5+.25*ripple),6.)*(.6+.4*y);
  }
  back*=.62+.55*hit+.5*alpha;
  // Shadow play, glass or gold, depending on the hall.
  float rim=bell((now.x+.006)/max(.007,fw*.5))*ink*min(1.,.024/fw);
  float round_=.35*smoothstep(.0,-.15,now.y)+.75*sat(.42+up*17.);
  // Fur, quills or scales, only where they can be seen.
  vec2 skin=vec2(fract((live>.5?beside:passing)/5.)*5.,(st.x-.5)*lane.y*2.63);
  float mark=lane.x==0.?noise(skin*vec2(9.,34.)+3.*noise(skin*4.)):lane.x==1.?.5+.5*sin(skin.x*46.+skin.y*22.):
    smoothstep(.2,.55,abs(fract(skin.y*7.+.5*floor(mod(skin.x*7.,2.)))-.5)+abs(fract(skin.x*7.)-.5));
  round_*=1.+(mark-.5)*.42*smoothstep(.07,.02,fw);
  float eyeDot=smoothstep(fw*.5,-fw*.5,now.z);
  vec3 figure=vec3(.004,.006,.016)+warm*.13*round_*round_;
  float cover=1.;
  if(passage.x==1.){
    cover=.2+.24*smoothstep(.6,-.8,level);
    figure=mix(dye[1]*.55,mix(dye[0],vec3(1.),.45),round_)*(.9+.3*hit);
  }else if(passage.x==2.){
    back=back*.32+paint*.05;
    figure=mix(dye[2]*dye[2]*.16,dye[2]*1.05,sat(round_))*(.85+.4*hit)+vec3(1.,.95,.8)*.5*pow(sat(round_),5.);
  }
  vec3 light=mix(back,figure*(1.-.9*eyeDot),ink)+(passage.x==0.?warm:dye[2])*rim*.6*shown;
  // The frame itself is dark metal with one bright inlay along the wall.
  float side=abs(st.x-.5);
  float dash=smoothstep(.1,.16,fract(passing/5.))*(1.-smoothstep(.84,.9,fract(passing/5.)));
  float strip=bell((side-.478)/max(.007,fwidth(st.x)))*.007/max(.007,fwidth(st.x));
  vec3 metal=vec3(.012,.02,.043)*(1.2+.5*cos(st.x*8.))+paint*strip*mix(.3+.7*dash,.8,live)*(1.+.8*hit);
  float inner=mix(pane(passing,st.x),pane(beside,st.x),step(.5,live));
  metal+=paint*(.3+.5*hit)*bell((inner-.03)/max(.018,fw))*(1.-live*.4);
  vec3 c=mix(light,metal,edge);
  float coverage=mix(mix(cover,1.,ink),1.,edge);
  // The speed of light is not far away: blue in front of us, red behind.
  vec3 ray=normalize(at-cameraPosition);
  float ahead=clamp(-ray.z*1.2-.1,-1.,1.);
  vec3 tint=ahead>0.?vec3(.62,.9,1.55):vec3(1.6,.72,.5);
  c*=mix(vec3(1.),tint,live*.65*abs(ahead));
  c*=1.-.45*omen.x;
  return vec4(mix(c*(.8+.4*alpha),dye[1]*.22,smoothstep(22.,108.,-at.z)),coverage);
}
`;

// At the peak a hare leaves its pictures. It peels off the wall, runs ahead of us
// round the inside of the tunnel, floor, wall and ceiling, and what is under its
// feet is down. Then it is gone into the distance, late as ever.
function escape(w, rail, side, hall, still) {
  const ground = hall === 2 ? '4.05' : '4.55';
  sheet(
    w,
    5,
    28,
    10,
    /* glsl */ `
    if(omen.x<=0.){p=vec3(0.,0.,99.);alpha=0.;}
    else{
      float ghost=4.-id;
      float t=max(0.,omen.y-.2*ghost),way=${side.toFixed(1)};
      float e=smoothstep(.2,1.7,t)*(1.-smoothstep(9.6,10.7,t));
      float gone=max(0.,t-9.9);
      float z=mix(-2.6,-7.4,smoothstep(0.,2.4,t))-9.*gone*gone;
      float angle=(way>0.?0.:pi)+way*${still ? '.3' : '1.02'}*max(0.,t-.7);
      phase=1.22*t;
      vec2 q=(st-.5)*vec2(2.56,1.28)*2.6;
      float up=q.y+1.3;
      // Off the ground between two strides.
      up+=.34*e*max(0.,sin(tau*(phase+.3)));
      float r=${ground}-up*e;
      float a=angle+way*(q.x*e/(${ground}-1.)+(1.-e)*(up-1.3)/${ground});
      vec2 mid=vec2(1.3*sin(z*.064+.41*swift),.86*cos(z*.076+.31*swift));
      p=vec3(mid+vec2(cos(a),sin(a))*r,z-q.x*(1.-e));
      alpha=omen.x*(ghost==0.?1.:.6*pow(.72,ghost))*(1.-smoothstep(1.4,2.2,gone));
      paint=ghost==0.?vec3(1.,.97,.9):mix(vec3(.4,.7,1.3),vec3(1.4,.35,.2),ghost*.25);
      body=ghost==0.?1.:0.;
    }
  `,
    {
      code: rail + 'uniform vec4 omen;varying float phase,body;',
      fragmentCode: filmGLSL + 'varying float phase,body;',
      order: 9,
      material: { transparent: true, depthWrite: false },
      fragment: /* glsl */ `
      vec3 d=frameAt(0.,phase,(st-.5)*vec2(2.56,1.28));
      float fw=max(.004,fwidth(d.x)*.8);
      float ink=smoothstep(fw,-fw,d.x);
      float halo=exp(-max(0.,d.x)*26.)*.4*smoothstep(.155,.09,d.x);
      float lit=sat(.4+17.*(frameAt(0.,phase,(st-.5)*vec2(2.56,1.28)+vec2(-.012,.03)).x-d.x));
      float round_=(.4*smoothstep(.02,-.16,d.y)+.56*lit)*(.86+.28*noise((st-.5)*vec2(34.,60.)));
      vec3 coat=mix(dye[2],vec3(1.,.78,.42),.4);
      vec3 fur=mix(coat*coat*.2,coat,sat(round_))+vec3(1.,.95,.85)*.3*pow(sat(round_),4.);
      fur+=dye[2]*.5*bell((d.x+.006)/.008);
      fur*=1.-.95*smoothstep(fw,-fw,d.z)*body;
      vec3 c=mix(mix(paint,coat,body),mix(paint,fur,body),ink);
      gl_FragColor=vec4(c*(.9+.2*mass.x),alpha*mix(.16*ink+bell((d.x+.004)/max(.006,fw)),max(ink,halo*(1.-ink)),body));
    `,
    },
  );
}
