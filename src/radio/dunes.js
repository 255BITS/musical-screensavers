import * as T from 'three';
import { Parts, brass, lit, RIGHT } from '../craft.js';
import { uniform } from '../world.js';
import { clamp, mix, smooth, TAU } from '../random.js';
import { studio, backdrop, scatter, sheet, batch, linePerch } from './stage.js';
import { omens } from './dream.js';
import { caravan, altitude } from './encounters.js';
import { camel } from './camel.js';
import { city, cityGLSL } from './dunes-city.js';

// The path of the camels, and the lake of hot air behind it.
const lane = -8,
  shore = -56;

const sky = /* glsl */ `
uniform vec4 flight;   // hour, side, weave, height
uniform vec4 scene;    // seen from above, mirage, how far the caravan is, sung
const float LANE=${lane.toFixed(1)},SHORE=${shore.toFixed(1)};
bool night(){return flight.x==1.;}
bool dusk(){return flight.x==2.;}
vec3 mistColor(){return night()?vec3(.10,.115,.27):dusk()?vec3(1.02,.3,.13):vec3(.92,.56,.31);}
// Where the light comes from. Low, and across the path, so that a shadow
// stands on the sand like a picture of what throws it.
// It sinks while one looks from above, and the shadows grow.
vec3 sunward(){return normalize(vec3(-.16*flight.y,mix(.6,.47,scene.x),-.785));}
vec2 discPlace(){return vec2(-flight.y*.356,.172+.09*flight.w);}
vec3 airAt(vec2 uv){
  float h=max(uv.y,0.);
  vec3 low=mistColor();
  vec3 mid=night()?vec3(.03,.036,.13):dusk()?vec3(.42,.06,.15):vec3(.2,.4,.5);
  vec3 top=night()?vec3(.002,.004,.027):dusk()?vec3(.045,.012,.12):vec3(.035,.24,.42);
  vec3 c=mix(low,mid,smoothstep(0.,night()||dusk()?.27:.2,h));
  c=mix(c,top,smoothstep(.16,.68,h));
  float d=length((uv-discPlace())*vec2(1.,1.15));
  return c+(night()?vec3(.05,.07,.15):dusk()?vec3(.95,.42,.12):vec3(.8,.5,.22))*exp(-5.*d)*.5;
}
`;

const sand = /* glsl */ `
float elevation(vec2 x){
  vec2 q=x*vec2(.29,.45);
  vec4 wind=fieldAt(neuralA,field1,16,q*.34+vec2(swift*.02,0.));
  float t=q.y+sin(q.x+.44*sin(q.y*.68)+.083*strain().x*wind.x)+.72*sin(q.x*.49+q.y*.39)+.27*wind.y+.1*wash.y;
  t+=.42*sin(t);
  // The crest is a little round. A sharp one shows the teeth of the mesh.
  float slip=1.-sqrt(max(0.,1.-.965*cos(t)));
  float h=(1.62+.1*mass.x)*slip+.42*sin(q.y+.77*q.x)+.36*wind.z+.6*sin(.58*q.x-q.y*.43);
  // A plain behind the first dunes, and an easy way for the camels.
  h=mix(h,.12*slip+.25,smoothstep(-13.5,-23.,x.y));
  // From above it is wide enough for the shadows too, or they would be bent.
  float way=smoothstep(8.4+1.6*scene.x,4.4+2.*scene.x,abs(x.y-LANE+.7-2.8*scene.x));
  return mix(h,.55+.34*sin(.17*x.x+.6)+.12*wind.z+.05*(x.y-LANE),way);
}
vec3 slope(vec2 x,float e){
  return normalize(vec3(elevation(x-vec2(e,0.))-elevation(x+vec2(e,0.)),2.*e,elevation(x-vec2(0.,e))-elevation(x+vec2(0.,e))));
}
`;

// The ground, in the sun or in a shadow. One function, so that a shadow is
// the same sand without the light.
const ground = /* glsl */ `
// Sand on a plate that sings: it gathers where the plate is still.
float plate(vec2 q,vec2 mode){
  q*=pi;
  return cos(mode.x*q.x)*cos(mode.y*q.y)-cos(mode.y*q.x)*cos(mode.x*q.y);
}
uniform vec4 modes;
uniform float tuned;
float ripple(vec2 x,float px){
  float bend=2.6*noise(x*.55)+1.4*noise(x*1.7+4.);
  float wind=sin(7.2*x.y+2.7*x.x+bend)*(1.-smoothstep(.12,.5,px));
  float fine=sin(17.*x.y+5.*x.x+2.*bend)*.35*(1.-smoothstep(.05,.2,px));
  float song=scene.w;
  if(song<=0.)return wind+fine;
  vec2 q=(x-vec2(scene.z,LANE+1.4))/11.;
  float f=mix(plate(q,modes.xy),plate(q,modes.zw),tuned);
  float still=exp(-sq(f*3.4));
  // Not where the camels and their shadows walk.
  float clear_=smoothstep(1.2,4.,abs(x.y-LANE-2.2));
  return mix(wind+fine,3.1*still+.6*wind+.5*fine-.4,song*clear_*smoothstep(1.7,1.1,length(q)));
}
vec3 sandColor(vec3 at,vec3 n,float open){
  vec2 x=at.xz;
  float px=max(length(fwidth(x)),.002);
  vec3 sun=sunward();
  float relief=ripple(x,px)-ripple(x-sun.xz*.09,px);
  float d=dot(n,sun)+(.085+.07*scene.x)*relief;
  float day=smoothstep(.12,.62,d)*open;
  // No dune may put its shadow over those of the camels.
  day=max(day,open*(.86+.16*relief)*scene.x*smoothstep(7.5,5.5,abs(x.y-LANE-2.)));
  vec3 shade=night()?vec3(.017,.022,.075):dusk()?vec3(.15,.035,.105):vec3(.2,.066,.075);
  vec3 bright=night()?vec3(.135,.22,.42):dusk()?vec3(1.12,.34,.12):vec3(1.02,.45,.155);
  vec3 c=mix(shade*(.8+.35*n.y),bright*(.62+.55*sat(d)),day);
  // From above, low light rakes over the sand: gold where the caravan is, and
  // dark round it like the edge of a stage.
  if(scene.x>0.){
    vec2 q=(x-vec2(scene.z,LANE+2.))/vec2(16.,9.);
    float pool=exp(-.8*dot(q,q));
    vec3 warm=night()?vec3(.3,.5,.95):dusk()?vec3(1.5,.62,.2):vec3(1.4,.82,.36);
    vec3 deep=night()?vec3(.008,.012,.05):dusk()?vec3(.09,.016,.09):vec3(.16,.045,.1);
    vec3 low=mix(deep,warm*(.3+.75*pool),day);
    low+=warm*.25*day*smoothstep(.2,1.6,relief)*pool;
    c=mix(c,low,.85*scene.x);
  }
  // Light from the sky fills the lee side.
  c+=(night()?vec3(.01,.015,.05):dusk()?vec3(.05,.012,.05):vec3(.03,.045,.06))*(1.-day)*sat(n.y);
  float dust=hash21(floor(x*70.));
  c*=.95+.1*mix(dust,.5,smoothstep(.01,.03,px));
  c+=bright*step(.988,dust)*(.35+1.6*punch.z)*day*(1.-smoothstep(.008,.022,px));
  // Prints of the caravan.
  float side=abs(x.y-LANE);
  float print1=smoothstep(.09,.05,length(vec2(fract(x.x*1.6+.5*step(x.y,LANE))-.5,(side-.2)*1.6)*vec2(.62,1.)));
  c*=1.-.35*print1*(1.-smoothstep(.02,.07,px));
  return c;
}
vec3 misted(vec3 c,vec3 at){
  float away=length(cameraPosition-at);
  return mix(c,mistColor(),(1.-scene.x)*smoothstep(15.,78.,away)*.9);
}
`;

export function dunes(models, seed) {
  const w = studio(models, seed, 'dunes', {
    bloom: 0.085,
    sky: 0xfdb678,
    fill: 0x692a23,
    fog: 0xffb95e,
    fade: [9, 26],
    light: 0xffbd65,
    dir: [-0.8, 0.41, -0.46],
  });
  const plan = caravan(w.design);
  const u = w.uniforms;
  Object.assign(u, {
    flight: uniform(new T.Vector4(plan.hour, plan.side, plan.weave, plan.rise)),
    scene: uniform(new T.Vector4()),
    modes: uniform(new T.Vector4(2, 3, 1, 4)),
    tuned: uniform(0),
    town: uniform(city(seed, plan.side)),
  });
  const { dispose } = w;
  w.dispose = () => {
    u.town.value.dispose();
    dispose?.call(w);
  };
  w.palette(
    [0x24234b, 0xe95c24, 0xffde83],
    [0x144459, 0xde2e29, 0xffb142],
    [0x582252, 0x0b8993, 0xffbd44],
    [0x0c5a68, 0xf0803c, 0xfff0cf],
  );
  const quiet = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // In turn: the caravan from straight above, and the city in the air.
  const omen = omens(w, { rest: 22, first: 13.5, rise: 5, hold: 12, fall: 4.6 });
  const song = new Song();
  w.simulations.push((dt) => song.step(dt, w));

  air(w, plan);
  far(w);
  land(w);
  train(w, plan);
  const fleet = balloons(w, plan);

  w.updates.push(() => {
    const v = w.movement.pose,
      t = w.time,
      [shown, , count] = omen.value.toArray();
    const over = count % 2 && !quiet ? shown : 0,
      hot = count % 2 ? 0 : shown;
    u.scene.value.set(over, hot, 0.8 * Math.sin(0.1 * t), over * song.volume);
    song.read(u);
    // Up, then round, until every shadow stands upright.
    const up = smooth(0, 0.8, over),
      round = smooth(0.12, 1, over);
    // It leans to and fro there, so that one sees how thin they are.
    const lean = 0.17 * over ** 4 * (0.5 - 0.5 * Math.cos(0.75 * Math.max(0, omen.value.y - 5)));
    const high = mix(0.02, 1.5, up) - lean,
      turn =
        plan.side * (Math.PI * round - 0.1 * (1 - round) * Math.sin(0.134 * t)) + 0.06 * v[4] * (1 - over),
      reach = mix(19.5, 21.5, over) - 0.6 * v[6];
    const aim = [
      mix(0.86 * v[4], u.scene.value.z, over),
      mix(4.65 + 0.2 * v[7], 0.8, over),
      mix(-9, lane + 2.1, over),
    ];
    // To see a city that is not there one has to look closely.
    const near = smooth(0.1, 1, hot);
    aim[0] = mix(aim[0], 3.5 * plan.side, near);
    aim[1] = mix(aim[1], 0.6, near);
    aim[2] = mix(aim[2], -38.5, near);
    w.view(
      [
        aim[0] + reach * Math.cos(high) * Math.sin(turn),
        mix(mix(5.3 + 0.45 * v[5], 13.5, near), 1 + reach * Math.sin(high), smooth(0, 0.5, over)),
        aim[2] + (reach + 30 * near) * Math.cos(high) * Math.cos(turn),
      ],
      aim,
      mix(39.4, 19.5, near),
      1.39,
    );
    // Then all the world turns over, and it is the city that stands upright.
    if (hot > 0 && !quiet) {
      const age = omen.value.y;
      w.camera.rotateZ(plan.side * Math.PI * smooth(0, 1, smooth(6, 10, age) - smooth(16, 21, age)));
      w.camera.updateMatrixWorld();
    }
  });
  // The title lies back on the slope of the nearest dune.
  const slope = linePerch([-6.4, 2.5, -3.6], [6.4, 2.85, -3.8], [0, 1.4, -4.9]);
  w.perch = (k) => (u.scene.value.x > 0.02 ? null : slope(k));
  // The nearest balloon.
  w.hero = () => ({
    at: [fleet[0].elements[12], fleet[0].elements[13] + 0.1, fleet[0].elements[14]],
    radius: 1.2,
  });
  return w;
}

// Which figure the plate draws. It takes a new one on an accent.
class Song {
  constructor() {
    this.figures = [
      [2, 3],
      [1, 4],
      [3, 4],
      [2, 5],
      [3, 5],
      [1, 5],
      [4, 5],
    ];
    this.at = 0;
    this.blend = 1;
    this.wait = 0;
    this.volume = 0;
  }
  step(dt, { meter }) {
    this.wait += dt;
    this.blend = Math.min(1, this.blend + dt / 0.7);
    this.volume += (clamp(0.25 + 1.5 * meter.drive) - this.volume) * -Math.expm1(-dt * 1.5);
    const { punch } = meter.response;
    if (this.wait > 2.4 && (punch[0] > 0.62 || this.wait > 5)) {
      this.at++;
      this.blend = this.wait = 0;
    }
  }
  read(u) {
    const { figures: f, at } = this;
    u.modes.value.set(...f[at % f.length], ...f[(at + 1) % f.length]);
    u.tuned.value = smooth(0, 1, this.blend);
  }
}

function air(w, plan) {
  backdrop(
    w,
    sky +
      /* glsl */ `
    vec3 sky(vec3 ray,vec2 xy){
      vec2 uv=ray.xy/max(-ray.z,.21);
      vec3 c=airAt(uv);
      float h=max(uv.y,0.);
      vec2 q=vec2(uv.x,1.)/max(.11,h+.13)+salt+.012*swift;
      float bank=fbm(q*vec2(2.1,4.6)+noise(q)+.17*strain().yx*sin(4.*uv.yx+.17*swift));
      float cloud=smoothstep(.5,.78,bank)*min(.8,2.2*h);
      vec2 face=uv-discPlace();
      float sun=length(face);
      vec3 lined=night()?vec3(.06,.07,.17):dusk()?vec3(1.25,.27,.1):vec3(1.35,.85,.6);
      c=mix(c,lined*(.7+.9*exp(-3.5*sun)),cloud*.8);
      if(night()){
        // A disc with a cool earthlit night side and a warm crescent.
        vec2 local=face/.064;
        float mask=1.-smoothstep(.976,1.,length(local));
        float crescent=smoothstep(.932,.968,length(local-vec2(flight.y*.42,.21)));
        float rock=.56+.47*fbm(local*5.3+salt);
        return mix(c,rock*mix(vec3(.047,.065,.157),vec3(1.91,1.54,.973),crescent),mask);
      }
      float radius=dusk()?.094:.05,edge=fwidth(sun);
      return mix(c,dusk()?vec3(2.1,.95,.34):vec3(2.2,1.75,1.1),1.-smoothstep(radius-edge,radius+edge,sun));
    }`,
  );
  if (plan.hour !== 1) return;
  scatter(
    w,
    2736,
    /* glsl */ `
    float a=fract(id*.618034)*1.92-.96;
    float h=.017+fract(id*.13719)*.719;
    if(abs(a+.356*flight.y)<.074 && abs(h-discPlace().y)<.077)h+=.18;
    p=vec3(a*119.,5.34+h*119.,-109.);
    size=(.11+.214*pow(fract(id*.10561),5.))*(.913+.136*A.z);
    paint=mix(vec3(.53,.84,1.),vec3(1.,.774,.502),sat(.5+.51*D.x));
    alpha=(.42+.57*pow(fract(id*.614211),3.)+.081*F.y)*(.72+.28*cos(swift*.83+id)+.1*beat(idx));
  `,
    { points: true, code: sky, order: -50 },
  );
}

// What stands beyond the plain. x, y on a wall at the far shore: three
// pyramids. The hot air can hide them.
const beyond = /* glsl */ `
vec3 tomb(int j){
  return j==0?vec3(-11.2*flight.y,16.4,-73.):j==1?vec3(-32.*flight.y,12.4,-80.):vec3(11.*flight.y,9.8,-86.);
}
vec3 masonry(vec2 q,float side){
  float row=fract(q.y*4.72);
  float light=(.86+.16*noise(q*vec2(2.,4.51))+.1*smoothstep(.33,.66,row))*(side>0.?1.:.42);
  vec3 stone=night()?vec3(.065,.09,.21):dusk()?vec3(.68,.17,.09):vec3(.82,.42,.2);
  return stone*light;
}
`;

function far(w) {
  sheet(
    w,
    12,
    1,
    1,
    /* glsl */ `
    int j=idx/4;
    vec3 where=tomb(j);
    float a=(float(idx%4)+.5)*pi*.5+.27;
    vec2 base=turn(a)*vec2(2.*st.x-1.,1.)*where.y*(1.-st.y)*.891;
    p=vec3(base.x+where.x,st.y*where.y-1.2,base.y+where.z);
    paint=vec3(-sin(a)*flight.y,where.y,0.);
  `,
    {
      code: sky + beyond,
      fragmentCode: sky + beyond,
      fragment: /* glsl */ `
      vec3 c=masonry(at.xy,paint.x);
      float fog=.3+.5*(1.-smoothstep(-.5,6.,at.y));
      vec3 ray=at-cameraPosition;
      gl_FragColor=vec4(mix(mix(c,mistColor(),fog),airAt(ray.xy/-ray.z),smoothstep(.1,.8,scene.y)),1.);
    `,
    },
  );
}

function land(w) {
  sheet(
    w,
    1,
    330,
    310,
    /* glsl */ `
    vec2 xz=vec2((st.x-.5)*(48.+130.*st.y),9.-19.*st.y-78.*st.y*st.y*st.y);
    p=vec3(xz.x,elevation(xz),xz.y);
    nn=slope(xz,.14+.5*st.y*st.y);
  `,
    {
      code: sky + sand + 'varying vec3 nn;',
      fragmentCode: sky + beyond + cityGLSL + ground + 'varying vec3 nn;',
      fragment: /* glsl */ `
    vec3 n=normalize(nn);
    vec3 c=misted(sandColor(at,n,1.),at);
    // Over the plain the air is a mirror. It lies in tongues that move.
    float edge=at.z+22.5+3.*noise(vec2(at.x*.12,2.))+1.2*sin(at.x*.3+.5*swift);
    float lake=smoothstep(1.4,-2.2,edge)*smoothstep(SHORE-.6,SHORE+.4,at.z+.5*noise(vec2(at.x*.6,5.)))*(1.-scene.x);
    if(lake>0.){
      vec3 v=normalize(at-cameraPosition);
      float shiver=noise(vec2(at.x*.35,at.z*2.2-1.9*clock))+.3*noise(vec2(at.x*1.1,at.z*4.-3.*clock))-.65;
      float up=-v.y/max(.02,-v.z);
      float run=at.z-SHORE;
      vec2 q=vec2(at.x+v.x/max(.05,-v.z)*run+shiver*(.2+.3*strain().x)*(1.-.45*scene.y),max(0.,run)*up);
      vec3 mirror=airAt(vec2(v.x/max(.05,-v.z),up*1.4+.01*shiver));
      for(int j=2;j>=0;j--){
        vec3 t=tomb(j);
        vec2 k=q-vec2(t.x,-1.2);
        k.y*=1.+(SHORE-t.z)*.008;
        float inside=smoothstep(.04,-.1,abs(k.x)*1.4-(t.y*.8-k.y));
        mirror=mix(mirror,mix(masonry(q,-k.x*flight.y+.8),mistColor(),.45),inside*(1.-scene.y));
      }
      if(scene.y>0.){
        // It is only in the water.
        vec4 seen=cityAt(q,flight.y);
        // From the palace outward, tower after tower.
        float come=smoothstep(0.,.3,scene.y*1.5-.045*abs(q.x-3.5*flight.y)-.25*noise(vec2(q.x*.7,1.)));
        mirror=mix(mirror,seen.rgb,seen.a*come);
      }
      mirror=mix(mirror,mistColor()*1.12,(.08+.1*smoothstep(-6.,-28.,edge))*(1.-.7*scene.y));
      float glint=smoothstep(.72,.95,noise(vec2(at.x*2.,at.z*7.-2.6*clock)))*(.25+punch.z)*(1.-.6*scene.y);
      c=mix(c,mirror+glint*.16*mistColor(),lake*.94);
    }
    gl_FragColor=vec4(c,1.);
  `,
    },
  );
  // Sand smoking off the crests.
  scatter(
    w,
    5200,
    /* glsl */ `
    vec2 pos=vec2(-17.+34.*fract(id*.7283+clock*.035),8.-27.*fract(id*.01371));
    vec3 gust=chordAt((pos.x+17.)/34.,.071*pos.y);
    float h=.05+.5*sq(.5+.5*E.y)+.3*gust.x+.22*beat(idx);
    pos.x+=.57*gust.y+.24*gust.z;
    p=vec3(pos.x,elevation(pos)+h,pos.y);
    size=.012+.014*fract(id*.61);
    paint=night()?vec3(.4,.6,.95):vec3(1.,.72,.38);
    alpha=.55*exp(-2.4*h)*(.35+.9*beat(idx))*(1.-scene.x);
  `,
    { points: true, code: sky + sand },
  );
}

// They walk one behind the other. Every point of a shadow is a point of the
// camel, carried along the light until it meets the sand.
function train(w, plan) {
  const count = 11;
  const walk = /* glsl */ `
    attribute float bone,cloth;
    const float GAP=4.1,ROW=${count.toFixed(1)};
    float hand(){return -flight.y;}
    float big,rides,step1;
    vec3 pose(vec3 q,inout vec3 n){
      float r=hash21(vec2(id,2.));
      big=id==3.||id==8.?.66:.93+.16*r;
      rides=big>.7&&mod(id,3.)<1.5?1.:0.;
      // A step is a beat of the walk, not of the drum, but it leans on it.
      step1=3.1*clock/sqrt(big)+id*2.1;
      if(bone>1.5&&bone<5.5){
        // Camels pace: both legs of one side swing together.
        float leg=mod(bone,2.)*pi+(bone>3.5?.55:0.);
        float a=.36*sin(step1+leg),lift=max(0.,cos(step1+leg));
        float hip=bone>3.5?-.62:.55;
        float knee=smoothstep(.86,.6,q.y);
        vec2 low=vec2(q.x-hip,q.y-.74);
        low=mix(low,turn(.75*lift)*low,knee);
        q.xy=low+vec2(hip,.74);
        float reach=smoothstep(1.5,1.2,q.y);
        vec2 all=q.xy-vec2(hip,1.42);
        q.xy=mix(all,turn(-a)*all,reach)+vec2(hip,1.42);
      }else{
        q.y+=.035*sin(2.*step1);
        q.x+=.03*cos(2.*step1);
        if(bone>.5&&bone<1.5){
          float far1=smoothstep(.7,1.5,q.x);
          q.y+=far1*(.05*sin(2.*step1+1.)+.05*punch.y);
          q.x+=far1*.07*sin(2.*step1);
        }
        if(bone>5.5){q=mix(vec3(0.,1.7,0.),q,rides);q.x+=.05*(q.y-2.)*sin(2.*step1+.6);}
        if(cloth>.5&&cloth<1.5)q.z*=1.+.05*sin(9.*q.x+4.*clock);
      }
      q.x*=hand();n.x*=hand();
      return q*big;
    }
    vec3 seat(){
      float row=GAP*ROW;
      float x=mod(id*GAP+.5*sin(id*5.)-.52*clock+${(20 * w.design[5]).toFixed(2)}+row*.5,row)-row*.5;
      x*=-hand();
      vec2 g=vec2(x,LANE+.22*sin(id*3.));
      return vec3(g.x,elevation(g),g.y);
    }
    // How far the light carries a point before it lands.
    vec3 landed(vec3 q){
      vec3 s=sunward();
      vec2 way=-s.xz/s.y;
      vec2 at0=q.xz+way*(q.y-elevation(q.xz));
      at0=q.xz+way*(q.y-elevation(at0));
      return vec3(at0.x,elevation(at0),at0.y);
    }
  `;
  batch(
    w,
    camel(),
    count,
    /* glsl */ `
    nn=normal;
    p=pose(position,nn)+seat();
    kind=cloth;own=position;
    paint=mix(vec3(.36,.2,.1),vec3(.62,.43,.26),hash21(vec2(id,9.)));
    vec3 dress=ramp(fract(id*.382),.3);
    if(cloth>.5&&cloth<1.5)paint=dress;
    if(cloth>1.5)paint=cloth>2.5?mix(vec3(.45,.12,.08),dye[2],.4):mix(vec3(1.15,1.05,.9),mix(dye[1],dye[0],step(.5,fract(id*.31))),.12+.5*hash21(vec2(id,4.)));
    if(bone>5.5&&cloth>2.5)paint=vec3(1.,.86,.66);
    alpha=beat(int(id));
  `,
    {
      code: sky + sand + 'varying vec3 nn,own;varying float kind;' + walk,
      fragmentCode: sky + ground + 'varying vec3 nn,own;varying float kind;',
      fragment: /* glsl */ `
    vec3 n=normalize(nn),v=normalize(cameraPosition-at),s=sunward();
    float d=dot(n,s),rim=pow(1.-sat(dot(n,v)),3.);
    vec3 warm=night()?vec3(.42,.58,1.):dusk()?vec3(1.7,.62,.22):vec3(1.7,1.1,.6);
    vec3 fill=night()?vec3(.05,.065,.17):dusk()?vec3(.3,.11,.17):vec3(.34,.27,.25);
    vec3 base=paint;
    if(kind>.5&&kind<1.5){
      // Woven bands, with a hem.
      float band=fract(own.x*5.);
      base=mix(paint,dye[2],step(.72,band));
      base=mix(base,dye[0]*.6,step(.86,band));
      base=mix(base,dye[2]*1.1,smoothstep(.03,.015,abs(own.y-1.6)));
      base*=.8+1.*alpha;
    }else if(kind<.5)base*=.82+.25*noise(own.xy*9.);
    vec3 c=base*(fill*(.6+.5*n.y)+warm*sat(d));
    c+=warm*rim*sat(.35-dot(v,s))*(.22+.2*punch.x)*sat(.6+n.y);
    if(night())c+=base*vec3(1.4,.7,.25)*.45*exp(-2.2*length(own-vec3(.9,1.2,0.)));
    // From above they are bright against the sand.
    c+=base*warm*.9*scene.x*sat(n.y);
    gl_FragColor=vec4(misted(c,at),1.);
  `,
    },
  );
  batch(
    w,
    camel(),
    count,
    /* glsl */ `
    vec3 n=normal;
    vec3 q=pose(position,n)+seat();
    p=landed(q);
    nn=slope(p.xz,.2);
    p.y+=.035;
  `,
    {
      order: 1,
      code: sky + sand + 'varying vec3 nn;' + walk,
      fragmentCode: sky + ground + 'varying vec3 nn;',
      material: { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 },
      fragment: 'gl_FragColor=vec4(misted(sandColor(at,normalize(nn),0.),at),1.);',
    },
  );
  if (plan.hour !== 1) return;
  // At night each has a lantern at its breast.
  scatter(
    w,
    count * 2,
    /* glsl */ `
    float pool=step(${count}.,id);
    id=mod(id,${count}.);
    float r=hash21(vec2(id,2.)),s=id==3.||id==8.?.66:.93+.16*r;
    vec3 home=seat();
    float swingy=.06*sin(6.2*clock/sqrt(s)+id*4.2);
    p=home+vec3(hand()*(1.02+swingy),1.02,.2)*s;
    size=.34;
    if(pool>.5){p.y=home.y+.25;size=1.5+.9*scene.x;}
    paint=vec3(1.9,.95,.32)*(.6+.9*beat(int(id)));
    alpha=pool>.5?.11+.07*scene.x:.8;
  `,
    {
      code: sky + sand + walk.replace('attribute float bone,cloth;', 'const float bone=0.,cloth=0.;'),
      order: 6,
    },
  );
}

const envelope = /* glsl */ `
uniform mat4 gondola[8];
// A burner pulse takes up slack from the mouth to the top of the envelope,
// then the gores ripple under a side wind.
vec3 cloth(vec2 st){
  float y=st.y,a=st.x*tau;
  float r=pow(max(.0,sin(pi*y)),.544)*(.68+.49*y);
  r+=.192*(1.-y)*(1.-y);
  r*=.986-.018*cos(a*16.);
  vec3 puff=chordAt(y,.382*id);
  r*=1.+y*(.067*puff.x+.027*puff.z*cos(16.*a));
  return vec3(r*sin(a)+.13*y*puff.y,y*2.34-1.19,r*cos(a));
}
`;

function balloons(w, plan) {
  const fleet = [];
  w.uniforms.gondola = { value: fleet };
  sheet(
    w,
    8,
    96,
    40,
    /* glsl */ `
    int craft=idx;
    decode(craft*41);
    id=float(craft);
    vec2 e=vec2(.004,.008);
    vec3 q=cloth(st);
    vec3 n=cross(cloth(st+vec2(0.,e.y))-cloth(st-vec2(0.,e.y)),cloth(st+vec2(e.x,0.))-cloth(st-vec2(e.x,0.)));
    mat4 m=gondola[craft];
    p=(m*vec4(q,1.)).xyz;
    nn=mat3(m)*normalize(n+1e-6);
    float kin=fract(id*.382+.5*A.z*.2);
    paint=mix(dye[2],dye[1],smoothstep(.2,.8,kin));
    alpha=.17*F.y;
    craft1=id;
  `,
    {
      code: sky + 'varying vec3 nn;varying float craft1;' + envelope,
      fragmentCode:
        sky +
        /* glsl */ `
      varying vec3 nn;varying float craft1;
      float over(float edge,float x){float f=max(fwidth(x),1e-4);return smoothstep(edge-f,edge+f,x);}
      `,
      fragment: /* glsl */ `
    vec3 n=normalize(nn);
    if(dot(n,cameraPosition-at)<0.)n=-n;
    float gore=st.x*16.,k=floor(gore),y=st.y;
    int lane1=int(mod(k<8.?k:15.-k,8.));
    float level=beat(int(mod(float(lane1)+craft1*3.,12.)));
    float odd=mod(k,2.),mid=abs(fract(gore)-.5);
    float kind=mod(flight.z+craft1,3.);
    vec3 a=dye[0],b=paint,hot=dye[2];
    vec3 fabric;
    if(kind<.5){
      // The gores are a meter: color climbs each with its own band.
      float rise=.24+.56*level;
      float top=y+.03*cos(tau*(gore-.5))*.5;
      fabric=mix(b,a,over(rise,top));
      fabric=mix(fabric,hot,over(rise-.045,top)*(1.-over(rise,top)));
      fabric=mix(fabric,mix(b,hot,odd),over(.86,y));
    }else if(kind<1.5){
      // Chevrons that climb as long as somebody plays.
      float v=y*3.6-mid*1.05-.16*swift;
      float f=fract(v);
      fabric=mix(b,a,over(.42,f)*(1.-over(.93,f)));
      fabric=mix(fabric,hot,over(.5,f)*(1.-over(.5+.09+.2*level,f)));
    }else{
      // Kites that open with their band.
      vec2 g=vec2(mid,abs(fract(y*5.+.5*odd)-.5));
      float kite=g.x+.85*g.y;
      float open=.2+.26*level;
      fabric=mix(a,b,1.-over(open,kite));
      fabric=mix(fabric,hot,1.-over(open*.45,kite));
      fabric=mix(fabric,b,over(.88,y)+1.-over(.13,y));
    }
    float seam=.66+.34*smoothstep(0.,.14,min(fract(gore),1.-fract(gore)));
    vec3 s=sunward();
    float sun=sat(dot(n,s)*.8+.2),through=sat(-dot(n,s))*.4;
    vec3 warm=night()?vec3(.22,.3,.62):dusk()?vec3(1.6,.75,.42):vec3(1.55,1.2,.85);
    vec3 fill=night()?vec3(.07,.08,.2):dusk()?vec3(.42,.2,.27):vec3(.46,.42,.42);
    vec3 v=normalize(cameraPosition-at);
    vec3 c=fabric*seam*(fill*(.75+.35*n.y)+warm*(sun+through));
    c+=warm*.12*pow(1.-sat(dot(n,v)),3.);
    // The burner lights the silk from inside.
    float lamp=bell((y-.2)*(night()?1.9:3.6))*((night()?.75:.1)+1.1*punch.x*(.4+.6*beat(int(craft1)))*(night()?1.:.45));
    c+=seam*lamp*(vec3(.8,.24,.05)*.5+1.1*fabric*vec3(1.,.72,.45));
    float away=1./gl_FragCoord.w;
    gl_FragColor=vec4(mix(c,mistColor(),(1.-scene.x)*smoothstep(12.,75.,away)*.8),1.);
  `,
    },
  );
  // They have shadows too.
  sheet(
    w,
    8,
    24,
    9,
    /* glsl */ `
    int craft=idx;
    vec3 q=(gondola[craft]*vec4(cloth(st),1.)).xyz;
    vec3 s=sunward();
    vec2 g=q.xz-s.xz/s.y*(q.y-1.);
    g.y=min(g.y,8.9);
    p=vec3(g.x,elevation(g)+.03,g.y);
    if(g.y<-60.)p=vec3(0.,-99.,0.);
    nn=slope(g,.25);
  `,
    {
      order: 1,
      code: sky + sand + 'varying vec3 nn;' + envelope,
      fragmentCode: sky + ground + 'varying vec3 nn;',
      material: { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 },
      fragment: 'gl_FragColor=vec4(misted(sandColor(at,normalize(nn),.12+.45*scene.x),at),1.);',
    },
  );
  for (let j = 0; j < 8; j++) {
    const group = new T.Group();
    w.scene.add(group);
    const v = w.sample(0),
      motion = w.sample(1),
      fire = w.sample(2);
    const b = new Parts(w);
    b.cyl(0x4c2325, 0, -1.79, 0, 0.143, 0.197, null, 10, 1.18);
    for (let i = 0; i < 4; i++) b.ring(brass, 0, -1.88 + i * 0.063, 0, 0.145 + i * 0.008, 0.009, [RIGHT], 12);
    b.cyl(0x302139, 0, -1.215, 0, 0.186, 0.12);
    for (let i = 0; i < 6; i++) {
      const s = Math.cos((TAU * i) / 6),
        c = Math.sin((TAU * i) / 6);
      b.rod(0x40152a, [s * 0.17, -1.72, c * 0.17], [s * 0.2, -1.21, c * 0.2], 0.008);
    }
    const frame = b.bake(group);
    const firelight = new Parts(w);
    firelight.ball(lit(0xff8c21, 1.78), 0, 0, 0, 0.066, 0.109, 0.066);
    const flame = firelight.bake(frame);
    flame.position.y = -1.34;
    fleet.push(group.matrix);
    const companion = j === 1 && plan.two;
    const z = j === 0 ? -1.6 : companion ? -4.7 : -5.53 - j * 3.83;
    const x =
      j === 0
        ? plan.side * ((plan.two ? 2.1 : 1.43) + 0.75 * v[0])
        : companion
          ? -3.19 * plan.side
          : plan.side *
            ([-1, -0.24, -0.51, 0.49, -0.08, 0.285, -0.39, 0.074][j] + 0.085 * motion[2]) *
            (9 - z);
    const scale = j === 0 ? 1.09 : companion ? 1.19 : 0.87 + 0.37 * fire[6];
    const base = altitude(plan, j, scale, z, v[2]);
    group.scale.setScalar(scale);
    w.updates.push(() => {
      const t = w.time,
        above = Math.max(w.uniforms.scene.value.x, w.uniforms.scene.value.y),
        air = w.movement.resonance[j];
      // They make room when the camera comes up between them.
      const room =
        above *
        (3 - 2 * above) *
        above *
        (j < 2 ? 7.5 + 5 * w.uniforms.scene.value.y : 4) *
        Math.sign(x || 1);
      group.position.set(
        x + room + (plan.two && j < 2 ? 0.86 : 1.36) * Math.sin(0.126 * t + motion[2] * 3),
        base + 0.346 * Math.sin(0.373 * t + 0.61 * j) + 0.22 * w.meter.drive,
        z + 0.91 * Math.sin(0.16 * t + v[3]),
      );
      group.rotation.set(
        0.028 * Math.sin(0.95 * t + j),
        0.097 * t + v[6],
        0.083 * Math.sin(0.51 * t + j * 0.38),
      );
      flame.scale.y = 0.19 + 0.31 * w.stroke.part(0, 0, 0.382 * j) + air + 0.16 * Math.sin(11.1 * t + j);
    });
  }
  return fleet;
}
