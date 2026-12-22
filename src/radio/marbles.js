import * as T from 'three';
import { noCull, shader, uniform } from '../world.js';
import { clamp } from '../random.js';
import { gradual } from '../gradual.js';
import { additive, backdrop, batch, scatter, stageGLSL, studio } from './stage.js';
import { omens } from './dream.js';
import { Run, drums, flying, ring, drum } from './marble-run.js';
import { most, middle, half } from './marble-wire.js';

const f = (x) => x.toFixed(4);
const across = 1024,
  rows = most / across;
const balls = flying + 2;

// The hall at night: a ring of tall windows round a floor of polished stone.
const hallGLSL = /* glsl */ `
uniform float hits[${drums}];
uniform vec4 show;   // how far the drawing is, how bright, the beat, the parade
const float ROUND=17.;
vec3 window_(float a,float y){
  float k=floor(a*16./tau),x=(fract(a*16./tau)-.5)*6.67;
  vec3 night=mix(vec3(.012,.03,.085),vec3(.05,.045,.13),sat(y/12.));
  night+=dye[1]*.05*bell((y-2.5)*.35);
  vec2 cell=vec2(a*90.,y*5.3),star=fract(cell)-.5;
  float h=hash21(floor(cell)+7.);
  night+=vec3(.8,.9,1.)*step(.9,h)*smoothstep(.16,.0,length(star-.3*(vec2(h*57.,h*91.)-floor(vec2(h*57.,h*91.))-.5)))*(.25+.5*lightBand(int(h*119.)));
  // One of them has the moon in it.
  float moon=length(vec2(x-.4,y-8.6));
  if(mod(k,8.)==1.){
    night+=vec3(.9,.86,.72)*smoothstep(.86,.82,moon)*(.55-.2*noise(vec2(x,y)*2.6))+vec3(.2,.22,.32)*exp(-.9*moon);
  }
  // Round arches, bars, and a warm lamp on every pillar.
  float arch=y<8.?abs(x)-2.35:length(vec2(x,y-8.))-2.35;
  float pane=smoothstep(.05,-.05,arch)*smoothstep(1.3,1.4,y);
  float bars=smoothstep(.035,.075,abs(abs(x)-.8))*smoothstep(.035,.075,abs(fract((y-1.35)/1.68+.5)-.5)*1.68);
  float stone=noise(vec2(a*50.,y*3.));
  vec3 wall=vec3(.022,.014,.028)*(.7+.6*stone);
  float side=3.335-abs(x);
  vec2 lamp=vec2(side,y-6.1);
  float power=.7+.9*lightBand(int(mod(k+step(0.,x),12.)));
  wall+=vec3(1.,.5,.18)*(.16*exp(-.55*length(lamp*vec2(1.7,.7)))+1.4*smoothstep(.2,.1,length(lamp*vec2(1.,.55))))*power;
  wall+=vec3(.5,.27,.1)*.35*smoothstep(.1,.02,abs(arch-.16))*(.35+.4*exp(-.3*length(lamp)));
  wall*=.35+.65*smoothstep(14.,9.5,y);
  return mix(wall,night*(.12+.88*bars),pane);
}
// Over it all a dome of glass between brass ribs.
vec3 dome(vec3 ray){
  float a=atan(ray.x,ray.z)+pi,h=ray.y/(length(ray.xz)+.001),l=1./(1.+h);
  float rib=abs(fract(a*16./tau)-.5)*l,band=abs(fract(7.*l)-.5);
  vec3 c=mix(vec3(.035,.03,.11),vec3(.012,.03,.085),l*2.);
  vec2 cell=vec2(ray.x,ray.z)/(length(ray)+ray.y)*34.;
  float s=hash21(floor(cell)+3.);
  c+=vec3(.8,.9,1.)*step(.86,s)*smoothstep(.2,.02,length(fract(cell)-.5))*(.3+.6*lightBand(int(s*83.)));
  c=mix(vec3(.2,.1,.045),c,smoothstep(.006,.014,rib));
  return mix(vec3(.13,.065,.035),c,smoothstep(.02,.05,band));
}
// Where a ray ends, from anywhere: on the floor or on the far wall.
vec3 hall(vec3 eye,vec3 ray,bool deep){
  float a=dot(ray.xz,ray.xz)+1e-6,b=dot(eye.xz,ray.xz),c=dot(eye.xz,eye.xz)-ROUND*ROUND;
  float h=b*b-a*c;
  if(h<=0.)return vec3(.006,.005,.012);
  float t=(-b+sqrt(h))/a;
  vec3 p=eye+ray*t;
  if(ray.y<0.&&p.y<0.){
    float s=-eye.y/ray.y;
    vec2 q=eye.xz+ray.xz*s;
    float r=length(q),turn2=atan(q.x,q.y);
    float inlay=smoothstep(.05,.02,abs(r-3.6))+smoothstep(.05,.02,abs(r-7.6))+smoothstep(.04,.01,abs(fract(turn2*12./tau+.5)-.5)*r*.52)*step(7.6,r);
    vec3 c2=mix(vec3(.012,.01,.022),vec3(.03,.022,.04),noise(q*1.6)*step(.5,fract(turn2*6./tau+.5*step(7.6,r))));
    c2+=vec3(.5,.28,.09)*.25*sat(inlay);
    // Light that lies under the drums and under the wire.
    for(int i=0;i<${drums};i++){
      float w=float(i)*tau/${drums}.;
      c2+=ramp(float(i)/11.)*(.05+hits[i])*.5*exp(-1.3*length(q-${f(ring)}*vec2(sin(w),cos(w))));
    }
    c2+=mix(dye[0],dye[2],.5+.5*sin(turn2+swift*.2))*show.x*show.y*.09*exp(-.09*r*r);
    if(deep){
      vec3 up=vec3(ray.x,-ray.y,ray.z);
      vec3 from=vec3(q.x,0.,q.y);
      float bb=dot(q,ray.xz),cc=r*r-ROUND*ROUND;
      vec3 w=from+up*(-bb+sqrt(max(0.,bb*bb-a*cc)))/a;
      c2+=window_(atan(w.x,w.z)+pi,w.y)*(.18+.5*pow(1.-sat(-ray.y/length(ray)),5.));
    }
    return c2;
  }
  return mix(window_(atan(p.x,p.z)+pi,p.y),dome(vec3(p.x,p.y-9.,p.z)),smoothstep(12.6,12.9,p.y));
}
`;

const wireGLSL = /* glsl */ `
uniform highp sampler2D wire;
uniform vec4 facing;  // cosine and sine of the quarter, how far round, points
vec4 cell(int i,int k){return texelFetch(wire,ivec2(i&${across - 1},k*${rows}+(i>>10)),0);}
vec3 placed(vec3 p){return vec3(p.x*facing.x+p.z*facing.y,p.y,p.z*facing.x-p.x*facing.y);}
// It dances where it stands.
vec3 dancing(vec3 p){
  float h=max(0.,p.y-${f(middle - half)})/${f(2 * half)};
  p.y+=${f(2 * half)}*h*(.045*show.z-.012);
  float lean=(.1*sin(2.1*clock)+.2*show.z*sin(1.05*clock))*h*h;
  p.xz+=lean*vec2(facing.x+facing.y,facing.x-facing.y)*.7;
  return p;
}
`;

export const marbles = gradual(function* (models, seed) {
  const w = studio(models, seed, 'marbles', { bloom: 0.2, exposure: 1 });
  w.palette(
    [0xff4f6a, 0xffb22e, 0x24d6e8],
    [0x2ad0ff, 0xf0419f, 0xffb727],
    [0x37f0c0, 0x3f7bff, 0xff5f9a],
    [0xffc93a, 0xff5a3a, 0x8a5bff],
  );
  const u = w.uniforms;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const run = new Run(w.design, w.rng, still);
  yield;
  const omen = omens(w, {
    rest: 44,
    first: 20,
    rise: 0.6,
    hold: 12,
    fall: 0.6,
    ready: () => run.stage === 'draw' || run.stage === 'dance' || run.stage === 'show',
  });
  const map = new T.DataTexture(
    new Float32Array(4 * across * rows * 3),
    across,
    rows * 3,
    T.RGBAFormat,
    T.FloatType,
  );
  const thread = () => {
    const { points, marks, ways } = run.work;
    [points, marks, ways].forEach((list, k) => map.image.data.set(list, k * list.length));
    map.needsUpdate = true;
  };
  thread();
  const list = () => uniform(Array.from({ length: balls }, () => new T.Vector4()));
  Object.assign(u, {
    wire: uniform(map),
    facing: uniform(new T.Vector4()),
    show: uniform(new T.Vector4()),
    hits: uniform(run.hits),
    balls: list(),
    hues: uniform(new Float32Array(balls)),
  });
  const { dispose } = w;
  w.dispose = () => {
    map.dispose();
    dispose?.call(w);
  };
  let drift = 0;
  w.simulations.push((dt) => {
    run.step(dt, {
      attacks: w.meter.attacks,
      punch: w.meter.response.punch,
      rare: omen.value.x > 0 ? omen.value.y : -1,
    });
  });
  backdrop(
    w,
    /* glsl */ `
    ${hallGLSL}
    vec3 sky(vec3 ray,vec2 xy){
      vec3 c=hall(cameraPosition,normalize(ray),true);
      return c*(1.-.25*dot(xy,xy)*.3);
    }`,
  );
  yield;
  wires(w, true);
  kit(w);
  wires(w, false);
  yield;
  marblesOnIt(w);
  w.updates.push((_, k) => {
    if (run.swapped) {
      thread();
      run.swapped = false;
    }
    const now = run.read(k),
      a = (run.quarter * Math.PI) / 2;
    u.facing.value.set(Math.round(Math.cos(a)), Math.round(Math.sin(a)), now.turn, run.work.count);
    u.show.value.set(now.drawn, now.lit, run.beat, now.zoo);
    const v = w.movement.pose;
    drift = still ? 0 : 0.7 * Math.sin(0.4 * w.time) + 0.3 * v[4];
    const { eye, at, fov, bead } = run.camera(now, 1.62 / w.camera.aspect, [drift]);
    w.look(eye, at, fov);
    w.focus = w.camera.position.distanceTo(new T.Vector3(...at));
    w.aperture = 0;
    run.balls.forEach((ball, i) => {
      const t = Math.min(1, ball.u + (k / 30 - 1 / 30) / (ball.long ?? 1));
      const gone = ball.u >= 1 || t < 0;
      const p = ball.from.map((x, j) => x + (ball.to[j] - x) * t);
      u.balls.value[i].set(p[0], p[1] + 4 * ball.high * t * (1 - t) + 0.2, p[2], gone ? 0 : 0.17);
      u.hues.value[i] = ball.tint;
    });
    // The one that runs ahead of the light, and the one we ride behind.
    const lead = now.drawn > 0.001 && now.drawn < 0.999;
    u.balls.value[flying].set(...run.world(run.work.at(now.drawn)), lead ? 0.17 : 0);
    u.hues.value[flying] = now.drawn;
    u.balls.value[flying + 1].set(
      ...run.world(run.work.at(clamp((bead ?? 0) + 0.02))),
      bead === undefined ? 0 : 0.16,
    );
    u.hues.value[flying + 1] = 0.2;
  });
  return w;
});

// The wire, and the same again in the floor.
function wires(w, below) {
  const sides = below ? 6 : 12,
    index = [];
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(3 * most * sides), 3));
  for (let i = 0; i < most - 1; i++)
    for (let j = 0; j < sides; j++) {
      const a = i * sides + j,
        b = i * sides + ((j + 1) % sides);
      index.push(a, b, a + sides, b, b + sides, a + sides);
    }
  g.setIndex(index);
  w.scene.add(
    noCull(
      g,
      shader(
        w.uniforms,
        /* glsl */ `
        ${stageGLSL}
        ${hallGLSL}
        ${wireGLSL}
        varying vec3 at,nn;
        varying vec4 mark;
        void main(){
          int i=min(gl_VertexID/${sides},int(facing.w)-1);
          float a=float(gl_VertexID%${sides})*tau/${sides}.;
          vec4 p=cell(i,0);
          mark=cell(i,1);
          vec3 way=cell(i,2).xyz;
          vec3 b=normalize(cross(way,abs(way.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.))),c=cross(b,way);
          vec3 n=b*cos(a)+c*sin(a);
          // What only one of the drawings can use is hidden from the other.
          float only=mark.w<.5?1.:mark.w<1.5?1.-smoothstep(.75,1.,facing.z):smoothstep(0.,.25,facing.z);
          // Seen from close by it is finer.
          float thick=mix(.026,.052,smoothstep(3.,16.,distance(cameraPosition,placed(p.xyz))))*(1.+.25*show.z)*(.3+.7*smoothstep(.3,1.8,distance(cameraPosition,placed(p.xyz))));
          at=placed(dancing(p.xyz+n*thick*p.w*only));
          nn=placed(n);
          ${below ? 'at.y=-at.y;nn.y=-nn.y;' : ''}
          gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
        }
      `,
        /* glsl */ `
        ${stageGLSL}
        ${hallGLSL}
        ${wireGLSL}
        varying vec3 at,nn;
        varying vec4 mark;
        void main(){
          vec3 n=normalize(nn),v=normalize(cameraPosition-at),r=reflect(-v,n);
          float nv=sat(dot(n,v)),s=mix(mark.x,mark.y,smoothstep(.3,.7,facing.z));
          // Brass in the light of the lamps.
          float key=sat(dot(n,normalize(vec3(-.3,.8,.5))));
          vec3 brass=vec3(.95,.56,.2)*(.1+.36*key+.6*pow(sat(dot(r,normalize(vec3(-.35,.7,.6)))),12.));
          brass+=vec3(.95,.62,.3)*(.35*bell((r.y-.1)*5.)+.08);
          // Lit, it is a tube of light; a pulse runs along it with the music.
          float on=smoothstep(show.x+.001,show.x-.012,mark.x)*show.y;
          vec3 hue=ramp(sat(s),.5);
          hue=mix(hue,.55+.45*cos(tau*(s*1.6-.3*clock+vec3(0.,.33,.67))),.75*show.w);
          float pulse=pow(.5+.5*cos(tau*(s*5.-.7*clock)),14.);
          vec3 lit=hue*(1.15+1.1*lightBand(int(s*11.9))*.6+.9*show.z)*(.55+.6*nv);
          lit+=vec3(1.,.93,.82)*(.55*pow(nv,3.)+.9*pulse);
          float fresh=bell((show.x-mark.x)*22.)*step(mark.x,show.x)*step(show.x,.999);
          lit+=vec3(1.,.8,.5)*1.6*fresh;
          vec3 c=mix(brass,lit,on);
          ${below ? 'if(length(at.xz)>16.)discard;c*=.2*exp(.17*at.y);gl_FragColor=vec4(c,1.);' : 'gl_FragColor=vec4(c,1.);'}
        }
      `,
        below ? additive : {},
      ),
      below ? 1 : 0,
    ),
  );
}

// Twelve small drums in a ring, each with a lamp in it.
function kit(w) {
  const shape = [
    [0, 0.86],
    [0.6, 0.86],
    [0.66, 0.9],
    [0.7, 0.86],
    [0.7, 0.76],
    [0.655, 0.74],
    [0.61, 0.45],
    [0.655, 0.14],
    [0.7, 0.12],
    [0.7, 0.03],
    [0.6, 0],
  ].map(([x, y]) => new T.Vector2(x, y));
  const post = Array.from({ length: drums }, (_, i) => drum(i));
  w.uniforms.posts = uniform(post.map((p) => new T.Vector3(p[0], 0, p[2])));
  batch(
    w,
    new T.LatheGeometry(shape, 56),
    drums,
    /* glsl */ `
    float hit=hits[idx],l=length(position.xz);
    nn=normal;own=position;alpha=hit;
    if(position.y>.85&&l<.62){nn=vec3(0.,1.,0.);}
    p.y-=.07*hit*(1.-sq(min(1.,l/.6)))*cos(20.*hit)*step(.85,position.y);
    p+=posts[idx];
    paint=ramp(id/11.);
  `,
    {
      code: `uniform float hits[${drums}];uniform vec3 posts[${drums}];varying vec3 nn,own;`,
      fragmentCode: hallGLSL + 'varying vec3 nn,own;',
      fragment: /* glsl */ `
    vec3 n=normalize(nn),v=normalize(cameraPosition-at);
    if(dot(n,v)<0.)n=-n;
    vec3 r=reflect(-v,n);
    float key=sat(dot(n,normalize(vec3(-.3,.8,.5)))),l=length(own.xz),y=own.y;
    float shine=pow(sat(dot(r,normalize(vec3(-.35,.7,.6)))),16.);
    vec3 brass=vec3(.95,.56,.2)*(.07+.3*key+.8*shine+.3*bell((r.y-.1)*5.));
    vec3 c=paint*(.1+.3*key)+paint*paint*.12+vec3(1.)*.25*shine;
    // Lacquer with cords, between two hoops.
    float a=atan(own.x,own.z)*12./tau*1.5;
    float cord=smoothstep(.06,.02,abs(abs(fract(a)-.5)-.5*sat((y-.15)/.6))*.6);
    c=mix(c,vec3(1.,.88,.62)*(.2+.5*key),cord);
    if(y>.73||y<.15)c=brass;
    if(l<.61&&y>.8){
      float wave=bell((l/.6-1.1*(1.-alpha))*6.)*smoothstep(.03,.4,alpha);
      c=vec3(1.,.87,.68)*(.13+.24*key)+paint*(.12+1.7*alpha*alpha*bell(1.3*l)+1.1*wave);
    }
    gl_FragColor=vec4(c,1.);
  `,
    },
  );
  // A ring of light goes up from a drum that is struck.
  batch(
    w,
    new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
    drums,
    /* glsl */ `
    float hit=hits[idx];
    p=posts[idx]+vec3(0.,.95+.5*(1.-hit),0.)+position*(.65+1.*(1.-hit));
    paint=ramp(id/11.);alpha=hit*hit*.9;st=position.xz;
  `,
    {
      order: 4,
      code: `uniform float hits[${drums}];uniform vec3 posts[${drums}];`,
      material: additive,
      fragment: 'float l=length(st);gl_FragColor=vec4(paint,alpha*bell((l-.85)*14.));',
    },
  );
}

// Glass marbles: those that are thrown, and those that are threaded on the wire.
function marblesOnIt(w) {
  const strung = 300;
  const look = {
    fragmentCode: hallGLSL + 'varying vec3 nn,own;varying vec2 wake;',
    fragment: /* glsl */ `
    vec3 n=normalize(nn),v=normalize(cameraPosition-at);
    float nv=sat(dot(n,v));
    vec3 q=own;
    q.xy=turn(5.*wake.x)*q.xy;
    float ribbon=bell((q.x+.35*sin(3.*q.y+6.*wake.x))*3.2);
    vec3 r=reflect(-v,n);
    vec3 c=paint*(.25+.5*pow(1.-nv,1.5))+mix(paint,vec3(1.,.96,.9),.65)*ribbon*(.5+.6*nv);
    c=mix(c,paint*(.35+.75*nv),1.-wake.y);
    c+=paint*wake.y*(.5+nv*nv);
    c+=hall(at,r,false)*(.4+1.4*pow(1.-nv,3.));
    c+=vec3(1.,.96,.88)*1.6*smoothstep(.93,.97,dot(n,normalize(vec3(-.3,.75,.55)+v*.6)));
    gl_FragColor=vec4(c,1.);
  `,
  };
  batch(
    w,
    new T.SphereGeometry(1, 28, 18),
    balls,
    /* glsl */ `
    vec4 b=balls[idx];
    nn=normal;own=position;
    vec3 c=b.xyz;
    if(idx>=${flying})c=placed(dancing(vec3(c.x*facing.x-c.z*facing.y,c.y,c.z*facing.x+c.x*facing.y)));
    p=c+position*b.w;
    if(b.w<=0.)p=vec3(0.,-99.,0.);
    paint=ramp(hues[idx]);wake=vec2(clock+id,1.);
  `,
    {
      ...look,
      code: `${hallGLSL}${wireGLSL}uniform vec4 balls[${balls}];uniform float hues[${balls}];varying vec3 nn,own;varying vec2 wake;`,
    },
  );
  batch(
    w,
    new T.SphereGeometry(1, 26, 16),
    strung,
    /* glsl */ `
    // They roll along the wire that is lit. On a parade there is no end of them.
    float far=mod(id*${f(1 / strung)}*facing.w+(3.2+1.6*lightLevel.x)*clock,facing.w);
    int i=int(far),j=min(i+1,int(facing.w)-1);
    vec4 a=cell(i,0),b=cell(j,0),m=cell(i,1);
    float there=min(a.w,b.w)*step(m.x,show.x-.01)*show.y*step(m.w,.5);
    there*=max(step(mod(id,7.),.5),smoothstep(0.,.5,show.w-.5*hash21(vec2(id,3.))));
    float size=.105*there*(1.+.5*lightBand(int(mod(id,12.))));
    nn=normal;own=position;
    p=placed(dancing(mix(a.xyz,b.xyz,far-floor(far))));
    // One that comes too near the eye would hide the rest.
    size*=smoothstep(.4,2.2,distance(cameraPosition,p));
    p+=position*size;
    if(size<=0.)p=vec3(0.,-99.,0.);
    paint=ramp(fract(id*.382));
    wake=vec2(.5*clock+id,.35);
  `,
    { ...look, code: `${hallGLSL}${wireGLSL}varying vec3 nn,own;varying vec2 wake;` },
  );
  // Tails of light behind the thrown ones, and sparks where the light runs.
  scatter(
    w,
    360,
    /* glsl */ `
    int i=idx%${balls};
    float age=hash21(vec2(id,1.)),there=balls[i].w;
    vec3 loose=vec3(hash21(vec2(id,2.)),hash21(vec2(id,3.)),hash21(vec2(id,4.)))-.5;
    float life=fract(age+1.4*clock);
    p=balls[i].xyz+loose*(.15+1.1*life)+vec3(0.,-.7*life*life,0.);
    paint=mix(ramp(hues[i]),vec3(1.,.9,.6),.5);
    size=.05*(1.-life);
    alpha=step(.01,there)*(1.-life)*1.6;
  `,
    {
      points: true,
      code: `uniform vec4 balls[${balls}];uniform float hues[${balls}];`,
      order: 7,
    },
  );
}
