import * as T from 'three';
import { fieldsGLSL } from './neural.js';
import { noiseGLSL } from './shaders.js';
import { shader, uniform } from './world.js';
import { clamp, mix, random, smooth } from './random.js';
import { company, herd, limbs } from './steam-bones.js';
import { steamPuffs } from './steam-puffs.js';

const { max } = Math;

const vertex = /* glsl */ `
uniform vec4 place; // where it is, and its size
uniform vec4 frame; // the part of its plane that is drawn: middle and half size
uniform vec4 stream;
uniform float way,chimney; // chimney: how far it is from the camera
uniform float fore; // and how far away the animal counts as being, for what covers it
varying vec2 q;
void main(){
  q=frame.xy+position.xy*frame.zw;
  vec4 eye=viewMatrix*vec4(place.xyz,1.);
  eye.xy+=vec2(q.x*way,q.y)*place.w;
  gl_Position=projectionMatrix*eye;
  // The foot of the smoke stands at its chimney, before the houses behind it.
  float up=clamp((q.y-stream.y)/max(.2,stream.w-stream.y),0.,1.);
  vec4 near=projectionMatrix*vec4(eye.xy,mix(-chimney+.3,-fore,smoothstep(.82,1.,up)),1.);
  gl_Position.z=near.z/near.w*gl_Position.w;
}
`;
const fragment = /* glsl */ `
${fieldsGLSL}
${noiseGLSL}
uniform int swellRow;
uniform float clock,form,shown,way;
uniform float flow; // how far it has gone: its steam is combed back along it
uniform vec4 line[${limbs}],girth[${limbs}];
uniform vec3 eye;
uniform vec4 mouth,strike;
uniform vec4 stream; // the chimney, and where the steam from it enters the animal
uniform vec2 breath; // how strongly the chimney smokes, and how wide it is
uniform vec2 slim; // how thick its legs may be, and below what they are legs
uniform float tied; // 1 while the steam still pours into it
uniform vec3 warm;
varying vec2 q;
void main(){
  // The steam rolls. Its edge is a heap of little clouds.
  vec4 swell=fieldAt(neuralA,swellRow,16,q*2.3+vec2(.35*clock,20.));
  vec2 drift=vec2(.3*clock+.55*flow,-.12*clock);
  float n0=noise(q*5.2+drift+.5*swell.xy);
  // Drawn out along the way it runs: vapor, not wool.
  vec2 grain=vec2(5.5,11.);
  float n1=noise(q*grain+1.7*drift+3.);
  float n2=noise(q*24.+2.6*drift+7.);
  float loose=mix(1.,.16,form);
  vec2 p=q+(.16*loose+.012)*vec2(n0-.5+.3*swell.x,noise(q*4.6-drift+11.)-.5+.3*swell.y)*2.;
  float d=9.,back=0.,wild=0.,front=9.,thick=.3;
  vec2 g=vec2(0.,1.),fold=g;
  for(int i=0;i<${limbs};i++){
    vec2 a=line[i].xy,b=line[i].zw-a,e=p-a;
    float h=clamp(dot(e,b)/max(1e-5,dot(b,b)),0.,1.);
    vec2 r=e-b*h;
    float l=length(r);
    vec4 w=girth[i];
    float far=l-mix(w.x,w.y,h);
    if(w.z<-.5){
      float u=clamp(.5+.5*(front-far)/.1,0.,1.);
      front=mix(front,far,u)-.1*u*(1.-u);
      fold=mix(fold,r/max(l,1e-4),u);
    }
    // Nearer limbs keep an outline of their own over the farther ones.
    float k=.022+.11*min(w.x,.3);
    float t=clamp(.5+.5*(d-far)/k,0.,1.);
    d=mix(d,far,t)-k*t*(1.-t);
    g=mix(g,r/max(l,1e-4),t);
    back=mix(back,w.z,t);
    wild=mix(wild,w.w,t);
    thick=mix(thick,mix(w.x,w.y,h),t);
  }
  // Legs are thin and firm: less of them is let go as cloud than of the body.
  float firm=form*smoothstep(slim.x,.47*slim.x,thick)*smoothstep(-.12,-.3,q.y-slim.y)*(1.-smoothstep(.1,.5,wild));
  float limb=d;
  // The steam of the chimney: it goes up in chuffs, bends and becomes the animal.
  float fume=0.,trail=0.;
  {
    vec2 span=stream.zw-stream.xy;
    float u=(q.y-stream.y)/max(.2,span.y),v=clamp(u,0.,1.);
    float bend=v*v*(3.-2.*v),slope=6.*v*(1.-v)*span.x/max(.2,span.y);
    float wide=mix(breath.y,.18,pow(v,.8))*(1.+.2*sin(14.*v-7.*clock));
    float rolls=noise(vec2(q.x*7.+3.,q.y*5.-2.6*clock));
    float x=q.x-mix(stream.x,stream.z,bend)+.16*v*(1.-v)*(noise(vec2(4.,q.y*2.-1.3*clock))-.5)*4.;
    float side=x/sqrt(1.+slope*slope),far=abs(side)-wide*(.75+.5*rolls);
    far=max(far,max(-u,u-1.)*max(.2,span.y))+.6*(1.-smoothstep(0.,.3,breath.x));
    fume=smoothstep(.05,-.10,far)*smoothstep(-.02,.03,u)*breath.x;
    // It ends inside the body, or, if there is none, it thins away.
    fume*=mix(1.-smoothstep(.35,.95,u),1.,shown*tied);
    // It passes behind the legs, and melts only into the body.
    float k=mix(.16,mix(.03,.16*tied,smoothstep(.72,1.,v)),form);
    float t=clamp(.5+.5*(d-far)/k,0.,1.);
    d=mix(d,far,t)-k*t*(1.-t);
    g=mix(g,vec2(sign(side)*min(1.,abs(side)/max(.02,wide)),.15),t);
    back=mix(back,.25,t);
    wild=mix(wild,.9,t);
    fume*=t;
    trail=t*form*v*(1.-smoothstep(.82,1.,v));
  }
  float curdle=(.45*n0+.35*n1+.2*n2-.5);
  float rough=(.022+.09*wild+.16*loose)*(1.-.45*firm);
  float depth=-d+rough*curdle*2.;
  float soft=.014+.05*wild+.10*loose;
  float body=smoothstep(-soft,soft*1.3,depth);
  // A thin breath hangs around it.
  float haze=.20*exp(-7.*max(0.,d))*smoothstep(0.,.3,n0)*shown*(1.-firm);
  // The night stands close round the legs, so that they show before the snow.
  float night=.42*firm*shown*exp(-13.*max(0.,limb));
  haze=max(haze,night);
  if(body+haze<.012)discard;
  float high=clamp(depth/.25,0.,1.);
  front+=.05*(n1-.5)+.03*(n2-.5);
  float over=smoothstep(.022,-.022,front)*form;
  high=mix(high,clamp(.12-front/.2,0.,1.),over);
  g=mix(g,fold,over);
  float up=sqrt(1.-sq(1.-high));
  vec2 lump=vec2(noise((q+vec2(.02,0.))*grain+1.7*drift+3.)-n1,noise((q+vec2(0.,.02))*grain+1.7*drift+3.)-n1)*1.5
    +vec2(noise((q+vec2(.01,0.))*24.+2.6*drift+7.)-n2,noise((q+vec2(0.,.01))*24.+2.6*drift+7.)-n2)*.45;
  vec3 n=normalize(vec3(g*(1.-up)*1.5-.55*lump,.2+up));
  n.x*=way;
  float moon=max(0.,dot(n,normalize(vec3(-.35,.8,.42))));
  float fire=max(0.,dot(n,normalize(vec3(.25,-.85,.35))));
  vec3 c=vec3(.10,.095,.225)+vec3(.52,.57,.84)*moon;
  c+=warm*fire*(.55+.45*smoothstep(.6,-1.,q.y));
  // Fire lights it from below where it leaves the chimney.
  c+=warm*.9*exp(-2.6*max(0.,q.y-stream.y))*fume;
  // The edge lets the light of the sky through.
  c+=vec3(.42,.46,.66)*sq(1.-high)*(.35+.65*smoothstep(-.6,.8,q.y))*(1.-.6*back);
  c*=1.-.40*max(0.,back)-.25*trail;
  c=mix(c,c*vec3(.46,.56,.95),firm*max(0.,back));
  // The shadow of what lies over it.
  c*=1.-.42*form*exp(-14.*max(0.,front))*(1.-over);
  c*=.88+.24*n1;
  // A hollow for the eye, with a star in it, and the line of the mouth.
  float look=length(q-eye.xy);
  float sees=smoothstep(.55,.95,form);
  c=mix(c,vec3(.035,.025,.085),sees*smoothstep(eye.z*1.25,eye.z*.85,look));
  c+=vec3(1.6,1.25,.75)*sees*smoothstep(eye.z*.45,eye.z*.18,length(q-eye.xy-vec2(.22,.32)*eye.z));
  vec2 m=mouth.zw-mouth.xy,e=q-mouth.xy;
  float lip=length(e-m*clamp(dot(e,m)/max(1e-5,dot(m,m)),0.,1.)-vec2(0.,-.02)*sin(3.*clamp(dot(e,m)/max(1e-5,dot(m,m)),0.,1.)));
  c*=1.-.62*sees*smoothstep(.017,.006,lip);
  // A beat runs through it as light.
  c*=1.+.22*strike.w*exp(-9.*sq(q.x+1.2-2.4*fract(.9*clock)));
  float a=body*max(mix(.66,.97,form)*(1.-.14*wild)*shown,.82*fume)*(1.-.5*trail)+haze*(1.-body)*shown;
  c=mix(mix(vec3(.30,.30,.52),vec3(.045,.05,.15),step(.001,night)*firm),c,body);
  gl_FragColor=vec4(c,a);
}
`;

// They run in one plane, so far behind the track, and stay where they are in the
// world when the camera glides or draws back.
const far = 19;
// The camera as a place in that plane is asked for by it.
const right = new T.Vector3(),
  up = new T.Vector3(),
  look = new T.Vector3();
// How high in the plane something at x has to be to stand `high` in the picture,
// from -1 to 1.
function level(camera, x, high) {
  const k = high / camera.projectionMatrix.elements[5],
    { x: ex, y: ey, z: ez } = camera.position;
  return (
    ey -
    ((up.x - k * look.x) * (x - ex) + (up.z - k * look.z) * (-far - ez)) / (up.y - k * look.y)
  );
}
// And where in it `side` lies, from -1 to 1 across the picture.
function abreast(camera, side, high) {
  const m = side / camera.projectionMatrix.elements[0],
    { x: ex, y: ey, z: ez } = camera.position;
  let x = ex;
  for (let i = 0; i < 3; i++)
    x =
      ex +
      (m * look.y * (level(camera, x, high) - ey) - (right.z - m * look.z) * (-far - ez)) /
        (right.x - m * look.x);
  return x;
}

// One of them, in the shape its herd gives it.
function performer(w, animal, puffs, fore, order) {
  const line = Array.from({ length: limbs }, () => new T.Vector4()),
    girth = Array.from({ length: limbs }, () => new T.Vector4());
  const controls = {
    ...w.uniforms,
    line: uniform(line),
    girth: uniform(girth),
    eye: uniform(new T.Vector3()),
    mouth: uniform(new T.Vector4()),
    place: uniform(new T.Vector4()),
    frame: uniform(new T.Vector4(0, 0, 2.35, 1.75)),
    stream: uniform(new T.Vector4(0, -2, 0, 0)),
    breath: uniform(new T.Vector2()),
    chimney: uniform(1),
    fore,
    warm: uniform(new T.Color(0.95, 0.42, 0.16)),
    way: uniform(1),
    form: uniform(0),
    shown: uniform(0),
    flow: uniform(0),
    slim: uniform(new T.Vector2(0.17, 0)),
    tied: uniform(1),
  };
  const mesh = new T.Mesh(
    new T.PlaneGeometry(2, 2, 1, 24),
    shader(controls, vertex, fragment, { transparent: true, depthWrite: false, side: T.DoubleSide }),
  );
  mesh.name = 'Steam animal';
  mesh.frustumCulled = false;
  mesh.renderOrder = order;
  mesh.visible = false;
  w.scene.add(mesh);
  const from = new T.Vector3(),
    at = new T.Vector3(),
    last = new T.Vector3(),
    foot = new T.Vector3(),
    course = new T.Vector3();
  let x = null, // where in the world it is; null until it is first drawn
    speed = 0, // how fast it means to go, in units of its drawing a second
    size = 1,
    then = 0, // the time of the last picture
    lit = 0, // since when its chimney smokes for it
    left = Infinity, // when the next one came
    halt = null, // where it is to stand
    ground = 0,
    shed = 0,
    fresh = true;
  const me = {
    animal,
    course,
    way: 1,
    house: null,
    along: -1, // how far across the picture it is: -1 and 1 are the edges
    get gone() {
      return !mesh.visible;
    },
    get x() {
      return x;
    },
    // place: where in the world it is born, if not by its chimney. lit: since when
    // that has smoked.
    begin(t, way, house, place = null, since = t) {
      Object.assign(me, { way, house, along: -1 });
      x = place;
      halt = null;
      left = Infinity;
      ground = shed = 0;
      fresh = true;
      lit = since;
      then = t;
      animal.begin(t);
    },
    // The next one has come; its smoke goes on from there if it has the same chimney.
    yield(t) {
      left = Math.min(left, t);
    },
    hide() {
      mesh.visible = false;
    },
    // Come to a stand as near to `wish` as it can in so many seconds. Says where,
    // or null if it cannot be near.
    meet(t, wish, seconds, give) {
      if (x === null || !animal.here(t)) return null;
      const unit = 0.8 * size * animal.state.scale,
        least = me.way * x + 1.45 * unit * animal.halt(),
        most = Math.max(least, me.way * x + unit * animal.range(t, seconds)),
        place = clamp(me.way * wish, least, most);
      if (Math.abs(place - me.way * wish) > give) return null;
      return (halt = me.way * place);
    },
    release() {
      halt = null;
      animal.hold(false);
    },
    step(t, dt, hit) {
      if (halt !== null)
        animal.hold(true, x === null ? 0 : (me.way * (halt - x)) / size / animal.state.scale);
      speed = animal.step(t, hit, dt, me.along);
      // Out of the picture it is gone.
      if (me.along > 1.35) animal.leave(t, false);
    },
    // high: where in the picture it runs. chimney, smoke, mouth: of its house.
    pose(t, view, duck) {
      const { camera } = w,
        { state } = animal,
        { way } = me,
        stack = view.chimney(me.house);
      size = view.size;
      // Its place goes on by its steps, by the picture and not by the step of the
      // simulation, which some screens outrun, and never the other way.
      if (x === null) {
        // The smoke of the chimney drifts back over the train and takes shape there,
        // all of it inside the picture.
        const side = from.copy(stack).project(camera).x,
          half = (1.4 * size * state.scale) / view.broad;
        x = abreast(camera, way * clamp(way * side - 0.55, half - 0.97, -0.3), view.high);
      } else x += way * speed * size * state.scale * clamp(t - then, 0, 0.1);
      then = t;
      last.copy(course);
      course.set(x, level(camera, x, view.high) - duck, -far);
      me.along = way * at.copy(course).project(camera).x;
      // It leaves the chimney small and grows on the way up.
      const age = animal.age(t),
        rise = smooth(0, 1.7, age),
        big = size * state.scale * mix(0.14, 1, rise);
      from.copy(stack);
      from.y += 0.3;
      at.lerpVectors(from, course, rise);
      const come = way * last.subVectors(course, last).dot(right);
      const step = fresh ? 0 : clamp(come / size / state.scale, 0, 0.3);
      fresh = false;
      ground += step;
      const s = animal.pose(t, step);
      const flow = view.smoke(me.house) * smooth(0, 1.2, t - lit) * (1 - smooth(0, 1.2, t - left));
      mesh.visible = s.fade > 0 || flow > 0;
      if (!mesh.visible) return;
      for (let i = 0; i < limbs; i++) {
        line[i].fromArray(s.line, 4 * i);
        girth[i].fromArray(s.girth, 4 * i);
      }
      controls.eye.value.fromArray(s.eye);
      controls.mouth.value.fromArray(s.mouth);
      controls.form.value = s.form;
      controls.shown.value = s.fade;
      controls.way.value = way;
      controls.flow.value = ground;
      controls.place.value.set(at.x, at.y, at.z, big);
      const [rx, ry] = s.root;
      controls.slim.value.set(s.slim, ry);
      // Each foot that comes down beats a puff out of the sky, which stays there.
      const put = (a, b) =>
        foot
          .copy(at)
          .addScaledVector(right, way * a * big)
          .addScaledVector(up, b * big);
      if (s.form > 0.5)
        for (const i of s.struck) {
          const [a, b] = s.hoofs[i];
          puffs.add(put(a, b), big * s.tread * (0.75 + 0.35 * s.fast), way);
        }
      s.struck.length = 0;
      // At a run it leaves shreds of itself behind.
      if (s.fast > 0.4 && s.form > 0.9 && ground > shed) {
        shed = ground + 0.45;
        puffs.add(put(rx - 0.1, ry + 0.15), 0.4 * big * s.fast, way, true);
      }
      // The chimney as it lies in the plane of the animal, seen from the camera.
      at.applyMatrix4(camera.matrixWorldInverse);
      from.copy(stack).applyMatrix4(camera.matrixWorldInverse);
      controls.chimney.value = -from.z;
      const near = at.z / from.z;
      const cx = ((from.x * near - at.x) * way) / big,
        cy = (from.y * near - at.y) / big;
      // Once it has its shape it lets go of the steam it came from, which draws
      // back to its chimney.
      const tied = 1 - smooth(2.1, 3.4, s.age),
        shows = flow * (1 - smooth(2.8, 3.7, Math.abs(cx))),
        low = Math.min(cy, ry - 0.7);
      controls.tied.value = tied;
      controls.stream.value.set(cx, low, mix(cx - 0.35, rx, tied), mix(low + 1, ry, tied));
      controls.breath.value.set(shows, (view.mouth(me.house) * near) / big);
      const reach = shows > 0 ? clamp(cx, -3.8, 3.8) : 0;
      const least = [Math.min(-2.35, reach - 0.6), Math.min(-1.75, shows > 0 ? cy - 0.2 : 0)],
        most = [Math.max(2.35, reach + 0.6), 1.75];
      controls.frame.value.set(
        (least[0] + most[0]) / 2,
        (least[1] + most[1]) / 2,
        (most[0] - least[0]) / 2,
        (most[1] - least[1]) / 2,
      );
    },
  };
  return me;
}

// Two of them share the stage: one may run out of the picture while the next one
// gathers behind it.
export function steamAnimals(w) {
  const fore = uniform(1),
    puffs = steamPuffs(w, fore),
    rng = random(w.seed ^ 0x571e4),
    shared = company(rng, w.gaits);
  let [front, old] = [7, 7.1].map((order) =>
    performer(w, herd(rng, w.gaits, shared), puffs, fore, order),
  );
  w.simulations.push((dt, air, t) => {
    const hit = air.accent.fresh && air.accent.strength > 0.55;
    for (const one of [old, front]) one.step(t, dt, hit);
    puffs.step(dt);
  });
  return {
    get front() {
      return front;
    },
    begin(t, way, house, place, since) {
      if (!front.gone) {
        [front, old] = [old, front];
        old.yield(old.house === house ? -Infinity : t);
      }
      front.begin(t, way, house, place, since ?? (old.house === house ? -Infinity : t));
    },
    // Another visit: nobody is left from the last one.
    empty() {
      for (const one of [front, old]) one.hide();
    },
    // Whether the next one, that goes `way`, may come: the last one has gone, or
    // is on its way out before it.
    ready: (t, way) =>
      old.gone &&
      (front.animal.over(t) ||
        front.along > 1.3 ||
        (front.way === way && front.along > 0.8 && front.animal.runs())),
    // The sky is wanted for something else.
    clear(t) {
      for (const one of [front, old])
        if (one.along < 0.05 || one.animal.age(t) < 2.5) one.animal.leave(t, false);
    },
    pose(t, view, duck) {
      const { camera } = w;
      camera.updateMatrixWorld();
      right.setFromMatrixColumn(camera.matrixWorld, 0);
      up.setFromMatrixColumn(camera.matrixWorld, 1);
      look.setFromMatrixColumn(camera.matrixWorld, 2).negate();
      fore.value = view.fore;
      old.pose(t, view, 0);
      front.pose(t, view, duck);
    },
  };
}
