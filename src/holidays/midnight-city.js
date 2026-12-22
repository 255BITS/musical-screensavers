import * as T from 'three';
import { Parts, brass, gold, lit, metal, stone } from '../craft.js';
import { noiseGLSL, accents } from '../shaders.js';
import { fieldsGLSL } from '../neural.js';
import { clamp, mix, smooth } from '../random.js';
import { noCull, shader, uniform } from '../world.js';
import { instances } from './atmosphere.js';
import { climbs, flock, flockGLSL, row as second } from './midnight-flock.js';
import { burstsGLSL } from './midnight-shells.js';

// The windows of the whole town are one display. It hangs in a plane just
// behind the quay, and every window looks up its own place on it as seen from
// the chair of the viewer, so a number runs over near and far roofs unbroken.
const sheet = { x: -13.6, y: 0.5, w: 28, h: 11.2, z: -12.4 };

// Numerals of one bold stroke, in a box of 100 by 150.
const strokes = [
  'M50 13C82 13 86 45 86 75C86 105 82 137 50 137C18 137 14 105 14 75C14 45 18 13 50 13Z',
  'M22 38L54 14L54 137M22 137L86 137',
  'M14 46C14 2 86 2 86 46C86 80 14 104 14 137L88 137',
  'M14 28C34 4 84 6 82 42C81 66 62 72 42 72C66 72 87 80 87 104C87 144 34 146 11 120',
  'M70 138L70 14L12 98L92 98',
  'M82 14L25 14L20 68C42 54 87 58 87 97C87 144 34 146 12 120',
  'M80 24C52 2 13 26 13 88C13 122 29 137 50 137C72 137 87 121 87 98C87 74 71 61 50 61C29 61 13 78 13 98',
  'M12 14L88 14C62 56 46 96 42 138',
  'M50 13C76 13 82 28 82 42C82 58 68 69 50 72C30 75 13 85 13 106C13 127 28 137 50 137C72 137 87 127 87 106C87 85 70 75 50 72C32 69 18 58 18 42C18 28 24 13 50 13Z',
  'M20 126C48 148 87 124 87 62C87 28 71 13 50 13C28 13 13 29 13 52C13 76 29 89 50 89C71 89 87 72 87 52',
];

function display() {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 256;
  const c = canvas.getContext('2d', { willReadFrequently: true });
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.NoColorSpace;
  map.generateMipmaps = false;
  map.minFilter = T.LinearFilter;
  const k = canvas.width / sheet.w;
  let last = '';
  // The old picture stays in the red channel while the new one comes in.
  function write(words, colour) {
    if (!words) return;
    const big = words.length < 3;
    const tall = [8.7, 5.6, 4.3, 4.3][words.length - 1],
      gap = 0.5,
      each = tall / 1.5;
    const across = big ? each : 2.85;
    const width = words.length * across + (words.length - 1) * gap;
    const left = (big ? -2.2 : -0.8) - width / 2;
    c.strokeStyle = colour;
    c.lineJoin = c.lineCap = 'round';
    for (const [i, digit] of [...words].entries()) {
      c.setTransform(
        (k * across) / 100,
        0,
        0,
        (k * tall) / 150,
        k * (left + i * (across + gap) - sheet.x),
        canvas.height - k * (tall + 0.45),
      );
      c.lineWidth = big ? 25 : 26;
      c.stroke(new Path2D(strokes[digit]));
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
  }
  return {
    map,
    show(words) {
      if (words === last) return false;
      c.globalCompositeOperation = 'source-over';
      c.fillStyle = '#000';
      c.fillRect(0, 0, canvas.width, canvas.height);
      c.globalCompositeOperation = 'lighter';
      write(last, '#f00');
      write(words, '#0f0');
      last = words;
      map.needsUpdate = true;
      return true;
    },
  };
}

const cityVertex = /* glsl */ `
attribute vec4 home;
attribute vec4 build;
${flockGLSL}
varying vec3 pos,n,loc;
flat varying vec4 body;
varying vec3 span;
varying float aloft;
void main(){
  aloft=0.;
  float tall=build.x,feet=0.;
  if(build.w>0.){
    int k=int(build.w)-1;
    float s=(since-flock[k].z)/${climbs.toFixed(2)};
    vec2 up=rise(k,since);
    feet=up.x;
    aloft=muster.x*smoothstep(-.7,.1,since-flock[k].z)*step(s,.9999);
    if(muster.x>0.&&s>=1.){feet=0.;tall=min(tall,16.*muster.y);}
  }
  span=vec3(home.z,tall,home.w);
  loc=position*span;
  pos=loc+vec3(home.x,feet,home.y);
  n=normal;
  body=build;
  gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
}
`;
const cityFragment = /* glsl */ `
${noiseGLSL}
${accents}
${fieldsGLSL}
${burstsGLSL}
uniform int skylineRow;
uniform sampler2D page;
uniform vec3 chair;
uniform vec4 town;
uniform vec4 mood;
uniform float joy;
uniform float clock,bands[12];
varying vec3 pos,n,loc,span;
flat varying vec4 body;
varying float aloft;
vec3 wheel(float h){return .5+.5*cos(6.2832*(h+vec3(0.,.67,.33)));}
void main(){
  // town: how much the windows spell, dance and sleep, and the seconds since
  // the page was turned. mood: tint of the letters, and the seconds of show.
  float style=floor(body.y),seed=body.z;
  vec3 stone=mix(vec3(.030,.044,.088),vec3(.082,.050,.066),fract(seed*7.3));
  stone=mix(stone,vec3(.034,.062,.082),step(.72,fract(seed*3.7)));
  bool front=n.z>.5,side=abs(n.x)>.5;
  float across=front?loc.x:loc.z,wide=front?span.x:span.z;
  float h=loc.y,H=span.y;
  vec3 c=stone;
  float grain=noise(vec2(across*9.+seed*40.,h*5.));
  c*=.8+.35*grain;
  if(n.y>.5)c*=1.5;
  else{
    vec2 pitch=style<.5?vec2(.30,.40):style<1.5?vec2(.245,.36):vec2(.36,.43);
    float cols=max(2.,floor(wide/pitch.x)),rows=floor((H-.32)/pitch.y);
    vec2 g=vec2((across/wide+.5)*cols,(h-.12)/pitch.y);
    vec2 id=floor(g),f=fract(g);
    vec2 w=max(fwidth(g),vec2(.001));
    float open=step(0.,id.y)*step(id.y,rows-1.);
    vec2 rim=style<.5?vec2(.21,.19):style<1.5?vec2(.09,.14):vec2(.25,.12);
    vec2 a=smoothstep(rim-w*.7,rim+w*.7,f)*smoothstep(rim-w*.7,rim+w*.7,1.-f);
    float glass=a.x*a.y*open;
    // Far away a row of windows melts into its average.
    float fine=smoothstep(.75,.3,max(w.x,w.y));
    glass=mix((1.-2.*rim.x)*(1.-2.*rim.y)*open,glass,fine);
    float mull=style<1.5?1.:smoothstep(.0,.05+w.x,abs(f.x-.5));
    vec2 key=id+floor(seed*vec2(331.,617.))+(side?vec2(57.,13.):vec2(0.));
    float dice=hash21(key),dice2=hash21(key+17.3);
    vec4 room=texelFetch(neuralA,fieldCell(skylineRow,int(dice*2047.)),0);
    // Piers, floors and a parapet catch the light of the sky.
    float pier=style>1.5?smoothstep(.13,.07,min(f.x,1.-f.x)):0.;
    c*=1.+.9*pier+.35*smoothstep(.1,.02,f.y)*fine;
    c+=stone*1.6*smoothstep(H-.26,H-.22,h);
    // Where is this window on the page?
    vec3 mid=pos;
    if(front)mid.x+=(.5-f.x)*wide/cols;
    mid.y+=(.5-f.y)*pitch.y;
    vec3 ray=mid-chair;
    vec2 at=chair.xy+ray.xy*(${sheet.z.toFixed(2)}-chair.z)/ray.z;
    vec2 uv=(at-vec2(${sheet.x.toFixed(2)},${sheet.y.toFixed(2)}))/vec2(${sheet.w.toFixed(2)},${sheet.h.toFixed(2)});
    vec2 spell=front&&all(lessThan(abs(uv-.5),vec2(.5)))?texture2D(page,uv).rg:vec2(0.);
    float turnAt=.03+.20*dice;
    float word=smoothstep(.42,.58,mix(spell.r,spell.g,smoothstep(turnAt,turnAt+.07,town.w)));
    // A few people are still at home.
    float home=step(.80-.05*room.x,dice)*(.10+.07*room.y);
    vec3 warm=mix(vec3(1.,.42,.10),vec3(1.,.70,.33),dice2);
    warm=mix(warm,vec3(.30,.55,1.),step(.93,dice2));
    vec3 light=warm*home*(1.-.72*town.x);
    // Letters burn in gold, a little uneven, with a flare as they arrive.
    float flare=exp(-5.*max(0.,town.w-turnAt));
    light+=town.x*word*mix(mood.rgb,vec3(1.,.93,.8),.35*flare)*(.95+.24*(dice-.5)+1.5*flare);
    // Slits and wide panes have to write equally well, so the wall glows along.
    c+=town.x*word*mood.rgb*.42;
    // Every house is a column of the music.
    float col=floor((pos.x-loc.x)*.9+seed*3.);
    float level=bands[int(mod(col+floor(id.x*.34),12.))];
    float lane=(id.y+.5)/rows;
    float up=smoothstep(.02,-.02,lane-(.10+.95*level));
    vec3 party=wheel(.03*col+.2*lane+.03*mood.w);
    party=mix(party,vec3(1.,.66,.26),.4);
    // Not through the figures of the year.
    party*=1.-.9*town.x*step(abs(at.x+.8),7.2)*step(at.y,5.3);
    light+=town.y*party*(up*(.75+.35*dice)+.05)*step(.13,dice2);
    // At the height of it nobody is asleep: color runs through every window.
    float swell=.5+.5*sin(pos.x*.42+.5*pos.y-2.1*mood.w);
    vec3 crowd=mix(vec3(1.,.72,.36),wheel(.012*pos.x-.05*mood.w+.02*pos.y),.34+.3*swell)*(.22+.75*swell*swell)*(.7+.6*dice);
    light+=joy*crowd*(1.-.86*town.x*max(word,step(abs(at.x+.8),7.2)*step(at.y,5.3)));
    // Someone dances at every tenth window.
    if(dice2>.86){
      vec2 q=(f-vec2(.5+.12*sin(clock*3.+40.*dice)*town.y,.36))*vec2(pitch.x/pitch.y,1.);
      float who=min(length(q-vec2(0.,.17))-.085,max(abs(q.x)-.11+.2*max(q.y,0.),abs(q.y+.08)-.17));
      light*=1.-.85*smoothstep(.03,-.02,who)*fine;
    }
    light*=1.-.35*(1.-f.y)*fine;
    light*=1.-.985*town.z;
    light+=aloft*mix(vec3(1.,.5,.12),wheel(seed),.35)*(.7+.5*dice);
    c=mix(c,vec3(.010,.016,.034),glass);
    c+=light*glass*mull*1.5;
    // The street is lit from below.
    c+=vec3(.42,.19,.07)*exp(-.95*h)*(1.-.8*town.z)*(1.-glass);
  }
  c+=aloft*vec3(.5,.2,.05)*exp(-.5*h);
  // Shells light the walls that face them, and flash in the panes.
  c+=burstLight(pos,n)*(mix(vec3(dot(stone,vec3(.33))),stone,.6)*5.2+.02)*(.6+.8*grain);
  float haze=smoothstep(26.,62.,distance(pos,cameraPosition));
  c=mix(c,vec3(.030,.032,.085)+.35*burstLight(pos,vec3(0.,0.,1.))*.05,haze*.8);
  gl_FragColor=vec4(c,1.);
}
`;

// Tall in the middle for the numerals, lower towards the greeting.
const profile = (x) =>
  5.1 + 5.6 * smooth(-13, -8.5, x) * (1 - smooth(3.4, 7.8, x)) + 1.1 * Math.exp(-((x + 15) ** 2) / 14);

export function city(w, rng) {
  const net = w.models.nets.skyline;
  const home = [],
    build = [];
  const b = new Parts(w, w.seed);
  const roof = metal(0x141828, 0.25),
    warm = lit(0xffb060, 1.5);
  for (let row = 0; row < 4; row++) {
    const z = -13.4 - row * 3.1;
    const far = 1 + row * 0.095;
    for (let x = -31 - 2 * row; x < 32 + 2 * row;) {
      const p = net.sample(rng, 0.231);
      const width = 1.75 + 0.62 * p[0] + 0.2 * row,
        deep = 2.1 + 0.4 * p[5];
      const at = x + width / 2;
      const base = profile(at / far) * far;
      const ragged = row === 0 ? 0.72 + 0.15 * p[1] : row < 3 ? 0.95 + 0.1 * p[1] : 1.02 + 0.2 * p[1];
      let h = clamp(base * ragged, 2.6, 14.5);
      const style = Math.floor(clamp(1.5 + 1.6 * p[2], 0, 2.99)),
        seed = 0.02 + 0.96 * rng();
      const wedding = p[7] > 0 && row > 0;
      if (wedding) h *= 0.9;
      home.push(at, z, width, deep);
      build.push(h, style, seed, 0);
      let top = h,
        w_ = width,
        d_ = deep;
      if (wedding)
        for (let j = 0; j < 2; j++) {
          w_ *= 0.72;
          d_ *= 0.76;
          const more = 0.7 + 0.32 * p[3];
          home.push(at, z, w_, d_);
          build.push((top += more), style, seed + 0.007 * (j + 1), 0);
        }
      const f = z + d_ / 2;
      if (p[6] > 0.32 || row === 3) {
        b.cyl(roof, at, top + 0.55, z, 0.055, 1.1, null, 6, 0.3);
        b.lamp(at, top + 1.12, z, 0.045, 0xff4a3c, 2.6, 8, 7 * seed);
      } else if (p[4] > 0.15) {
        // A water tank on legs.
        b.cyl(stone(0x33251f), at, top + 0.5, z, 0.26, 0.5, null, 14);
        b.cyl(roof, at, top + 0.86, z, 0.29, 0.24, null, 14, 0.05);
        for (const s of [-1, 1]) b.box(roof, at + 0.17 * s, top + 0.14, z, 0.04, 0.3, 0.04);
      } else {
        b.box(roof, at + 0.2 * p[1], top + 0.1, z, 0.42 * w_, 0.22, 0.5 * d_);
      }
      if (row === 0 && p[3] > 0.25) b.box(warm, at, top - 0.02, f + 0.02, w_ * 0.96, 0.035, 0.03);
      x += width + (row === 0 ? 0.1 + 0.08 * p[6] : 0.02);
    }
  }
  for (const [k, [x, h]] of flock.entries())
    for (const [j, [wide, tall]] of [
      [2.3, 0.74],
      [1.6, 0.88],
      [0.8, 1],
    ].entries()) {
      home.push(x, second, wide, Math.min(0.9, 0.5 * wide));
      build.push(h * tall, 1, 0.08 + 0.13 * k + 0.01 * j, k + 1);
    }
  // A stone quay with lamps along the water.
  const quay = -10.6;
  b.box(stone(0x2a2740), 0, 0.12, quay, 76, 0.5, 1.5);
  b.box(metal(0x51466a, 0.5), 0, 0.4, quay + 0.72, 76, 0.07, 0.12);
  for (let i = -23; i <= 23; i++) {
    const x = i * 1.55 + 0.7;
    b.cyl(roof, x, 0.86, quay + 0.5, 0.035, 1, null, 7);
    b.lamp(x, 1.42, quay + 0.5, 0.07, 0xffb35c, 2.9, 7.5, 0.4 + i);
    b.ring(gold, x, 0.13, quay + 0.79, 0.1, 0.02);
    if (i % 3 === 0) b.box(brass, x + 0.77, 0.2, quay + 0.78, 0.5, 0.05, 0.04);
  }
  b.bake();
  const page = display();
  const chair = uniform(new T.Vector3()),
    town = uniform(new T.Vector4(0, 0, 0, 9)),
    mood = uniform(new T.Vector4(1, 0.6, 0.2, 0)),
    joy = uniform(0);
  const box = new T.BoxGeometry().translate(0, 0.5, 0);
  const g = instances(box, home.length / 4, { home: [home, 4], build: [build, 4] });
  w.scene.add(
    noCull(
      g,
      shader({ ...w.uniforms, page: uniform(page.map), chair, town, mood, joy }, cityVertex, cityFragment),
    ),
  );
  const { dispose } = w;
  w.dispose = () => {
    page.map.dispose();
    dispose?.call(w);
  };
  let turned = -9;
  return {
    // spell, dance and sleep are eased here, so callers may just say them.
    set(t, dt, { words = null, spell = 0, dance = 0, sleep = 0, tint, all = 0 }) {
      if (words !== null && page.show(words)) turned = t;
      const v = town.value,
        k = -Math.expm1(-dt * 9);
      v.set(mix(v.x, spell, k), mix(v.y, dance, k * 0.35), mix(v.z, sleep, k), t - turned);
      joy.value = mix(joy.value, all, k * 0.2);
      if (tint) mood.value.setX(tint[0]).setY(tint[1]).setZ(tint[2]);
      mood.value.w = t;
      chair.value.copy(w.camera.position);
    },
  };
}
