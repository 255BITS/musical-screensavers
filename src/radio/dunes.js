import * as T from 'three';
import { Parts, brass, lit, RIGHT } from '../craft.js';
import { gradual } from '../gradual.js';
import { uniform } from '../world.js';
import { mix, smooth, TAU } from '../random.js';
import { studio, backdrop, scatter, sheet, batch } from './stage.js';
import { omens } from './dream.js';
import { caravan, altitude } from './encounters.js';
import { camel } from './camel.js';
import { camelTable, camelWalkGLSL, WITHERS } from './camel-walk.js';
import { city, cityGLSL } from './dunes-city.js';
import { footPlants, sandSteps, lanterns } from './dunes-steps.js';

// The path of the camels, and the lake of hot air behind it.
const lane = -8,
  shore = -56;

const sky = /* glsl */ `
uniform vec4 flight;   // hour, side, weave, height
uniform vec4 scene;    // seen from above, mirage, how far the caravan is, how old the dance of the shadows is
const float LANE=${lane.toFixed(1)},SHORE=${shore.toFixed(1)};
bool night(){return flight.x==1.;}
bool dusk(){return flight.x==2.;}
vec3 mistColor(){return night()?vec3(.018,.05,.075):dusk()?vec3(.52,.05,.018):vec3(.36,.15,.045);}
// Where the light comes from. Low, and across the path, so that a shadow
// stands on the sand like a picture of what throws it.
// It sinks while one looks from above, and the shadows grow.
vec3 sunward(){return normalize(vec3(-.16*flight.y,mix(.6,.47,scene.x),-.785));}
vec2 discPlace(){return vec2(-flight.y*.356,.172+.09*flight.w);}
vec3 airAt(vec2 uv){
  float h=max(uv.y,0.);
  vec3 low=mistColor();
  vec3 mid=night()?vec3(.006,.014,.034):dusk()?vec3(.13,.008,.016):vec3(.075,.028,.018);
  vec3 top=night()?vec3(.001,.002,.008):dusk()?vec3(.006,.002,.01):vec3(.004,.003,.006);
  vec3 c=mix(low,mid,smoothstep(0.,night()||dusk()?.27:.2,h));
  c=mix(c,top,smoothstep(.16,.68,h));
  float d=length((uv-discPlace())*vec2(1.,1.15));
  return c+(night()?vec3(.04,.08,.12):dusk()?vec3(.75,.14,.04):vec3(.6,.27,.08))*exp(-5.*d)*.5;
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
  float way=smoothstep(8.4+6.*scene.x,4.4+6.*scene.x,abs(x.y-LANE+.7-6.*scene.x));
  // The brow of the first dune before the road is not a ruler.
  h+=(1.-scene.x)*(.2*sin(.55*x.x+1.7)+.12*sin(1.27*x.x+.6*x.y))*smoothstep(-4.2,-1.5,x.y)*smoothstep(3.,.5,x.y);
  return mix(h,.55+.34*sin(.17*x.x+.6)+.12*wind.z+.05*(x.y-LANE),way);
}
// The same where the height h is known already, with half the work. It leans
// toward the sun, so that a crest keeps its lit edge.
vec3 slopeAt(vec2 x,float h,float e){
  return normalize(vec3(h-elevation(x+vec2(e,0.)),e,elevation(x-vec2(0.,e))-h));
}
vec3 slope(vec2 x,float e){
  return normalize(vec3(elevation(x-vec2(e,0.))-elevation(x+vec2(e,0.)),2.*e,elevation(x-vec2(0.,e))-elevation(x+vec2(0.,e))));
}
`;

// The ground, in the sun or in a shadow. One function, so that a shadow is
// the same sand without the light.
const ground = /* glsl */ `
float ripple(vec2 x,float px){
  float bend=2.6*noise(x*.55)+1.4*noise(x*1.7+4.);
  float wind=sin(7.2*x.y+2.7*x.x+bend)*(1.-smoothstep(.12,.5,px));
  return wind+sin(17.*x.y+5.*x.x+2.*bend)*.35*(1.-smoothstep(.05,.2,px));
}
vec3 sandColor(vec3 at,vec3 n,float open){
  vec2 x=at.xz;
  float px=max(length(fwidth(x)),.002);
  vec3 sun=sunward();
  float relief=ripple(x,px)-ripple(x-sun.xz*.09,px);
  float d=dot(n,sun)+(.085+.07*scene.x)*relief;
  float day=smoothstep(.12,.62,d)*open;
  // No dune may put its shadow over those of the camels.
  day=max(day,open*(.86+.16*relief)*scene.x*smoothstep(12.,9.,abs(x.y-LANE-5.)));
  vec3 shade=night()?vec3(.004,.007,.014):dusk()?vec3(.03,.006,.01):vec3(.026,.012,.01);
  vec3 bright=night()?vec3(.07,.14,.19):dusk()?vec3(.62,.1,.035):vec3(.46,.22,.08);
  vec3 c=mix(shade*(.8+.35*n.y),bright*(.62+.55*sat(d)),day);
  // From above, low light rakes over the sand: gold where the caravan is, and
  // dark round it like the edge of a stage.
  if(scene.x>0.){
    vec2 q=(x-vec2(scene.z,LANE+4.5))/vec2(20.,12.);
    float pool=exp(-.8*dot(q,q));
    vec3 warm=night()?vec3(.16,.34,.44):dusk()?vec3(.95,.22,.06):vec3(.75,.4,.15);
    vec3 deep=night()?vec3(.003,.006,.014):dusk()?vec3(.02,.004,.008):vec3(.02,.009,.008);
    vec3 low=mix(deep,warm*(.3+.75*pool),day);
    low+=warm*.25*day*smoothstep(.2,1.6,relief)*pool;
    c=mix(c,low,.85*scene.x);
  }
  // Light from the sky fills the lee side.
  c+=(night()?vec3(.003,.007,.014):dusk()?vec3(.012,.003,.008):vec3(.012,.008,.007))*(1.-day)*sat(n.y);
  float dust=hash21(floor(x*70.));
  c*=.95+.1*mix(dust,.5,smoothstep(.01,.03,px));
  c+=bright*step(.988,dust)*(.35+1.6*punch.z)*day*(1.-smoothstep(.008,.022,px));
  return c;
}
// What part of the light the balloons keep from a place: the ray to the sun is
// followed to the plane of each. So a shadow bends over a crest as it should,
// wherever it falls, and is softer the farther it has come.
uniform vec4 aloft8[8]; // where each hangs, and one over its size
float cover(vec3 at){
  if(scene.x>.5)return 0.;
  vec3 s=sunward();
  float dark=0.;
  for(int j=0;j<8;j++){
    vec4 m=aloft8[j];
    float t=(m.z-at.z)/s.z;
    vec2 own=(at.xy+s.xy*t-m.xy)*m.w;
    float px=.05+.012*t;
    if(t<0.||abs(own.x)>1.2+px||abs(own.y+.36)>1.56+px)continue;
    float y=clamp((own.y+1.02)/2.2,0.,1.),x=abs(own.x);
    float r=pow(max(0.,sin(pi*y)),.544)*(.68+.49*y)+.192*(1.-y)*(1.-y);
    float a=smoothstep(-px,px,r-x)*smoothstep(1.18+px,1.18-px,own.y)*smoothstep(-1.02-px,-1.02+px,own.y);
    a=max(a,smoothstep(.2+px,.2-px,x)*smoothstep(.17+px,.17-px,abs(own.y+1.72)));
    dark=max(dark,a*exp(-.03*t));
  }
  return .88*dark*(1.-smoothstep(0.,.5,scene.x));
}
vec3 misted(vec3 c,vec3 at){
  float away=length(cameraPosition-at);
  return mix(c,mistColor(),(1.-scene.x)*smoothstep(15.,78.,away)*.9);
}
`;

export const dunes = gradual(function* (models, seed) {
  const w = studio(models, seed, 'dunes', {
    bloom: 0.085,
    sky: 0xfdb678,
    fill: 0x692a23,
    fog: 0xffb95e,
    fade: [9, 26],
    light: 0xffbd65,
    dir: [-0.8, 0.41, -0.46],
  });
  // The notes turned the sun and all the sand cream, green and pink within half a
  // second. Here they take a third as much color.
  w.stain = 0.35;
  const plan = caravan(w.design);
  const u = w.uniforms;
  yield;
  const town = yield* city(seed, plan.side);
  Object.assign(u, {
    flight: uniform(new T.Vector4(plan.hour, plan.side, plan.weave, plan.rise)),
    scene: uniform(new T.Vector4()),
    town: uniform(town),
  });
  // Baskets and ropes go into the same air as the sand.
  u.fogColor.value.setRGB(...[[0.36, 0.15, 0.045], [0.018, 0.05, 0.075], [0.52, 0.05, 0.018]][plan.hour]);
  const steps = camelTable(w.gaits, seed);
  u.camelSteps = uniform(steps.texture);
  u.camelStride = uniform(steps.lengths);
  const { dispose } = w;
  w.dispose = () => {
    steps.texture.dispose();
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
  // In turn: the caravan from straight above, where the shadows have a life of
  // their own, and the city in the air, which is shorter.
  const omen = omens(w, { rest: 15, first: 8, rise: 5, hold: 23, fall: 4.6 });
  // Between them one flies among the balloons, or walks beside a camel.
  const loft = { on: 0, part: 0, age: 0 },
    ride = { on: 0, part: 0, age: 0, id: 0 };
  w.simulations.push((dt) => {
    const [, age, count] = omen.value.toArray();
    const toward = (shot, on, slow) => {
      if (on && !shot.part) ride.id = nearest(plan, w);
      if (on) shot.age = shot.part ? shot.age + dt : 0;
      shot.part = Math.max(0, Math.min(1, shot.part + ((on ? 1 : -1) * dt) / slow));
      shot.on = smooth(0, 1, shot.part);
    };
    toward(loft, !quiet && count % 2 && (age < 0 || age > 29), 5);
    toward(ride, !quiet && count > 0 && count % 2 === 0 && (age < 0 || age > 15), 5);
  });

  yield;
  air(w, plan);
  far(w);
  yield;
  land(w);
  yield;
  const fleet = balloons(w, plan, loft);
  yield;
  // The same animal twice: a shadow needs fewer points.
  const animal = yield* camel(1.45),
    shade = yield* camel(2.2);
  train(w, plan, steps, animal, shade);
  {
    const { dispose } = w;
    w.dispose = () => {
      animal.dispose();
      shade.dispose();
      dispose?.call(w);
    };
  }

  w.updates.push(() => {
    const v = w.movement.pose,
      t = w.time,
      [shown, , count] = omen.value.toArray();
    const age = omen.value.y;
    const over = count % 2 && !quiet ? shown : 0,
      hot = count % 2 ? 0 : shown * (1 - smooth(13, 17.6, age));
    u.scene.value.set(over, hot, 0.8 * Math.sin(0.1 * t), over ? age : 0);
    // The picture widens for those that fly away.
    const wide = over * smooth(14, 19, age) * (1 - smooth(24, 28, age));
    // Up, then round, until every shadow stands upright.
    const up = smooth(0, 0.8, over),
      round = smooth(0.12, 1, over);
    // It leans to and fro there, so that one sees how thin they are.
    const lean = 0.1 * over ** 4 * (0.5 - 0.5 * Math.cos(0.75 * Math.max(0, age - 5)));
    const high = mix(0.02, 1.5, up) - lean,
      turn =
        plan.side * (Math.PI * round - 0.1 * (1 - round) * Math.sin(0.134 * t)) + 0.06 * v[4] * (1 - over),
      reach = mix(19.5, 22.5, over) + 4 * wide - 0.6 * v[6];
    const aim = [
      mix(0.86 * v[4], u.scene.value.z, over),
      mix(4.65 + 0.2 * v[7], 0.8, over),
      mix(-9, lane + 3 + 3.6 * wide, over),
    ];
    // To see a city that is not there one has to look closely.
    const near = smooth(0.1, 1, hot);
    aim[0] = mix(aim[0], 3.5 * plan.side, near);
    aim[1] = mix(aim[1], 0.6, near);
    aim[2] = mix(aim[2], -38.5, near);
    const eye = [
      aim[0] + reach * Math.cos(high) * Math.sin(turn),
      mix(mix(5.3 + 0.45 * v[5], 13.5, near), 1 + reach * Math.sin(high), smooth(0, 0.5, over)),
      aim[2] + (reach + 30 * near) * Math.cos(high) * Math.cos(turn),
    ];
    let fov = mix(39.4, 19.5, near);
    const go = (part, from, to, wide) => {
      for (let i = 0; i < 3; i++) {
        eye[i] = mix(eye[i], from[i], part);
        aim[i] = mix(aim[i], to[i], part);
      }
      fov = mix(fov, wide, part);
    };
    const { side } = plan;
    const basket = fleet[0].elements;
    if (loft.on)
      go(
        loft.on * (1 - over) * (1 - near),
        // Close to the nearest balloon, as if from the basket of another. It has
        // climbed, so that the caravan passes below it and not behind its basket.
        [basket[12] - side * (3.4 - 0.05 * loft.age), basket[13] - 0.4, basket[14] + 6.6],
        [basket[12] - side * 1.7, basket[13] - 2.4, basket[14] - 8],
        44,
      );
    if (ride.on) {
      const x = place(ride.id, plan, w);
      go(
        ride.on * (1 - over) * (1 - near),
        [x + side * (1.5 + 0.6 * Math.sin(0.2 * t)), 2.3 + 0.15 * Math.sin(0.33 * t), -2.6],
        [x + side * 0.1, 2.7, lane],
        46,
      );
    }
    w.view(eye, aim, fov, 1.39);
    // Then all the world turns over, and it is the city that stands upright.
    if (hot > 0 && !quiet) {
      w.camera.rotateZ(plan.side * Math.PI * smooth(0, 1, smooth(5, 8.5, age) - smooth(12.5, 17, age)));
      w.camera.updateMatrixWorld();
    }
  });
  // The nearest balloon.
  w.hero = () => ({
    at: [fleet[0].elements[12], fleet[0].elements[13] + 0.1, fleet[0].elements[14]],
    radius: 1.2,
  });
  return w;
});

// Where a camel of the caravan is, as in road() below.
const camels = 11,
  gap = 4.1,
  giants = [3, 8],
  giant = 1.28;
function place(id, plan, w) {
  const row = gap * camels,
    x = id * gap + 0.5 * Math.sin(5 * id) - 0.7 * w.uniforms.clock.value + 20 * w.design[5] + row / 2;
  return plan.side * (x - row * Math.floor(x / row) - row / 2);
}
// How much higher a balloon has to be for its basket to pass over the giants and the riders, as
// seen from the usual place of the camera. It begins well before they meet.
function clear(at, scale, plan, w) {
  const v = w.movement.pose,
    turn = -0.1 * plan.side * Math.sin(0.134 * w.time) + 0.06 * v[4],
    eye = [0.86 * v[4] + 19.5 * Math.sin(turn), 5.3 + 0.45 * v[5], -9 + 19.5 * Math.cos(turn)];
  const part = (eye[2] - at.z) / (eye[2] - lane);
  let most = 0;
  for (let i = 0; i < camels; i++) {
    const tall = giants.includes(i) ? 3.15 * giant : i % 3 < 2 ? 3.4 : 0;
    if (!tall) continue;
    const x = place(i, plan, w) - 0.1 * plan.side * giant,
      near = 1 - smooth(1, 3.1, Math.abs(mix(eye[0], x, part) - at.x));
    if (!near) continue;
    const top = 0.65 + 0.34 * Math.sin(0.17 * x + 0.6) + tall + 0.15,
      lack = mix(eye[1], top, part) - (at.y - 1.93 * scale);
    // Without a jolt where it begins to be needed.
    most = Math.max(most, near * 0.12 * Math.log1p(Math.exp(lack / 0.12)));
  }
  return most;
}
// The one that is about to cross the middle. The two giants are too tall to ride by.
function nearest(plan, w) {
  let best = 0;
  for (let i = 1; i < camels; i++)
    if (
      !giants.includes(i) &&
      Math.abs(place(i, plan, w) - 4 * plan.side) < Math.abs(place(best, plan, w) - 4 * plan.side)
    )
      best = i;
  return best;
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
      vec3 lined=night()?vec3(.012,.026,.04):dusk()?vec3(.42,.05,.02):vec3(.3,.14,.06);
      c=mix(c,lined*(.7+.9*exp(-3.5*sun)),cloud*.8);
      if(night()){
        // A great dead disc, black on its night side, and a thin sickle of bone.
        vec2 local=face/.1;
        float mask=1.-smoothstep(.976,1.,length(local));
        float crescent=smoothstep(.93,.99,length(local-vec2(flight.y*.26,.13)));
        float rock=.56+.47*fbm(local*5.3+salt);
        return mix(c,rock*mix(vec3(.007,.014,.022),vec3(1.7,1.5,1.15),crescent),mask);
      }
      float radius=dusk()?.15:.085,edge=fwidth(sun);
      return mix(c,dusk()?vec3(1.7,.3,.07)*(.5+.5*smoothstep(-radius,radius,face.y)):vec3(1.9,1.1,.45),1.-smoothstep(radius-edge,radius+edge,sun));
    }`,
  );
  if (plan.hour !== 1) return;
  scatter(
    w,
    2736,
    /* glsl */ `
    float a=fract(id*.618034)*1.92-.96;
    float h=.017+fract(id*.13719)*.719;
    if(abs(a+.356*flight.y)<.112 && abs(h-discPlace().y)<.115)h+=.25;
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
  return j==0?vec3(-9.*flight.y,29.,-73.):j==1?vec3(-38.*flight.y,17.,-80.):vec3(20.*flight.y,13.,-86.);
}
// How far the hot air has taken each. They stay where they stand and grow thin,
// the great one last, and come back the same way.
float gone(int j){return smoothstep(0.,1.,clamp(scene.y*(j==0?2.:2.6)-(j==0?.16:j==1?0.:.06),0.,1.));}
// The shadow each throws over the plain, toward us.
float tombShade(vec3 at){
  vec3 s=sunward();
  float dark=0.;
  for(int j=0;j<3;j++){
    vec3 t=tomb(j);
    float k=(t.z-at.z)/s.z,tall=t.y;
    vec2 q=at.xy+s.xy*k-vec2(t.x,0.);
    float soft=.6+.05*k;
    dark=max(dark,smoothstep(-soft,soft,(tall-1.2-q.y)*1.05-abs(q.x))*smoothstep(-5.,1.,k)*(1.-gone(j)));
  }
  return dark;
}
`;

const masonry = /* glsl */ `
// Blocks, gone at the arrises; most of the casing has slid off.
vec3 masonry(vec2 q,float side){
  float row=q.y*1.6,course=fract(row);
  float px=fwidth(row),far1=smoothstep(.25,.9,px);
  float worn=noise(q*vec2(.35,.5)+3.)*.6+noise(q*vec2(1.1,2.3))*.4;
  float light=(.72+.55*worn)*(1.-.3*(1.-far1)*smoothstep(.2+px,.0,course)*smoothstep(.35,.6,worn));
  light*=side>0.?1.:.36;
  vec3 stone=night()?vec3(.009,.018,.026):dusk()?vec3(.06,.012,.009):vec3(.048,.024,.014);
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
    // From far to near, so that what is thin shows what is behind it.
    int j=2-idx/4;
    vec3 where=tomb(j);
    float a=(float(idx%4)+.5)*pi*.5+.27;
    vec2 base=turn(a)*vec2(2.*st.x-1.,1.)*where.y*(1.-st.y)*.891;
    p=vec3(base.x+where.x,st.y*where.y-1.2,base.y+where.z);
    alpha=1.-gone(j);
    if(alpha<=0.)p=vec3(0.,-60.,200.);
    paint=vec3(-sin(a)*flight.y,where.y,0.);
    out1=vec3(-sin(a),.891,cos(a));
    footing=id;
  `,
    {
      order: -40,
      material: { transparent: true },
      code: sky + 'varying float footing;varying vec3 out1;' + beyond,
      fragmentCode: sky + ground + 'varying float footing;varying vec3 out1;' + beyond + masonry,
      fragment: /* glsl */ `
      if(dot(out1,cameraPosition-at)<0.)discard;
      vec3 c=masonry(vec2(at.x+.6*at.z,at.y),paint.x);
      // Air lies against the lower courses.
      c=mix(c,mistColor(),.05+.36*exp(-.16*max(0.,at.y)));
      // Sand has climbed the walls: higher here, lower there, and thin tongues
      // of it far up along the courses.
      float along=at.x+.7*at.z;
      float drift=.5+2.6*sq(noise(vec2(along*.11,floor(footing+.5))))+.7*noise(vec2(along*.4,3.));
      float bank=smoothstep(drift+1.3,drift-.7,at.y+.5*noise(vec2(along*.9,at.y*2.)));
      vec3 lee=night()?vec3(.016,.034,.05):dusk()?vec3(.2,.028,.014):vec3(.16,.07,.028);
      vec3 heap=mix(lee*(paint.x>0.?1.25:.8),mistColor(),.55*exp(-.4*max(0.,at.y)));
      c=mix(c,heap,bank);
      // Going, it is first the color of the air, and then torn like smoke.
      float veil=.6*noise(vec2(along*.09,at.y*.16-.2*clock))+.4*noise(vec2(along*.3,at.y*.5-.4*clock));
      c=mix(c,mistColor(),.5*(1.-alpha));
      gl_FragColor=vec4(c,smoothstep(0.,.45,alpha*1.45-veil));
    `,
    },
  );
}

function land(w) {
  sheet(
    w,
    1,
    304,
    286,
    /* glsl */ `
    vec2 xz=vec2((st.x-.5)*(48.+130.*st.y),9.-19.*st.y-78.*st.y*st.y*st.y+11.*scene.x*sq(1.-st.y));
    p=vec3(xz.x,elevation(xz),xz.y);
    nn=slopeAt(xz,p.y,.18+.6*st.y*st.y);
  `,
    {
      code: sky + sand + 'varying vec3 nn;',
      fragmentCode: sky + beyond + ground + cityGLSL + 'varying vec3 nn;',
      fragment: /* glsl */ `
    vec3 n=normalize(nn);
    float open=1.-cover(at),stood=at.z<-26.?tombShade(at):0.;
    // The shade lies in the hot air as well as on the sand.
    vec3 c=misted(sandColor(at,n,open*(1.-stood)),at)*(1.-.42*stood);
    // Sand blows off the brow before the road and holds the light there, so that
    // one sees where it hides the ground, and any shadow that lies behind.
    float brow=(1.-smoothstep(.03,.2,dot(n,normalize(cameraPosition-at))))*smoothstep(-4.6,-3.,at.z)*(1.-scene.x);
    if(brow>0.)c+=brow*(night()?vec3(.05,.1,.13):dusk()?vec3(.42,.09,.03):vec3(.3,.16,.06))*(.35+.65*noise(vec2(at.x*1.3-.8*clock,at.z*3.)))*(.6+.4*open);
    // At the end of the land it is all air.
    c=mix(c,mistColor(),smoothstep(-58.,-86.,at.z)*(1.-scene.x));
    // Over the plain the air is a mirror. It lies in tongues that move.
    float edge=at.z+22.5+3.*noise(vec2(at.x*.12,2.))+1.2*sin(at.x*.3+.5*swift);
    float lake=smoothstep(1.4,-2.2,edge)*smoothstep(SHORE-.6,SHORE+.4,at.z+.5*noise(vec2(at.x*.6,5.)))*(1.-scene.x);
    // Before the heat it is no more than a gloss, in broken streaks.
    float heat=smoothstep(.0,.3,scene.y);
    if(heat<1.)lake*=mix(.5*smoothstep(.42,.8,noise(vec2(at.x*.07,at.z*.5-.25*clock)))*(1.-stood),1.,heat);
    if(lake>0.){
      vec3 v=normalize(at-cameraPosition);
      float shiver=noise(vec2(at.x*.35,at.z*2.2-1.9*clock))+.3*noise(vec2(at.x*1.1,at.z*4.-3.*clock))-.65;
      float up=-v.y/max(.02,-v.z);
      float run=at.z-SHORE;
      vec2 q=vec2(at.x+v.x/max(.05,-v.z)*run+shiver*.022,max(0.,run)*up);
      vec3 mirror=airAt(vec2(v.x/max(.05,-v.z),up*1.4+.01*shiver));
      if(scene.y>0.){
        // It is only in the water. It comes whole out of the far shore, the
        // citadel first, and goes back the same way.
        float rise=smoothstep(0.,1.,clamp(scene.y*1.75-.45-.012*abs(q.x-3.5*flight.y),0.,1.));
        if(rise>0.)mirror=cityAt(q,flight.y,rise,mirror);
      }
      mirror=mix(mirror,mistColor()*1.12,(.08+.1*smoothstep(-6.,-28.,edge))*(1.-.8*scene.y));
      float glint=smoothstep(.72,.95,noise(vec2(at.x*2.,at.z*7.-2.6*clock)))*(.25+punch.z)*(1.-.8*scene.y);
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
    paint=night()?vec3(.2,.42,.5):vec3(.8,.4,.16);
    alpha=.55*exp(-2.4*h)*(.35+.9*beat(idx))*(1.-scene.x);
  `,
    { points: true, code: sky + sand },
  );
}

// They walk one behind the other. Every point of a shadow is a point of the
// camel, carried along the light until it meets the sand.
function train(w, plan, steps, animal, shade) {
  const count = camels;
  const walk = /* glsl */ `
    attribute float bone,cloth;
    const float GAP=${gap.toFixed(1)},ROW=${count.toFixed(1)};
    #define TEMPO (2.7*clock)
    const float GIANT=${giant.toFixed(2)};
    float hand(){return -flight.y;}
    float big,rides,rear;
    // The road of the line: it wraps far off the picture.
    float road(){
      float row=GAP*ROW;
      return mod(id*GAP+.5*sin(id*5.)-.7*clock+${(20 * w.design[5]).toFixed(2)}+row*.5,row)-row*.5;
    }
    vec3 seat(){
      vec2 g=vec2(road()*-hand(),LANE+.22*sin(id*3.));
      return vec3(g.x,elevation(g),g.y);
    }
    float along(){return hand()*seat().x;}
    ${camelWalkGLSL}
    vec3 pose(vec3 q,inout vec3 n){
      float r=hash21(vec2(id,2.));
      big=id==3.||id==8.?GIANT:.93+.16*r;
      rides=big<1.2&&mod(id,3.)<1.5?1.:0.;
      float phase=stepPhase(big);
      // Withers and croup sink and rise as the feet take the weight.
      vec4 body=stepRow(4,phase);
      float fore=${(WITHERS * 2).toFixed(2)}*body.x,aft=${(WITHERS * 2).toFixed(2)}*body.y;
      if(bone>1.5&&bone<5.5){
        float lifted=bone<3.5?fore:aft;
        q.xy=camelLeg(q.xy,bone,phase,lifted,rear,sin(2.*TEMPO+mod(bone,2.)*pi));
      }else{
        q.y+=mix(aft,fore,smoothstep(-.62,.55,q.x));
        if(bone>.5&&bone<1.5){
          float far1=smoothstep(.7,1.5,q.x);
          q.xy+=far1*body.zw*${(WITHERS * 2).toFixed(2)};
          q.y+=far1*.05*punch.y;
        }
        // The rider is rocked a little after each step.
        float sways=sin(2.*tau*phase-.9);
        if(bone>5.5&&bone<6.5){
          // The pennant streams from the shaft.
          if(cloth>.5&&cloth<1.5){float s1=.03-.24*(q.y-1.75)-q.x+.33;q.zy+=vec2(.16,.07)*s1*sin(5.*s1-4.6*clock+id);}
          q=mix(vec3(0.,1.7,0.),q,rides);q.x+=.08*(q.y-2.)*sways;
        }else if(bone>6.5){
          // A load on those that carry no one, a closed litter on the giants.
          // A shadow throws its load off before it dances.
          q=mix(vec3(-.1,1.8,0.),q,(bone>7.5?step(1.2,big):step(big,1.2)*(1.-rides))*(1.-smoothstep(0.,.25,rear)));
          q.x+=.035*(q.y-1.9)*sways;q.z+=.05*(q.y-1.9)*sin(tau*phase-.5);
        }
      }
      // It rolls over onto the side whose feet are down.
      q.z-=.035*q.y*sin(tau*phase)*(1.-rear);
      if(rear>0.){
        const vec2 hip=vec2(-.62,1.4),neck=vec2(.75,1.45),saddle=vec2(-.1,1.9);
        if(bone>.5&&bone<1.5)q.xy=turn(-(.75+.12*sin(2.*TEMPO))*rear)*(q.xy-neck)+neck;
        if(bone>5.5&&bone<6.5)q.xy=turn(-.85*rear)*(q.xy-saddle)+saddle+vec2(0.,.22*rear*abs(sin(TEMPO)));
        float body=bone>3.5&&bone<5.5?smoothstep(1.1,1.6,q.y):1.;
        q.xy=turn(1.02*rear*body)*(q.xy-hip)+hip;
      }
      q.x*=hand();n.x*=hand();
      return q*big;
    }
    // The tips of lances and litters would reach the next crest and stand on it
    // as loose shards. So the giants are thrown shorter, all in proportion, and
    // only what stands above every head is held back.
    float thrown(float h){
      float k=big>1.2?h*.74:h;
      k=k<2.3?k:2.3+.55*(1.-exp((2.3-k)/.55));
      return mix(k,h,scene.x);
    }
    // How far the light carries a point before it lands.
    vec3 landed(vec3 q){
      vec3 s=sunward();
      vec2 way=-s.xz/s.y;
      vec2 at0=q.xz+way*thrown(q.y-elevation(q.xz));
      at0=q.xz+way*thrown(q.y-elevation(at0));
      return vec3(at0.x,elevation(at0),at0.y);
    }
  `;
  // Once one looks from above, a shadow is a flat animal on the sand. It gets
  // up, dances with its neighbor, and flies off under the shadow of a balloon.
  // The camels know nothing of this.
  const life = /* glsl */ `
    float span(float a,float b,float t){return smoothstep(a,b,t);}
    // It runs down the line from one to the next.
    float hour(vec3 home){return scene.w-.1*clamp(10.+home.x*flight.y,0.,20.);}
    float alive(float t){return span(5.,6.2,t)*(1.-span(24.6,25.8,t));}
    float aloft(float t){return span(13.6,18.,t)*(1.-span(22.2,24.8,t));}
    // From the picture plane of the animal to the sand.
    vec2 flat1(vec2 e,vec3 home,float t){
      float pair=mod(id,2.),fly=aloft(t);
      bool large=id==3.||id==8.;
      float dance=alive(t)*(1.-fly);
      // A turn on the spot: a shadow has no other side, so it goes thin.
      float a=pi*pair*(span(6.4,7.4,t)+span(22.4,23.6,t))+tau*span(9.6,11.,t);
      e.x*=cos(a);
      float sway=.13*sin(TEMPO)*dance+.17*sin(.9*clock+id*1.9)*fly;
      e=turn(sway)*(e-vec2(0.,2.2))+vec2(0.,2.2);
      e.x+=.4*sin(TEMPO)*(1.-2.*pair)*dance+.8*sin(.4*clock+id*2.)*fly;
      e.y+=abs(sin(TEMPO))*(large?.2:.35+.3*punch.x)*dance+(5.4+1.7*sin(id*2.4)+.3*sin(1.1*clock+id))*fly;
      return home.xz+e;
    }
  `;
  batch(
    w,
    animal,
    count,
    /* glsl */ `
    nn=normal;
    rear=0.;
    p=pose(position,nn)+seat();
    kind=cloth;own=position;
    float who=hash21(vec2(id,9.));
    // Hides from near black to a dirty dun.
    paint=mix(vec3(.05,.038,.034),vec3(.21,.15,.105),who*who);
    if(cloth>.5&&cloth<1.5)paint=ramp(fract(id*.382),.3)*vec3(.3,.09,.09);
    if(cloth>1.5&&cloth<2.5)paint=vec3(.032,.028,.034)*(.7+.6*hash21(vec2(id,4.)));
    if(cloth>2.5&&cloth<3.5)paint=mix(vec3(.13,.07,.045),vec3(.06,.05,.05),hash21(vec2(id,6.)));
    if(cloth>3.5)paint=vec3(.05,.028,.018);
    alpha=beat(int(id));
    part=bone;
  `,
    {
      code: sky + sand + 'varying vec3 nn,own;varying float kind,part;' + walk,
      fragmentCode: sky + ground + 'varying vec3 nn,own;varying float kind,part;',
      fragment: /* glsl */ `
    vec3 n=normalize(nn),v=normalize(cameraPosition-at),s=sunward();
    // Hair: locks that hang down, finer than a pixel from afar.
    float px=max(length(fwidth(own)),.0005);
    bool hide1=kind<.5;
    float shag=0.;
    if(hide1){
      vec2 h=vec2(own.x+own.z*.8+.12*own.y,own.y);
      shag=(noise(h*vec2(34.,6.)+own.z*5.)-.5)*(1.-smoothstep(.012,.04,px));
      shag+=.8*(noise(h*vec2(11.,3.)+7.)-.5)*(1.-smoothstep(.05,.14,px));
      shag*=part>1.5&&part<5.5?smoothstep(.6,1.,own.y):1.;
      n=normalize(n+vec3(.7*shag*-flight.y,.25*shag,0.));
    }
    float d=dot(n,s),rim=pow(1.-sat(dot(n,v)),3.);
    vec3 warm=night()?vec3(.34,.62,.8):dusk()?vec3(1.7,.4,.12):vec3(1.5,.8,.35);
    vec3 fill=night()?vec3(.07,.12,.16):dusk()?vec3(.2,.045,.045):vec3(.18,.11,.075);
    vec3 base=paint;
    float shine=0.;
    if(kind>4.5){
      // Somebody has a lamp in there.
      gl_FragColor=vec4(misted(vec3(1.5,.42,.07)*(.55+.9*alpha),at),1.);
      return;
    }
    if(kind>3.5)shine=.5;
    else if(kind>2.5)base*=.7+.6*noise(own.xy*vec2(7.,9.)+own.z*3.);
    else if(kind>1.5)base*=.75+.5*noise(own.xy*vec2(16.,3.));
    else if(kind>.5){
      // Woven bands, faded and full of dust toward the hem.
      float soft=min(.45,px*5.);
      float band=fract(own.x*5.);
      base=mix(paint,dye[2]*.22,smoothstep(.72-soft,.72+soft,band)*(1.-smoothstep(1.-soft,1.,band)));
      base=mix(base,dye[0]*.1,smoothstep(.86-soft,.86+soft,band)*(1.-smoothstep(1.-soft,1.,band)));
      float cross=abs(fract(own.y*3.1)-.5);
      base=mix(base,paint*.35,smoothstep(.1+soft,.1,cross)*.7);
      base*=(.55+.6*noise(own.xy*vec2(5.,8.)+own.z))*(.8+.7*alpha);
      base=mix(base,vec3(.1,.075,.055)*(.5+.5*paint.r),.5*smoothstep(1.62,1.25,own.y));
      if(part>7.5){
        // The hood is hide, stained dark, and shines a little where it lies on a rib.
        base=mix(vec3(.05,.03,.027),paint*.7,.35)*(.6+.8*noise(own.xy*vec2(9.,5.)+own.z*4.));
        float rib=abs(fract(atan(own.x+.08,max(.02,own.y-1.98))/.42+.5)-.5)*.42*length(own.xy-vec2(-.08,1.98));
        base*=1.+1.6*smoothstep(.035,.012,rib)*smoothstep(2.0,2.5,own.y);
      }
    }else{
      base*=.8+1.5*shag;
      // Dusty to the knee, darker under the belly and on the muzzle.
      if(part>1.5)base=mix(base,vec3(.15,.12,.1),.45*smoothstep(.8,.1,own.y));
      else base*=mix(.45,1.,smoothstep(1.12,1.55,own.y+.35*step(.5,part)));
      if(part>.5&&part<1.5)base*=mix(1.,.45,smoothstep(1.76,1.92,own.x));
    }
    // Under the load, between the legs and in the hood there is little sky.
    float open=part>1.5&&part<5.5?mix(.35,1.,smoothstep(1.35,.7,own.y)):1.;
    if(part>5.5&&part<6.5)open=mix(1.,.15,smoothstep(.1,.16,own.x)*smoothstep(.18,.08,length(own.yz-vec2(2.98,0.))));
    float lit1=1.-cover(at);
    vec3 c=base*(fill*(.55+.55*n.y)*open+warm*sat(d)*lit1);
    c+=warm*rim*sat(.35-dot(v,s))*(.2+.2*punch.x)*sat(.6+n.y)*(hide1?.75+1.5*max(0.,shag):1.)*lit1*open;
    c+=shine*warm*.25*pow(sat(dot(n,normalize(v+s))),24.);
    if(night()){
      // Its lantern, from the side where it hangs.
      vec3 way=vec3(1.04,.86,0.)-own;
      float far1=dot(way,way);
      way.x*=-flight.y;
      float turned=sat(.25+.75*dot(n,normalize(way)));
      c+=(base+.012)*vec3(9.,3.1,.7)*turned*turned/(1.+5.*far1)*(.6+.7*alpha);
    }
    // From above they are bright against the sand.
    c+=base*warm*.9*scene.x*sat(n.y);
    gl_FragColor=vec4(misted(c,at),1.);
  `,
    },
  );
  batch(
    w,
    shade,
    count,
    /* glsl */ `
    vec3 n=normal;
    vec3 home=seat();
    float t=hour(home),lives=alive(t);
    rear=lives*(1.-.75*aloft(t));
    vec3 q=pose(position,n);
    p=landed(q+home);
    if(lives>0.){
      p.xz=mix(p.xz,flat1(q.xy*vec2(1.,1.4),home,t),lives);
      p.y=elevation(p.xz);
    }
    nn=slopeAt(p.xz,p.y,.25);
    p.y+=.035;
  `,
    {
      order: 1,
      code: sky + sand + 'varying vec3 nn;' + walk + life,
      fragmentCode: sky + ground + 'varying vec3 nn;',
      material: { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 },
fragment: 'gl_FragColor=vec4(misted(sandColor(at,normalize(nn),0.),at),1.);',
    },
  );
  // The shadows of balloons that no one sees in the sky, for the shadows that
  // fly. Those of the real ones are in the light of the ground: cover().
  sheet(
    w,
    count,
    20,
    20,
    /* glsl */ `
    own=(st-vec2(.5,.7))*vec2(2.4,4.8);
    vec3 home=seat();
    float t=hour(home);
    float down=span(11.4,14.,t),off=span(22.,25.,t);
    vec2 e=own*1.45+vec2(0.,6.3+12.*(1.-down)+13.*off*off);
    p.xz=flat1(e,home,t);
    alpha=span(11.2,11.8,t)*(1.-span(24.6,25.,t));
    if(alpha<=0.)p.y=-60.;
    paint=dye[int(mod(id,2.))];
    if(alpha>0.)p.y=elevation(p.xz)+.045;
    nn=vec3(0.,1.,0.);
  `,
    {
      order: 1,
      code:
        sky +
        sand +
        'varying vec3 nn;varying vec2 own;' +
        walk.replace('attribute float bone,cloth;', 'const float bone=0.,cloth=0.;') +
        life,
      fragmentCode: sky + ground + 'varying vec3 nn;varying vec2 own;',
      material: {
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -4,
      },
      fragment: /* glsl */ `
    float y=clamp((own.y+1.02)/2.2,0.,1.),x=abs(own.x),px=.015+max(fwidth(own.x),fwidth(own.y));
    float r=pow(max(0.,sin(pi*y)),.544)*(.68+.49*y)+.192*(1.-y)*(1.-y);
    float a=smoothstep(-px,px,r-x)*smoothstep(1.18+px,1.18,own.y)*smoothstep(-1.02-px,-1.02,own.y);
    // Ropes, down to a basket or to a saddle.
    float below=-1.-own.y;
    float wide=mix(.17,.4,.6*below);
    float rope=smoothstep(.03+px,.02,abs(x-wide))*step(0.,below)*step(below,1.95);
    a=max(a,rope)*alpha;
    if(a<.004)discard;
    vec3 c=sandColor(at,normalize(nn),0.);
    // Some light comes through the silk, and brings its color.
    float gore=16.*asin(clamp(own.x/max(r,.05),-1.,1.))/tau;
    float seam=smoothstep(0.,.16+px,abs(fract(gore)-.5));
    float silk=smoothstep(-px,px,r-x-.03)*step(-1.,own.y)*seam;
    vec3 stripe=mix(paint,dye[2],step(.5,fract(.5*floor(gore+.5)+.25)));
    c=mix(c,sandColor(at,normalize(nn),1.)*stripe*.35,silk*.62);
    gl_FragColor=vec4(misted(c,at),a);
  `,
    },
  );
  sandSteps(w, { count, sky, sand, ground, walk, plants: footPlants(steps) });
  if (plan.hour !== 1) return;
  // At night each has a lantern hung from its neck.
  const { glow, code } = lanterns(w, { count, sky, sand, ground, walk });
  scatter(w, count, glow, { points: true, code, order: 6 });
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

function balloons(w, plan, loft) {
  const fleet = [];
  const aloft = (w.uniforms.aloft8 = uniform(Array.from({ length: 8 }, () => new T.Vector4()))).value;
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
    craft1=id;
  `,
    {
      code: sky + 'varying vec3 nn;varying float craft1;' + envelope,
      fragmentCode:
        sky +
        /* glsl */ `
      varying vec3 nn;varying float craft1;
      // Noise on a ring of n cells: what goes round meets itself, without a mirror.
      float ring(vec2 p,float n){
        vec2 i=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        float a=mod(i.x,n),b=mod(i.x+1.,n);
        return mix(mix(hash21(vec2(a,i.y)),hash21(vec2(b,i.y)),f.x),
          mix(hash21(vec2(a,i.y+1.)),hash21(vec2(b,i.y+1.)),f.x),f.y);
      }
      `,
      fragment: /* glsl */ `
    vec3 n=normalize(nn);
    if(dot(n,cameraPosition-at)<0.)n=-n;
    float gore=st.x*16.,k=floor(gore),y=st.y;
    // Neighbors have neighboring bands. The two turns lie at the sides of a craft
    // and at another height of the scale for each.
    float turned=mod(k+craft1*5.+3.,16.);
    int lane1=int(turned<8.?turned:15.-turned);
    float level=beat(int(mod(float(lane1)+craft1*3.,12.)));
    // Hide sewn round a fire, dried out and split. The splits of each gore glow
    // with their own band. They wander once round it and close without a mirror,
    // which would draw faces.
    float lift=y*7.+19.*craft1;
    float bent=ring(vec2(st.x*12.,lift*.8+5.),12.);
    float split=abs(ring(vec2(st.x*14.+1.6*bent,lift+1.6*bent),14.)-.5);
    float fine=abs(ring(vec2(st.x*38.+bent,lift*2.7+bent+9.),38.)-.5);
    float px=1.5*length(fwidth(vec2(st.x*14.,lift)));
    float open=(.006+.028*level)*smoothstep(.95,.2,y);
    float thin=max(1.-smoothstep(open,open+.05+px,split),.3*(1.-smoothstep(open*.5,open*.5+.06+2.*px,fine))*step(.45,bent));
    float seam=.66+.34*smoothstep(0.,.14,min(fract(gore),1.-fract(gore)));
    vec3 s=sunward();
    float sun=sat(dot(n,s)*.8+.2),through=sat(-dot(n,s))*.4;
    vec3 warm=night()?vec3(.16,.3,.4):dusk()?vec3(1.3,.35,.14):vec3(1.2,.7,.35);
    vec3 fill=night()?vec3(.03,.05,.07):dusk()?vec3(.12,.03,.04):vec3(.12,.08,.06);
    vec3 v=normalize(cameraPosition-at);
    vec3 c=vec3(.05,.042,.042)*(.6+.4*seam)*(fill*(.75+.35*n.y)+warm*(sun+through));
    c+=warm*.12*pow(1.-sat(dot(n,v)),3.);
    // The burner lights it from inside.
    float lamp=bell((y-.2)*(night()?1.9:3.6))*((night()?.75:.1)+1.1*punch.x*(.4+.6*beat(int(craft1)))*(night()?1.:.45));
    c+=lamp*(vec3(.06,.005,.003)*seam+thin*vec3(1.7,.24,.03));
    float away=1./gl_FragCoord.w;
    gl_FragColor=vec4(mix(c,mistColor(),(1.-scene.x)*smoothstep(12.,75.,away)*.8),1.);
  `,
    },
  );
  for (let j = 0; j < 8; j++) {
    const group = new T.Group();
    w.scene.add(group);
    const v = w.sample(0),
      motion = w.sample(1),
      fire = w.sample(2);
    const b = new Parts(w);
    b.cyl(0x120d0e, 0, -1.79, 0, 0.143, 0.197, null, 10, 1.18);
    for (let i = 0; i < 4; i++) b.ring(0x1c1718, 0, -1.88 + i * 0.063, 0, 0.145 + i * 0.008, 0.009, [RIGHT], 12);
    b.cyl(0x120d0e, 0, -1.215, 0, 0.186, 0.12);
    for (let i = 0; i < 6; i++) {
      const s = Math.cos((TAU * i) / 6),
        c = Math.sin((TAU * i) / 6);
      b.rod(0x120d0e, [s * 0.17, -1.72, c * 0.17], [s * 0.2, -1.21, c * 0.2], 0.008);
    }
    const frame = b.bake(group);
    // Its light on the rim of the basket, which parts it from what is dark behind.
    const rim = new Parts(w);
    rim.ring(lit(0xc8501a, 0.5), 0, -1.688, 0, 0.17, 0.011, [RIGHT], 12);
    rim.bake(frame);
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
        (j < 2 ? 9.5 + 3 * w.uniforms.scene.value.y : 7) *
        Math.sign(x || 1) *
        (1 + 0.6 * smooth(14, 19, w.uniforms.scene.value.w) * (1 - smooth(24, 28, w.uniforms.scene.value.w)));
      group.position.set(
        x + room + (plan.two && j < 2 ? 0.86 : 1.36) * Math.sin(0.126 * t + motion[2] * 3),
        base + 0.346 * Math.sin(0.373 * t + 0.61 * j) + 0.22 * w.meter.drive,
        z + 0.91 * Math.sin(0.16 * t + v[3]),
      );
      // One that hangs before the line would seem to stand on a hood or a head: it
      // rises over that.
      if (j === 0 || companion) group.position.y += clear(group.position, scale, plan, w) * (1 - above);
      if (j === 0 || companion) group.position.y += (j ? 1.3 : 1.6) * loft.on * (1 - above);
      aloft[j].set(...group.position.toArray(), 1 / scale);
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
