import * as T from 'three';
import { shader, noCull, uniform } from '../world.js';
import { clamp, mix, smooth } from '../random.js';
import { gradual } from '../gradual.js';
import { studio, stageGLSL, backdrop } from './stage.js';
import { omens } from './dream.js';
import { horizon } from './foresight.js';
import { Contact } from './contact.js';
import { Liquid, around, rows, samples, rim } from './ferro-shape.js';
import { relief, peopleGLSL } from './ferro-heads.js';
import { bristling, bristlingGLSL, spikes } from './ferro-words.js';

const f = (x) => x.toFixed(4);

// There is no window and no sky in this room, but the liquid shows one.
const worldGLSL = /* glsl */ `
uniform sampler2D guest;
uniform vec4 omen,scene_;
uniform vec3 moonAt;
vec3 nightSky(vec3 r){
  float up=max(0.,r.y),near=exp((dot(r,moonAt)-1.)*7.);
  vec3 low=mix(dye[2],vec3(1.,.62,.36),.35),deep=dye[1]*dye[1]*.1+vec3(.002,.005,.018);
  vec3 c=mix(deep,mix(dye[1],dye[0],.45)*.42,exp(-up*4.6));
  c=mix(c,low*1.05,exp(-up*12.));
  // Long clouds. The low ones have the last of the sun, the high ones the moon.
  vec2 q=r.xz/(up+.16);
  vec4 cloud=fieldAt(neuralA,field1,16,q*vec2(1.1,2.6)+vec2(.05,.02)*swift+salt);
  float bank=smoothstep(.0,.8,cloud.x+.5*cloud.y+.25*cloud.z);
  c+=bank*(mix(vec3(.6,.75,1.),dye[0],.4)*(.012+.3*near*near)+low*.7*exp(-up*7.));
  float m=dot(r,moonAt);
  float disc=smoothstep(.99580,.99594,m);
  // Seas, bright highlands, a few craters with rays, and a darker limb.
  vec2 face_=vec2(dot(r,normalize(vec3(-moonAt.z,0.,moonAt.x))),r.y-moonAt.y*m)*11.1;
  float seas=smoothstep(.42,.66,fbm(face_*1.9+salt+vec2(3.,8.)));
  float skin=.97-.36*seas+.16*(noise(face_*9.+salt)-.5)+.12*(noise(face_*23.)-.5);
  for(int i=0;i<5;i++){
    float k=float(i);
    vec2 q=face_-.72*vec2(sin(k*2.4+salt),cos(k*3.9+salt))*sqrt(.2+.16*k);
    float d=length(q)/(.075+.05*fract(k*.62+salt));
    float a=atan(q.y,q.x);
    skin+=.2*bell((d-1.)*3.5)*(.6+.4*sin(a+.8))-.14*smoothstep(1.,.5,d)+.13*exp(-.5*d)*pow(.5+.5*sin(9.*a+k),3.);
  }
  skin*=1.-.35*pow(sat(length(face_)),4.);
  c=mix(c,vec3(1.,.92,.78)*1.35*skin,disc)+vec3(1.,.9,.75)*(.3*exp((m-1.)*110.)+.03*near);
  // Stars, one in some of the cells of a cube.
  vec3 g=r*34.;
  vec3 cell=floor(g);
  float h=hash21(cell.xy+cell.z*17.3);
  vec3 at=fract(g)-.5;
  c+=(1.-disc)*step(.9,h)*exp(-dot(at,at)*60.)*smoothstep(.12,.5,up)*(1.2+.8*sin(40.*h+3.*clock));
  // Hills round the horizon.
  float ridge=.035+.05*noise(vec2(atan(r.x,-r.z)*4.+salt,1.))+.02*noise(vec2(atan(r.x,-r.z)*17.,4.));
  c=mix(c,deep*.4,smoothstep(ridge+.004,ridge-.004,r.y));
  return c;
}
// Somebody made of stars swims across it, who is only in the mirror.
uniform float spine[9]; // The midline of a filmed fish, head to tail.
float visitor(vec3 r){
  vec3 side=normalize(vec3(-moonAt.z,0.,moonAt.x)),top_=cross(side,moonAt);
  float t=fract(.034*clock+.2+.25*fract(salt))*2.-1.;
  vec2 q=vec2(dot(r,side),dot(r,top_))/max(.2,dot(r,moonAt));
  vec2 seat=vec2(.62*t,-.015+.05*sin(5.*t));
  // Upright for whoever looks into the dish, so upside down in its sky.
  q=turn(-.3*cos(5.*t))*(q-seat)/.17;
  q.y=-q.y;
  float s=clamp(1.-q.x,0.,2.)*4.;
  int k=int(min(s,7.));
  q.y-=2.*mix(spine[k],spine[k+1],s-float(k));
  if(any(greaterThan(abs(q),vec2(1.)))||dot(r,moonAt)<.2)return 0.;
  return texture2D(guest,q*.5+.5).r;
}
vec3 mirrored(vec3 r){
  vec3 c;
  if(r.y>0.){
    c=nightSky(r);
    // Bright in the sky and dark in front of the moon.
    float ink=visitor(r);
    c=mix(c+vec3(.75,.9,1.)*ink*(1.+.8*lightLevel.y),c*(1.-.8*ink),smoothstep(.9945,.996,dot(r,moonAt)));
  }
  else c=nightSky(normalize(vec3(r.x,-r.y+.02,r.z)))*vec3(.12,.13,.17);
  // Two lamps that do belong to the studio draw the edges of the spikes.
  float key=smoothstep(.13,.07,abs(r.x+.68))*smoothstep(-.3,.05,r.y)*smoothstep(.86,.7,r.y)*step(-.4,r.z);
  float back=smoothstep(.1,.05,abs(r.x-.76))*smoothstep(-.3,.05,r.y)*smoothstep(.86,.7,r.y)*step(-.4,r.z);
  c+=key*mix(dye[0],vec3(1.),.5)*1.9+back*mix(dye[2],vec3(1.),.3)*1.6;
  return c;
}
`;

// The outline of an animal, drawn by its point generator into a small map.
function starMap(net) {
  const size = 256,
    ink = new Float32Array(size * size),
    code = new Float32Array(2),
    out = new Float32Array(2);
  for (let i = 0; i < 9000; i++) {
    const row = i % net.count;
    code[0] = net.prior[2 * row] + 0.05 * Math.sin(i * 7.1);
    code[1] = net.prior[2 * row + 1] + 0.05 * Math.cos(i * 5.3);
    net.run(code, 0, out, 0);
    const x = Math.round((0.5 + 0.47 * out[0]) * size),
      y = Math.round((0.5 + 0.47 * out[1]) * size);
    if (x < 1 || y < 1 || x > size - 2 || y > size - 2) continue;
    ink[y * size + x] += 0.5;
  }
  const texture = new T.DataTexture(
    Uint8Array.from(ink, (v) => 255 * (1 - Math.exp(-0.6 * v))),
    size,
    size,
    T.RedFormat,
  );
  texture.minFilter = texture.magFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// One hexagon of skin with a spike in the middle.
function cell() {
  const g = new T.InstancedBufferGeometry(),
    xy = [0, 0, 0],
    faces = [],
    sides = 12;
  [0.14, 0.34, 0.66, 1].forEach((q, ring) => {
    for (let k = 0; k < sides; k++) {
      const a = (k * Math.PI) / 6,
        // Half as far as the next cell, in the direction of the flat sides.
        edge = 0.5 / Math.cos(((a + Math.PI / 6) % (Math.PI / 3)) - Math.PI / 6);
      xy.push(q * edge * Math.cos(a), q * edge * Math.sin(a), 0);
      const at = 1 + ring * sides + k,
        next = 1 + ring * sides + ((k + 1) % sides);
      if (!ring) faces.push(0, at, next);
      else faces.push(at - sides, at, next, at - sides, next, next - sides);
    }
  });
  g.setAttribute('position', new T.Float32BufferAttribute(xy, 3));
  g.setIndex(faces);
  return g;
}

function skin(w, liquid) {
  const geometry = cell();
  geometry.instanceCount = around * rows;
  const mesh = noCull(
    geometry,
    shader(
      w.uniforms,
      /* glsl */ `
      ${stageGLSL}
      uniform highp sampler2D lathe;
      uniform vec4 scene_,winding;
      varying vec3 at,nor,ta,tb;
      varying vec4 spike;
      varying vec3 lot;
      vec4 row(float v,int k){
        v=clamp(2.*v,0.,${f(samples - 1.01)});
        int i=int(v);
        return mix(texelFetch(lathe,ivec2(i,k),0),texelFetch(lathe,ivec2(i+1,k),0),v-float(i));
      }
      void main(){
        int j=gl_InstanceID/${around},k=gl_InstanceID%${around};
        float line=float(j),col=float(k)+.5*float(j&1);
        vec2 o=position.xy;
        float v=max(0.,line+o.y/.8660254);
        float a=(col+o.x)*tau/${f(around)}+winding.y;
        vec4 s=row(v,0),more=row(line,1);
        s.zw=normalize(s.zw);
        vec2 way=vec2(sin(a),cos(a));
        vec3 n=vec3(way.x*s.z,s.w,way.y*s.z);
        ta=vec3(way.y,0.,-way.x);
        tb=vec3(-way.x*s.w,s.z,-way.y*s.w);
        float turnOf=col*tau/${f(around)};
                // The thread of a screw, and the spikes stand on it.
        float ridge=.13*more.z;
        float lead=line*.33*winding.z-1.7*winding.w;
        float arms=.5+.5*sin(winding.x*turnOf+lead);
        float bent=(v-line)*.33*winding.z+winding.x*o.x*tau/${f(around)};
        float thread=winding.x*turnOf+lead+bent;
        vec4 grain=fieldAt(neuralB,field3,8,vec2(4.*sin(turnOf),4.*cos(turnOf)+.3*line)+.1*swift);
        float up=more.x*mix(1.,.1+1.3*smoothstep(.35,.85,arms),more.z)*(1.+.16*grain.x);
        up*=(1.+.3*partAt(1.,sat(line/60.),turnOf/tau))*min(more.w,9.);
        // A cell of a few dots on the screen would only flicker.
        up*=smoothstep(2.,10.,1600.*more.y/distance(cameraPosition,vec3(way.x*s.x,s.y,way.y*s.x)));
        float q=length(o)*2.;
        float x=sqrt(q*q+.0016);
        float tall=x<1.?pow(1.-x,2.1):0.;
        float slope=x<1.?-2.1*pow(1.-x,1.1)*q/x:0.;
        float size=more.y;
        // Heights are in cells, so the slope is the same for every size.
        at=vec3(way.x*s.x,s.y,way.y*s.x)+n*(up*tall*size*2.2+ridge*(.5+.5*sin(thread)));
        nor=n-ridge*.5*cos(thread)/size*(winding.x*tau/${f(around)}*ta+.33*winding.z/.866*tb);
        spike=vec4(q>0.?normalize(o):vec2(0.),slope*up*4.4,tall);
        lot=vec3(up,line,hash21(vec2(float(j),float(k))));
        gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
      }
    `,
      /* glsl */ `
      ${stageGLSL}
      ${worldGLSL}
      varying vec3 at,nor,ta,tb;
      varying vec4 spike;
      varying vec3 lot;
      void main(){
        vec3 v=normalize(cameraPosition-at);
        vec3 n=normalize(normalize(nor)-spike.z*(spike.x*normalize(ta)+spike.y*normalize(tb)));
        // The still liquid breathes a little.
        n=normalize(n+(.0008+.0012*mass.x)*sin(vec3(1.7,1.,1.4)*at.zxy+vec3(1.1,.9,1.3)*clock));
        float nv=sat(dot(n,v));
        vec3 r=reflect(-v,n);
        vec3 seen=mirrored(r);
        float fresnel=.6+.4*pow(1.-nv,4.);
        // Down between the spikes there is only liquid to be seen.
        float deep=mix(1.,.16+.84*smoothstep(0.,.42,spike.w),sat(lot.x*1.1));
        // Oil on it: a thin film with a color for every angle.
        vec3 film=.5+.5*cos(tau*(.9*nv+.12*lot.x+vec3(0.,.33,.67))+3.*movement.z);
        vec3 c=seen*fresnel*deep;
        c+=ramp(film.x)*film*.05*(1.-nv)*deep;
        float edge=pow(1.-nv,3.);
        c+=edge*deep*mix(dye[0],dye[2],smoothstep(-.6,.6,n.x))*(.5+.45*lightLevel.y);
        // A note lights the tips that belong to it.
        c+=mix(dye[2],vec3(1.),.4)*smoothstep(.55,.95,spike.w)*lot.x*(.1+.5*glintHit.x);
        // On the great moment all of them flare.
        float flare=smoothstep(.2,.9,spike.w)*min(lot.x,2.5)*foretold.y;
        c+=.17*flare*mix(dye[0],dye[2],smoothstep(-.5,.5,n.x));
        // Either the vase has the light or the two beside it.
        c*=1.-.97*scene_.w*smoothstep(.02,.3,at.y);
        gl_FragColor=vec4(c,1.);
      }
    `,
      { side: T.DoubleSide, forceSinglePass: true },
    ),
  );
  w.scene.add(mesh);
  w.updates.push(() => (geometry.instanceCount = around * liquid.used));
}

// The dish it lies in and the black table under that.
function dish(w) {
  const profile = [
    [rim - 0.06, -0.05],
    [rim - 0.02, 0.05],
    [rim + 0.05, 0.09],
    [rim + 0.13, 0.08],
    [rim + 0.17, 0.02],
    [rim + 0.1, -0.12],
    [rim - 0.15, -0.3],
    [rim - 0.5, -0.4],
  ].map(([r, y]) => new T.Vector2(r, y));
  const vert = /* glsl */ `
    varying vec3 at,nor;
    void main(){
      at=position;nor=normal;
      gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
    }
  `;
  w.scene.add(
    noCull(
      new T.LatheGeometry(profile, 160),
      shader(
        w.uniforms,
        vert,
        /* glsl */ `
        ${stageGLSL}
        ${worldGLSL}
        varying vec3 at,nor;
        void main(){
          vec3 v=normalize(cameraPosition-at),n=normalize(nor);
          if(dot(n,v)<0.)n=-n;
          float a=atan(at.x,at.z);
          // A machined scale, twelve long marks and four short ones between.
          float mark=smoothstep(.44,.47,abs(fract(a*60./tau)-.5))*step(.07,at.y);
          vec3 r=reflect(-v,normalize(n+vec3(0.,.02*sin(at.y*900.),0.)));
          vec3 metal=mix(vec3(.93,.8,.62),vec3(.8,.84,.92),.4);
          float soft=bell((r.x+.6)*3.)+.7*bell((r.x-.7)*3.4)+.35*smoothstep(.2,1.,r.y);
          vec3 c=metal*(.035+.55*soft*mix(dye[0],dye[2],smoothstep(-.6,.6,r.x)));
          c+=metal*.5*pow(1.-sat(dot(n,v)),3.)*mix(dye[0],dye[2],smoothstep(-.6,.6,at.x));
          c*=1.-.8*mark;
          gl_FragColor=vec4(c,1.);
        }
      `,
        { side: T.DoubleSide, forceSinglePass: true },
      ),
    ),
    noCull(
      new T.CircleGeometry(24, 96).rotateX(-Math.PI / 2).translate(0, -0.42, 0),
      shader(
        w.uniforms,
        vert,
        /* glsl */ `
        ${stageGLSL}
        ${worldGLSL}
        ${bristlingGLSL}
        varying vec3 at,nor;
        void main(){
          vec3 v=normalize(at-cameraPosition),r=reflect(v,vec3(0.,1.,0.));
          float d=length(at.xz);
          vec4 grain=fieldAt(neuralA,field1,16,at.xz*1.3);
          float shade=smoothstep(${f(rim - 0.3)},${f(rim + 1.5)},d);
          vec3 side=mix(dye[0],dye[2],smoothstep(-.8,.8,at.x/(2.+d)));
          float back=exp(-2.6*abs(r.y-.05));
          vec3 c=vec3(.004,.004,.009)+side*back*(.12+.03*grain.x)*shade;
          c+=side*.05*exp(-1.3*max(0.,d-${f(rim)}))*shade;
          // The two who talk light the table too.
          c+=side*.3*scene_.z*back*shade;
          gl_FragColor=bristle(at,vec4(c,smoothstep(mix(11.,5.5,scene_.z),mix(4.5,2.8,scene_.z),d)));
        }
      `,
        { transparent: true, depthWrite: false },
      ),
      -10,
    ),
  );
}

// Lit from within the room: a pool of liquid that a magnet pulls into towers and
// crowns. Its rarest shape is a vase, until the light moves behind it. Then two
// people have been there all along.
export const ferro = gradual(function* (models, seed) {
  const w = studio(models, seed, 'ferro', { bloom: 0.12, exposure: 0.95 });
  w.palette(
    [0x1daafb, 0x4a2be0, 0xff8a3a],
    [0x18e4d8, 0x2447d8, 0xff4a5c],
    [0xff5b9a, 0x3a34c9, 0xffb648],
    [0x6fd0ff, 0x7a24c4, 0xff5a36],
  );
  const u = w.uniforms;
  const omen = omens(w, {
    rest: 38,
    first: 16,
    rise: 2.4,
    hold: 13.6,
    fall: 1.8,
    // The vase never takes the place of the drop, nor of what bursts out of it.
    ready: () => !(w.foresight?.until < horizon) && !(liquid.blown < 4) && !writing(),
  });
  const touch = new Contact(models, seed);
  const liquid = new Liquid(w.design, touch);
  // A title is waiting for the table, or lies on it.
  const writing = () => !!(w.inscription?.due || w.inscription?.live);
  const lathe = new T.DataTexture(new Float32Array(samples * 8), samples, 2, T.RGBAFormat, T.FloatType);
  u.lathe = uniform(lathe);
  u.scene_ = uniform(new T.Vector4());
  u.winding = uniform(new T.Vector4(liquid.arms, 0, liquid.hand, 0));
  u.moonAt = uniform(new T.Vector3());
  const guests = ['whale', 'dragon', 'greatfish', 'mermaid'];
  u.guest = uniform(starMap(models.nets[guests[Math.floor(4 * w.rng())]]));
  const fish = w.gaits.swimmer({ mode: 'Carangiform', speed: 0.8, length: 1 });
  u.spine = uniform(new Float32Array(9));
  let swum = 0;
  yield;
  const { data, size } = yield* relief();
  const people = new T.DataTexture(data, ...size, T.RGBAFormat);
  people.minFilter = people.magFilter = T.LinearFilter;
  people.needsUpdate = true;
  u.people = uniform(people);
  u.pair = uniform(new T.Vector4());
  u.candle = uniform(new T.Vector4(0.8, 2, -0.3, 1));
  const { dispose } = w;
  w.dispose = () => {
    lathe.dispose();
    touch.dispose();
    people.dispose();
    u.guest.value.dispose();
    dispose?.call(w);
  };
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const tick = (dt) => {
    const { response, resonance, low, mid } = w.meter;
    liquid.step(dt, {
      punch: response.punch,
      bands: resonance,
      voice: 0.75 * mid + 0.55 * response.punch[1] - 0.2 * low,
      rare: omen.value.y,
      calm: still.matches,
      hold: writing(),
      foresight: w.foresight,
    });
  };
  for (let i = 0; i < 12; i++) tick(1 / 30);
  w.simulations.push(tick);
  backdrop(
    w,
    peopleGLSL +
      /* glsl */ `
    uniform vec4 scene_;
    vec3 sky(vec3 ray,vec2 xy){
      // A plain dark wall with a cold light on one side and a warm one on the other.
      vec3 side=mix(dye[0],dye[2],smoothstep(-.9,.9,xy.x));
      float r=length((xy-vec2(0.,.05))*vec2(.62,1.));
      vec3 c=side*(.028+.13*bell(1.5*r))+vec3(.004,.004,.012);
      vec4 mist=fieldAt(neuralB,field2,8,xy*1.1+.04*swift);
      c*=.9+.12*mist.x;
      if(scene_.z>0.)c=c*(1.-.7*scene_.z)+portrait(ray);
      return c;
    }
  `,
  );
  let tall = 0;
  bristling(w, () => ({ tall, vase: liquid.view.vase }));
  dish(w);
  skin(w, liquid);
  spikes(w, worldGLSL);
  w.updates.push((_, fraction) => {
    const { image } = lathe;
    for (let i = 0; i < image.data.length; i++)
      image.data[i] = mix(liquid.last[i], liquid.table[i], fraction);
    lathe.needsUpdate = true;
    // It beats as it goes, a third of its length a second.
    fish.advance(0.32 * (w.time - swum));
    swum = w.time;
    for (let i = 0; i < 9; i++) u.spine.value[i] = fish.y(i / 8);
    const { tower, ball, crown, pagoda, vase, drop } = liquid.view,
      v = w.movement.pose,
      t = w.time;
    // First a vase. The light goes behind it, and there are two profiles, thin
    // as a crescent. It comes round to the front: two faces, asleep. They open
    // their eyes, and in the end they close them again for a reason.
    const age = liquid.rare,
      faces = smooth(3.1, 4.4, age) * smooth(17, 15.6, age) * Number(age >= 0);
    const round = smooth(4.8, 7.4, age),
      blink = smooth(0.13, 0, Math.abs(age - 10.2));
    const awake = smooth(7.9, 8.5, age) * (1 - blink) * smooth(12.4, 11.5, age);
    const { low, high } = w.movement,
      play = still.matches ? 0.3 : 1;
    u.pair.value.set(faces * smooth(0.3, 0.8, vase), awake, liquid.close, liquid.tilt);
    u.candle.value.set(
      mix(0.62, 0.85, round),
      2.1 + play * (0.5 * (high - low) + 0.28 * Math.sin(0.5 * t)),
      mix(-0.34, 0.95, round) + 0.12 * play * Math.sin(0.37 * t),
      mix(1.5, 2.7, round) * (0.88 + 0.22 * u.mass.value[0] + 0.16 * u.punch.value[0]),
    );
    u.scene_.value.set(tower, ball, vase, vase * faces);
    u.winding.value.y = 0.05 * t * liquid.hand;
    u.winding.value.w = liquid.climb;
    tall = Math.max(tower, ball, crown * 0.75, pagoda, vase, drop);
    const sway = (still.matches ? 0.3 : 1) * (1 - 0.95 * vase);
    const turn = sway * (0.3 * Math.sin(0.13 * t) + 0.16 * v[4]);
    const rise =
      0.56 + 0.07 * v[5] * sway - 0.27 * Math.max(tower, ball, pagoda, drop) - 0.1 * crown - 0.53 * vase;
    // From farther away with a longer lens an outline is a true outline.
    const far =
      6.5 +
      0.4 * v[6] * (1 - vase) +
      1.2 * tower +
      1 * ball +
      0.9 * (pagoda + drop) +
      0.6 * crown +
      6.6 * vase +
      3.6 * liquid.growth * tall;
    const y = mix(-0.1, 1.42, tall) + 0.72 * vase;
    w.view(
      [
        far * Math.cos(rise) * Math.sin(turn),
        y + far * Math.sin(rise),
        far * Math.cos(rise) * Math.cos(turn),
      ],
      [0.12 * v[7] * sway, y, 0],
      mix(37, 23, vase),
      1.1,
    );
    // Hang the moon where the still liquid throws it at the viewer.
    const lift = 0.7 + 0.035 * v[8] + 0.042 * v[5] * sway,
      swing = -turn * 0.45 + 0.13 * Math.sin(0.09 * t);
    u.moonAt.value.set(Math.sin(swing) * Math.cos(lift), Math.sin(lift), -Math.cos(swing) * Math.cos(lift));
  });
  w.hero = () => ({ at: [0, 0, 0], radius: rim, normal: [0, 1, 0], turn: 0.05 * w.time * liquid.hand });
  return w;
});
