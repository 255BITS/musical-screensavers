import * as T from 'three';
import { inscribe, wordsGLSL } from './words.js';
import { smooth } from '../random.js';
import { scatter, stageGLSL } from './stage.js';
import { shader, noCull, uniform } from '../world.js';

// A siphonophore, one animal made of many small bells on a single stem, swims
// into the dark beside the chandelier and leaves its stem lying in the shape of
// the words, tentacles hanging from it. In the end it lets go and they drift.
const slots = [
  [-0.36, 0.74],
  [0.4, 0.74],
  [-0.62, 0.4],
  [0.62, 0.4],
  [-0.62, -0.05],
  [0.62, -0.05],
  [-0.5, -0.45],
  [0.5, -0.45],
];
const glsl = /* glsl */ `
uniform vec3 wakeAt,wakeRight,wakeUp; // the middle of the line; one em along and up
uniform vec4 wakePen; // where the head is (ems), how much of it, seconds
// The water carries the stem: it sways and lies at more than one depth.
vec3 wakePlace(vec2 p){
  float x=p.x-.5*wordsBox.x;
  p.y+=.05*sin(1.1*x-1.3*swift)-.35*sq(x/max(wordsBox.x,1.));
  vec3 out_=normalize(cross(wakeRight,wakeUp));
  return wakeAt+wakeRight*x+wakeUp*(p.y-.32)+out_*length(wakeUp)*.9*sin(.55*x-.6*swift);
}
float brushed(float s){
  float on=smoothstep(0.,.09,wordsTake.x*1.09-s),off=smoothstep(0.,.45,wordsTake.y*1.45-s);
  return on*(1.-off);
}
`;

// troupe: the small jellies, which know what picture they have made.
export function wake(w, troupe) {
  const u = w.uniforms;
  u.wakeAt = uniform(new T.Vector3());
  u.wakeRight = uniform(new T.Vector3(1, 0, 0));
  u.wakeUp = uniform(new T.Vector3(0, 1, 0));
  u.wakePen = uniform(new T.Vector4());
  const p = new T.Vector3(),
    side = new T.Vector3(),
    top = new T.Vector3(),
    ahead = new T.Vector3(),
    aim = new T.Vector3();
  // The place in normalized screen coordinates, its size and what it would cover.
  let slot = slots[0],
    halfWide = 0.2,
    halfHigh = 0.05,
    depth = 14,
    em = 0.5,
    last = 0,
    clear = 0;
  // Screen boxes [x, y, half width, half height] of what may not be covered: the
  // chandelier with the stem it hangs from, the great bell, or the largest jelly.
  const boxes = () => {
    const hero = w.hero?.(),
      { great, lamps } = troupe.pictures,
      world = [];
    if (hero && !(great || lamps)) world.push([hero.at[0], hero.at[1], hero.radius, hero.radius * 1.2]);
    if (great) world.push([0, 0.4, 3, 3.3]);
    if (lamps) world.push([0, -0.55, 4.1, 2.8], [0, 5.4, 0.8, 3]);
    return world.map(([x, y, wide, high]) => {
      p.set(x, y, 0);
      const tall = Math.tan((w.camera.fov * Math.PI) / 360) * p.distanceTo(w.camera.position);
      p.project(w.camera);
      return [p.x, p.y, wide / tall / w.camera.aspect, high / tall];
    });
  };
  const over = (a, half, b, other) =>
    Math.max(0, Math.min(a + half, b + other) - Math.max(a - half, b - other));
  const cover = ([x, y], bodies) =>
    bodies.reduce(
      (all, [bx, by, wide, high]) => all + over(x, halfWide, bx, wide) * over(y, halfHigh, by, high),
      0,
    ) /
    (4 * halfWide * halfHigh);
  const words = inscribe(w, 'medusa', { rows: 2, longest: 30, seen: () => clear });
  w.updates.push(() => {
    const { camera } = w;
    const take = u.wordsTake.value,
      box = words.box;
    camera.updateMatrixWorld();
    const tall = Math.tan((camera.fov * Math.PI) / 360);
    if (take.z <= 0) {
      // Choose the darkest free place while nothing is written.
      depth = camera.position.length() + 3.5;
      em = Math.min(0.05 * 2, (0.84 * camera.aspect) / box.x) * tall * depth;
      halfWide = (box.x * em) / 2 / (tall * depth * camera.aspect);
      halfHigh = (box.y * em) / 2 / (tall * depth);
      const bodies = boxes();
      let best = 9;
      for (const [x, y] of slots) {
        // Clear of the stem the chandelier hangs from, and inside the picture.
        const head = (2 * em) / (tall * depth * camera.aspect),
          near = halfWide + 0.09 + (x < 0 ? head : 0);
        const at = [
          Math.sign(x) * Math.min(Math.max(Math.abs(x), near), 0.97 - halfWide - (x > 0 ? head : 0)),
          y,
        ];
        const score = cover(at, bodies) + 0.12 * Math.abs(at[0]);
        if (score < best - 0.02) {
          best = score;
          slot = at;
        }
      }
    }
    // It hangs in the water and drifts after whoever watches, far behind, so
    // that it is not a thing stuck to the glass.
    side.setFromMatrixColumn(camera.matrixWorld, 0);
    top.setFromMatrixColumn(camera.matrixWorld, 1);
    camera.getWorldDirection(ahead);
    aim
      .copy(camera.position)
      .addScaledVector(ahead, depth)
      .addScaledVector(side, slot[0] * tall * depth * camera.aspect)
      .addScaledVector(top, slot[1] * tall * depth);
    const follow = take.z > 0 ? -Math.expm1(-0.9 * Math.max(0, w.time - last)) : 1;
    last = w.time;
    u.wakeAt.value.lerp(aim, follow);
    u.wakeRight.value.lerp(aim.copy(side).multiplyScalar(em), follow);
    u.wakeUp.value.lerp(aim.copy(top).multiplyScalar(em), follow);
    p.copy(u.wakeAt.value).project(camera);
    // However the camera turns, none of it may leave the picture.
    if (take.z > 0) {
      const most = 0.97 - halfWide,
        over_ = Math.max(-most, Math.min(most, p.x)) - p.x;
      side.setFromMatrixColumn(camera.matrixWorld, 0);
      u.wakeAt.value.addScaledVector(side, over_ * tall * depth * camera.aspect);
      p.x += over_;
    }
    const inside =
      p.z < 1 && Math.abs(p.x) + halfWide < 0.99 && Math.abs(p.y) + halfHigh < 0.99 && p.y > -0.6;
    // A dragon goes everywhere: begin nothing new while one swims.
    clear = !inside ? 0 : Math.max(0, 1 - 2.5 * cover([p.x, p.y], boxes())) * (troupe.round ? 1 : 0.45);
    // The head is where the pen is, a little above, and rests past the end.
    if (take.z > 0) {
      const homes = u.wordsHomes.value.image.data,
        head = Math.min(1, take.x * 1.09);
      const first = Math.max(0, Math.min(1900, Math.round(head * 2047) - 100));
      let x = 0;
      for (let i = first; i < first + 148; i++) x += homes[4 * i];
      const done = smooth(0.8, 1, take.x),
        gone = take.y;
      u.wakePen.value.set(
        x / 148 + (box.x + 0.25 - x / 148) * done + 3 * gone * gone,
        0.55 - 0.3 * done + 0.08 * Math.sin(w.time * 1.7) + 1.4 * gone * gone,
        Math.min(1, take.x * 5) * (1 - gone),
        take.w + 3 * take.x,
      );
    }
  });
  const sheetOver = {
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.CustomBlending,
    blendSrc: T.OneFactor,
    blendDst: T.OneMinusSrcAlphaFactor,
  };
  // The stem itself: clear flesh with a bright skin, strung with small beads of
  // light, and under it the fine hanging threads it fishes with.
  const stem = noCull(
    new T.PlaneGeometry(1, 1, 160, 16),
    shader(
      u,
      `${stageGLSL}${wordsGLSL}${glsl}
      varying vec2 em_;
      void main(){
        em_=vec2(mix(-.4,wordsBox.x+.4,uv.x),wordsBox.y*(uv.y-.5)+.32-.45*(1.-uv.y));
        gl_Position=projectionMatrix*viewMatrix*vec4(wakePlace(em_),1.);
      }`,
      `${stageGLSL}${wordsGLSL}${glsl}
      varying vec2 em_;
      void main(){
        float aa=fwidth(em_.y);
        // Off, what was written comes apart into its bells.
        float loose=smoothstep(0.,1.,wordsTake.y);
        vec2 p=em_+loose*.3*(vec2(noise(em_*3.+7.),noise(em_*3.))-.5);
        // Each bell of the stem is a small round thing with a bright lip.
        vec2 cell=p*7.+.5*vec2(noise(p*4.),noise(p*4.+9.));
        vec2 id_=floor(cell);
        float luck=fract(sin(dot(id_,vec2(12.9898,78.233)))*4375.85);
        float r=length(fract(cell)-.5-.14*(vec2(luck,fract(luck*7.1))-.5));
        Words k=words(p);
        // Their round backs make the edge of a stroke uneven, never straight.
        k.d+=.022*(1.-smoothstep(.3,.62,r))-.012;
        float lit=brushed(k.s);
        float ink=inked(k,aa*1.2);
        float lip=smoothstep(.2,.36,r)*(1.-smoothstep(.4,.56,r));
        float heart=1.-smoothstep(.04,.2,r);
        float pulse=.5+.5*sin(swift*2.2-p.x*1.9+luck*2.);
        float skin=1.-smoothstep(.006,.04,k.d);
        vec3 violet=mix(dye[1],vec3(.75,.55,1.),.5);
        vec3 flesh=mix(vec3(.93,.74,.86),violet,.25+.45*luck);
        vec3 col=flesh*(.66+.18*pulse);
        col=mix(col,vec3(1.,.93,.95),max(lip*.8,skin*.55));
        col=mix(col,vec3(1.,.82,.5),heart*step(.55,luck)*(.6+.4*pulse));
        float a=ink*lit*(.72+.26*max(skin,max(lip,heart)))*(1.-.45*loose);
        col*=a;
        // Fishing threads curl down from whatever is above, each its own length,
        // a sting at the end of some.
        float column=floor(p.x*5.5),own=fract(sin(column*91.7)*431.3);
        float hang=0.;
        for(int i=1;i<=3;i++){
          float h=.125*float(i);
          float sway=(.01+.028*float(i))*sin(swift*1.7+column*2.4+float(i)*2.3);
          float x=abs(fract((p.x+sway)*5.5)-.5)/5.5;
          float reach=1.-smoothstep(own*.34+.06,own*.34+.2,h);
          if(reach<=0.)continue;
          Words over_=words(p+vec2(sway,h));
          float thread=(1.-smoothstep(.004,.02,x))*(.95-.17*float(i));
          thread+=(1.-smoothstep(.012,.04,x))*step(.6,own)*step(abs(float(i)-1.-floor(own*3.)),.5)*.5;
          hang=max(hang,clamp(over_.d/.03+.5,0.,1.)*thread*reach*brushed(over_.s));
        }
        hang=min(1.,hang)*(1.-ink)*(1.-loose);
        col+=mix(violet,vec3(1.,.8,.9),.4)*hang*.7;
        a+=hang*.6;
        if(a<.004)discard;
        gl_FragColor=vec4(col,a);
      }`,
      sheetOver,
    ),
    4,
  );
  w.scene.add(stem);
  // Bells that are not quite on the stem, nearer and farther than it.
  const sparks = scatter(
    w,
    520,
    `
    vec4 home=wordsHome((idx*197)%2048);
    float lit=brushed(home.z),luck=fract(id*.61803),other=fract(id*.754877);
    float away=smoothstep(0.,.45,wordsTake.y*1.45-home.z);
    vec2 q=home.xy+.03*vec2(sin(swift*.9+id),cos(swift*.7+id*1.7));
    q+=away*(vec2(.9,-.55)+2.2*vec2(luck-.5,other-.5)+vec2(.4*A.x,.3*B.y));
    float stray=step(.86,fract(id*.31831));
    q+=stray*vec2(luck-.5,other-.5)*vec2(.7,1.5);
    p=wakePlace(q)+normalize(cross(wakeRight,wakeUp))*length(wakeUp)*(other-.5)*(1.+3.*away);
    float blink=.55+.45*sin(swift*(1.3+2.*other)+id*3.1);
    size=length(wakeUp)*(.05+.13*pow(luck,5.));
    paint=mix(mix(dye[1],dye[2],.4),vec3(1.,.92,.85),.5*step(.7,other));
    alpha=(.25+.45*blink*blink+.35*away)*lit*(1.-.45*stray)*(1.-smoothstep(.6,1.,wordsTake.y));
  `,
    { points: true, code: wordsGLSL + glsl },
  );
  // Its head: a string of swimming bells, pulsing one after another, and the
  // last of the stem running back from them to the words.
  const jelly = noCull(
    new T.PlaneGeometry(1, 1),
    shader(
      u,
      `${stageGLSL}${wordsGLSL}${glsl}
      varying vec2 q;
      void main(){
        q=vec2(mix(-1.6,1.9,uv.x),mix(-1.1,1.7,uv.y));
        gl_Position=projectionMatrix*viewMatrix*vec4(wakePlace(wakePen.xy+q),1.);
      }`,
      `${stageGLSL}${wordsGLSL}${glsl}
      varying vec2 q;
      float ball(float x){return exp(-x*x);}
      void main(){
        vec3 violet=mix(dye[1],vec3(.75,.55,1.),.4),col=vec3(0.);
        float all=0.;
        for(int i=0;i<4;i++){
          float j=float(i),t=wakePen.w*4.2-j*1.3,squeeze=.5+.5*sin(t);
          vec2 at_=vec2(.95-.34*j,.62-.17*j+.06*sin(t));
          vec2 e=mat2(.77,.64,-.64,.77)*(q-at_);
          e/=vec2(.4-.07*squeeze,.34+.07*squeeze)*(1.-.13*j);
          float r=length(e),lower=smoothstep(-.5,-.3,e.y);
          float dome=(.14+.55*smoothstep(.5,1.,r))*(1.-smoothstep(.95,1.08,r))*lower;
          float ribs=pow(.5+.5*cos(atan(e.x,e.y+.5)*14.),6.)*(1.-smoothstep(.8,1.,r))*lower;
          float rim=ball((e.y+.36-.05*sin(e.x*14.))*11.)*(1.-smoothstep(.85,1.1,abs(e.x)));
          float a=clamp(dome*.85+ribs*.25+rim*.8,0.,1.);
          col=col*(1.-a)+mix(violet,vec3(1.,.86,.78),sat(rim+ribs*.5+.25*(1.-j/3.)))*a;
          all=all*(1.-a)+a;
        }
        // The stem, from the pen up into the bells.
        float s=clamp(q.x/1.,0.,1.);
        float line=abs(q.y-.62*s*s);
        float cord=(1.-smoothstep(.025,.06,line))*step(-.02,q.x)*step(q.x,1.)*(.55+.45*ball(sin(q.x*22.-wakePen.w*5.)*2.));
        col+=vec3(1.,.84,.8)*cord*(1.-all);
        all+=cord*(1.-all);
        // Long threads trail under the bells.
        float arms=0.;
        for(int i=0;i<6;i++){
          float k=float(i),s2=clamp((.5-.06*k-q.y)/1.3,0.,1.);
          float x=.1+.19*k-.55*s2*s2+.09*s2*sin(7.*s2-wakePen.w*3.+k*2.1);
          arms+=ball((q.x-x)*42.)*step(q.y,.5-.06*k)*(1.-s2)*smoothstep(-1.1,-.6,q.y);
        }
        arms=min(1.,arms)*.6;
        col+=violet*arms*(1.-all);
        all+=arms*(1.-all);
        float there=wakePen.z;
        if(all*there<.004)discard;
        gl_FragColor=vec4(col*there,all*there);
      }`,
      sheetOver,
    ),
    6,
  );
  w.scene.add(jelly);
  // Nothing is drawn while there is nothing to write.
  w.updates.push(() => {
    stem.visible = sparks.visible = jelly.visible = u.wordsTake.value.z > 0;
  });
}
