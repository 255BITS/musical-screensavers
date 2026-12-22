import * as T from 'three';
import { Parts, RIGHT, PI, gold, lit, metal, stone } from '../craft.js';
import { noiseGLSL, accents, solidFragment, solidVertex } from '../shaders.js';
import { fieldsGLSL } from '../neural.js';
import { mix, random } from '../random.js';
import { color, noCull, shader, uniform } from '../world.js';
import { instances } from './atmosphere.js';
import { display, sheet } from './midnight-digits.js';
import { floor } from './midnight-plan.js';
import { burstsGLSL } from './midnight-shells.js';

const sides = [-1, 1];
const goldLeaf = metal(0xffbe61, 0.82),
  dark = metal(0x1b2036, 0.35),
  copper = metal(0xd9844b, 0.72);
// Wall, trim and roof: warm limestone, blue slate, brick.
const masonry = [
  [0x4a3d4d, 0x8d7a77, 0x4f7f8c],
  [0x2f3a5c, 0x6d7da3, 0x54708f],
  [0x55333c, 0x9a6f63, 0x4d8a78],
];

// The light of one room. A house and its flying windows ask with the same key,
// so every pane keeps its own light on the whole trip.
export const roomGLSL = /* glsl */ `
vec3 roomLight(vec2 key,float all){
  float dice=hash21(key),dice2=hash21(key+17.3);
  vec3 warm=mix(vec3(1.,.50,.17),vec3(1.,.75,.42),dice2);
  return warm*mix(step(.47,dice)*(.30+.55*fract(dice*37.)),.75+.3*dice2,all);
}
`;

const facadeVertex = /* glsl */ `
attribute vec4 slab;
attribute vec4 grid;
attribute vec3 more;
varying vec3 pos,n,loc,span;
flat varying vec4 cells;
flat varying vec2 kind;
void main(){
  span=vec3(slab.z,slab.w,more.x);
  loc=position*span;
  cells=grid;
  kind=more.yz;
  n=mat3(modelMatrix)*normal;
  vec4 at=modelMatrix*vec4(loc+vec3(slab.x,slab.y,0.),1.);
  pos=at.xyz;
  gl_Position=projectionMatrix*viewMatrix*at;
}
`;
const facadeFragment = /* glsl */ `
${noiseGLSL}
${accents}
${fieldsGLSL}
${burstsGLSL}
${roomGLSL}
uniform int skylineRow;
uniform sampler2D page;
uniform vec3 wall,tint;
uniform vec4 town,own,act;
uniform float clock,bands[12];
varying vec3 pos,n,loc,span;
flat varying vec4 cells;
flat varying vec2 kind;
void main(){
  // town: how much the windows spell, how they dance, and the seconds since
  // the page was turned. own: how high the walls stand and how the engine burns.
  float up=pos.y-act.w;
  float hem=own.x-up+.3*(noise(vec2(pos.x+pos.z,up)*7.)-.5);
  if(hem<0.)discard;
  bool front=n.z>.5,side=abs(n.x)>.5;
  float across=front?loc.x:loc.z,wide=front?span.x:span.z;
  float h=loc.y,H=span.y;
  float grain=noise(vec2(across*9.+cells.w,h*5.));
  vec3 c=wall*(.24+.09*grain)*(front?1.:.62);
  if(n.y>.5)c=wall*.4;
  else{
    float cols=floor((front?cells.x:cells.y)+.5),rows=floor(cells.z+.5);
    vec2 pitch=vec2(wide/cols,(H-.16)/rows);
    vec2 g=vec2((across/wide+.5)*cols,h/pitch.y);
    vec2 id=min(floor(g),vec2(cols,rows)-1.),f=g-id;
    vec2 w=max(fwidth(g),vec2(.001));
    float open=step(g.y,rows);
    vec2 rim=vec2(.23,.17);
    vec2 a=smoothstep(rim-w*.7,rim+w*.7,f)*smoothstep(rim-w*.7,rim+w*.7,1.-f);
    float glass=a.x*a.y*open;
    float fine=smoothstep(.9,.4,max(w.x,w.y));
    glass=mix(.36*open,glass,fine);
    vec2 key=id+vec2(floor(cells.w+.5),front?0.:57.);
    float dice2=hash21(key+17.3);
    vec4 room=texelFetch(neuralA,fieldCell(skylineRow,int(hash21(key)*2047.)),0);
    // Slim piers run up the whole height, as on every tower of that age.
    float pier=smoothstep(.17,.06,min(f.x,1.-f.x));
    c*=1.+1.25*pier-.35*smoothstep(.25,.0,f.y)*(1.-pier);
    float ledge=smoothstep(H-.17,H-.15,h);
    c=mix(c,wall*.85,ledge);
    // Where is this window on the page?
    vec3 mid=pos;
    mid.y-=act.w;
    if(front)mid.x+=(.5-f.x)*pitch.x;
    mid.y+=(.5-f.y)*pitch.y;
    vec2 uv=(mid.xy-vec2(${sheet.x.toFixed(2)},${sheet.y.toFixed(2)}))/vec2(${sheet.w.toFixed(2)},${sheet.h.toFixed(2)});
    vec2 spell=front&&all(lessThan(abs(uv-.5),vec2(.5)))?texture2D(page,uv).rg:vec2(0.);
    float turnAt=.03+.20*dice2;
    float word=smoothstep(.42,.58,mix(spell.r,spell.g,smoothstep(turnAt,turnAt+.07,town.z)));
    vec3 light=roomLight(key,own.y);
    // Whole columns of rooms breathe with the music. Nobody flickers.
    float level=bands[int(mod(id.x+floor(cells.w*.37),12.))];
    light*=.78+.10*room.y+town.y*.75*level*smoothstep(1.1,.0,id.y/rows-.9*level);
    light=mix(light,tint*(.45+.5*light.g),.72*own.y);
    light*=1.-.80*town.x;
    float flare=exp(-5.*max(0.,town.z-turnAt));
    vec3 letter=vec3(1.,.62,.20);
    light+=town.x*word*mix(letter,vec3(1.,.90,.7),.35*flare)*(1.15+.3*(dice2-.5)+.9*flare);
    c+=town.x*word*letter*.30;
    // Curtains, a lamp lower down, and now and then somebody at the window.
    light*=1.-.42*(1.-f.y)*fine;
    if(dice2>.88){
      vec2 q=(f-vec2(.5,.33))*vec2(pitch.x/pitch.y,1.);
      float who=min(length(q-vec2(0.,.17))-.085,max(abs(q.x)-.11+.2*max(q.y,0.),abs(q.y+.08)-.17));
      light*=1.-.8*smoothstep(.03,-.02,who)*fine;
    }
    c=mix(c,vec3(.008,.012,.028)+.10*burstLight(pos,vec3(0.,0.,1.)),glass);
    c+=light*glass*1.55;
    // Floodlights on every terrace, in the color of the house.
    c+=(1.-glass)*tint*kind.x*(.10+.62*exp(-1.5*h))*(.35+1.1*pier+.5*grain);
    // The street is lit from below.
    c+=(1.-glass)*vec3(.46,.20,.07)*exp(-1.1*h)*(1.-kind.y);
  }
  c+=burstLight(pos,n)*(mix(vec3(dot(wall,vec3(.33))),wall,.6)*1.15+.012)*(.6+.8*grain);
  // The walls close behind the windows with a warm edge.
  c+=vec3(1.,.55,.18)*1.4*exp(-6.*hem)*step(own.x,30.);
  gl_FragColor=vec4(c,1.);
}
`;

// The masonry around the windows: lit by the shells and built up like them.
export function skinOf(w, own) {
  return Object.assign(Object.create(w), {
    material: shader(
      { ...w.uniforms, own },
      solidVertex,
      solidFragment
        .replace(
          'void main(){',
          `uniform vec4 own,act;\n${burstsGLSL}\nvoid main(){\n  float hem=own.x-(pos.y-act.w)+.3*(noise(vec2(pos.x+pos.z,pos.y)*7.)-.5);\n  if(hem<0.)discard;`,
        )
        // It stands in the light of its own town: lamps at its feet, night above.
        .replace(
          'vec3 outColor=base*diffuse;',
          `diffuse=diffuse*.36+(vec3(.95,.50,.24)*exp(-.42*max(0.,pos.y-act.w-.4))+vec3(.15,.12,.13))*(.3+.7*max(0.,n.z));
  vec3 outColor=base*diffuse;`,
        )
        .replace(
          'gl_FragColor=vec4(mix(',
          'outColor+=base*burstLight(pos,n)*.8+vec3(1.,.55,.18)*1.4*exp(-6.*hem)*step(own.x,30.);\n  gl_FragColor=vec4(mix(',
        ),
    ),
  });
}

// Halos have no walls to hide behind; they go out by themselves.
export const lamps = (root) => root.children.filter((part) => !part.isInstancedMesh);

// Bells under the floor and fins at the corners. Nobody asks what they are for
// until the house leaves.
export function engine(b, wide, deep, paint) {
  for (const x of [-0.29, 0, 0.29]) {
    b.cyl(copper, x * wide, -0.22, 0, 0.17 * wide, 0.5, null, 20, 0.5);
    b.ring(gold, x * wide, -0.46, 0, 0.165 * wide, 0.02, [RIGHT], 24);
  }
  for (const s of sides) {
    b.polygon(
      paint,
      [
        [s * (wide / 2 - 0.02), -0.02],
        [s * (wide / 2 + 0.24), -0.02],
        [s * (wide / 2 + 0.24), 0.55],
        [s * (wide / 2 + 0.08), 1.5],
        [s * (wide / 2 - 0.02), 2.1],
      ],
      deep / 2 - 0.16,
      0.16,
      0.02,
    );
  }
}

// Each roof returns the storeys under it: [width, foot, top] as shares.
const builders = {
  spire(b, o) {
    const { high: h, wide: w, deep: d } = o;
    const top = 0.9 * h;
    b.cyl(o.trim, 0, top + 0.2, 0, 0.2 * w, 0.4, null, 8, 0.8);
    b.cyl(lit(o.tint, 1.5), 0, top + 0.44, 0, 0.13 * w, 0.22, null, 8, 0.8);
    b.cyl(goldLeaf, 0, top + 0.62, 0, 0.17 * w, 0.14, null, 8, 0.3);
    b.cyl(goldLeaf, 0, top + 1.25, 0, 0.055, 1.3, null, 8, 0.12);
    b.lamp(0, top + 1.92, 0, 0.05, 0xffe7bb, 3, 8, 0.4, 0.3);
    return [
      [1, 0, 0.78, d],
      [0.72, 0.78, 0.85, 0.76 * d],
      [0.48, 0.85, 0.9, 0.52 * d],
    ];
  },
  crown(b, o) {
    // Steel arches one over the other, each with its own light.
    const { high: h, wide: w, deep: d } = o;
    const top = 0.84 * h;
    let y = top;
    for (let i = 0; i < 4; i++) {
      const r = w * (0.36 - 0.07 * i),
        t = h * 0.045;
      b.cyl(metal(0x8d9cc0, 0.75), 0, y + t / 2, 0, r, t, [0, PI / 8], 8, 0.8);
      b.cyl(lit(o.tint, 1.35), 0, y + 0.03, 0, r * 1.03, 0.045, [0, PI / 8], 8, 1);
      y += t;
    }
    b.cyl(metal(0xa9b8d8, 0.85), 0, y + 0.62, 0, 0.1 * w * 0.5, 1.24, null, 8, 0.05);
    b.lamp(0, y + 1.26, 0, 0.04, 0xffffff, 2.6, 7, 0.6, 0.3);
    return [
      [1, 0, 0.78, d],
      [0.8, 0.78, 0.84, 0.8 * d],
    ];
  },
  copper(b, o) {
    // A steep green roof with a lantern.
    const { high: h, wide: w, deep: d } = o;
    const top = 0.84 * h,
      t = 0.17 * h;
    b.box(o.trim, 0, top + 0.05, 0, w * 1.03, 0.1, d * 1.03);
    b.cyl(o.roof, 0, top + 0.1 + t / 2, 0, 0.66 * w, t, [0, PI / 4], 4, 0.16);
    for (const x of sides)
      b.rod(
        goldLeaf,
        [0.465 * w * x, top + 0.12, 0.47 * w],
        [0.08 * w * x, top + 0.1 + t, 0.08 * w],
        0.022,
        6,
      );
    for (const x of [-0.2, 0, 0.2]) {
      b.box(o.trim, x * w, top + 0.3, 0.39 * w, 0.2, 0.34, 0.2);
      b.box(lit(0xffc070, 1.2), x * w, top + 0.3, 0.39 * w + 0.11, 0.1, 0.2, 0.01);
    }
    b.cyl(lit(0xffc981, 1.35), 0, top + 0.24 + t, 0, 0.085 * w, 0.26, null, 8, 0.9);
    b.cyl(o.roof, 0, top + 0.54 + t, 0, 0.12 * w, 0.34, null, 8, 0.05);
    b.ball(goldLeaf, 0, top + 0.76 + t, 0, 0.045);
    return [[1, 0, 0.84, d]];
  },
  slab(b, o) {
    const { high: h, wide: w, deep: d } = o;
    b.box(lit(o.tint, 1.2), 0, 0.93 * h + 0.03, 0, w * 1.02, 0.045, d * 1.02);
    b.box(o.trim, 0, 0.93 * h + 0.17, 0, w * 0.5, 0.26, d * 0.5);
    for (const x of sides) b.cyl(dark, 0.32 * w * x, 0.93 * h + 0.55, 0, 0.025, 1 - 0.3 * x, null, 6, 0.4);
    b.lamp(-0.32 * w, 0.93 * h + 1.2, 0, 0.035, 0xff4a3c, 2, 7, 0.2);
    return [[1, 0, 0.93, d]];
  },
  twin(b, o) {
    const { high: h, wide: w, deep: d } = o;
    for (const x of sides) {
      b.cyl(o.roof, 0.3 * w * x, 0.88 * h + 0.28, 0, 0.27 * w, 0.56, [0, PI / 4], 4, 0.04);
      b.ball(goldLeaf, 0.3 * w * x, 0.88 * h + 0.6, 0, 0.045);
    }
    b.cyl(goldLeaf, 0, 0.79 * h, d * 0.4, 0.24, 0.05, [RIGHT], 28);
    b.cyl(lit(o.tint, 1.2), 0, 0.79 * h, d * 0.4 + 0.03, 0.2, 0.03, [RIGHT], 28);
    return [
      [1, 0, 0.74, d],
      [0.38, 0.74, 0.88, 0.7 * d, -0.3],
      [0.38, 0.74, 0.88, 0.7 * d, 0.3],
      [0.24, 0.74, 0.8, 0.5 * d],
    ];
  },
  dome(b, o) {
    const { high: h, wide: w, deep: d } = o;
    const top = 0.84 * h,
      r = 0.33 * w;
    b.cyl(o.trim, 0, top + 0.17, 0, r * 1.06, 0.34, null, 28);
    for (let i = 0; i < 9; i++) {
      const a = (PI * (i + 0.5)) / 9;
      b.box(
        lit(0xffc070, 1.25),
        r * 1.07 * Math.cos(a),
        top + 0.18,
        r * 1.07 * Math.sin(a),
        0.08,
        0.2,
        0.02,
        [0, RIGHT - a, 0],
      );
    }
    b.ball(o.roof, 0, top + 0.34, 0, r, r * 1.05, r, null, 28);
    for (let i = 0; i < 5; i++) {
      const a = (PI * (i + 0.5)) / 5;
      const p = (e) => [
        r * 1.02 * Math.cos(e) * Math.cos(a),
        top + 0.34 + r * 1.06 * Math.sin(e),
        r * 1.02 * Math.cos(e) * Math.sin(a),
      ];
      b.curve(goldLeaf, [p(0), p(0.5), p(1), p(1.45)], 0.018, false, 14, 5);
    }
    b.cyl(lit(0xffc981, 1.4), 0, top + 0.42 + r, 0, 0.09, 0.2, null, 10);
    b.cyl(goldLeaf, 0, top + 0.68 + r, 0, 0.11, 0.34, null, 10, 0.05);
    return [
      [1, 0, 0.77, d],
      [0.8, 0.77, 0.84, 0.8 * d],
    ];
  },
};

export function city(w, blocks) {
  const land = new T.Group();
  w.scene.add(land);
  const page = display();
  const town = uniform(new T.Vector4(0, 0, 9, 0));
  const box = new T.BoxGeometry().translate(0, 0.5, 0);
  const panes = []; // home, key and place on the globe of every window
  const towers = blocks.map((o, k) => {
    const own = uniform(new T.Vector4(40, 0, 0, 0));
    const group = new T.Group();
    group.position.set(o.x, floor, 0);
    land.add(group);
    const b = new Parts(skinOf(w, own), w.seed + k);
    const [wall, trim, roof] = masonry[o.stone];
    const storeys = builders[o.kind](b, { ...o, trim: stone(trim), roof: metal(roof, 0.2) });
    const slab = [],
      grid = [],
      more = [];
    let salt = o.salt;
    for (const [share, from, to, deep, off = 0] of storeys) {
      const wide = share * o.wide,
        high = (to - from) * o.high;
      const cols = Math.max(2, Math.round(wide / 0.3)),
        flank = Math.max(2, Math.round(deep / 0.3)),
        rows = Math.max(1, Math.round((high - 0.16) / 0.4));
      const x0 = off * o.wide,
        y0 = from * o.high;
      slab.push(x0, y0, wide, high);
      grid.push(cols, flank, rows, salt);
      more.push(deep, from > 0 ? 1 : 0.12, from > 0 ? 1 : 0);
      b.soft(stone(trim), x0, y0 + high, 0, wide + 0.1, 0.09, deep + 0.1, null, 0.03);
      const pitch = (high - 0.16) / rows;
      // Front and back become the outer globe, the flanks its heart.
      for (let j = 0; j < rows; j++) {
        const y = y0 + (j + 0.5) * pitch,
          v = y / o.high;
        for (let i = 0; i < cols; i++) {
          const u = (i + 0.5) / cols,
            x = x0 + (u - 0.5) * wide;
          panes.push([k, x, y, deep / 2, i + salt, j, 0.5 * u, v, 1]);
          panes.push([k, x, y, -deep / 2, i + salt + 23, j, 1 - 0.5 * u, v, 0]);
        }
        for (let i = 0; i < flank; i++) {
          const u = (i + 0.5) / flank,
            z = (u - 0.5) * deep;
          panes.push([k, x0 + wide / 2, y, z, i + salt, j + 57, 0.5 * u, v, -1]);
          panes.push([k, x0 - wide / 2, y, z, i + salt, j + 57, 0.5 + 0.5 * u, v, -1]);
        }
      }
      salt += 41;
    }
    b.soft(stone(trim), 0, 0.1, 0, o.wide + 0.16, 0.2, o.deep + 0.16, null, 0.03);
    engine(b, o.wide, o.deep, stone(trim));
    const glows = lamps(b.bake(group));
    group.add(
      noCull(
        instances(box, slab.length / 4, { slab: [slab, 4], grid: [grid, 4], more: [more, 3] }),
        shader(
          {
            ...w.uniforms,
            page: uniform(page.map),
            town,
            own,
            wall: uniform(color(wall)),
            tint: uniform(color(o.tint)),
          },
          facadeVertex,
          facadeFragment,
        ),
      ),
    );
    return { group, glows, own: own.value, high: o.high };
  });
  island(w, land, blocks);
  farShore(w);
  const { dispose } = w;
  w.dispose = () => {
    page.map.dispose();
    box.dispose();
    dispose?.call(w);
  };
  let turned = -9;
  return {
    land,
    towers,
    panes,
    // spell and dance are eased here, so callers may just say them.
    set(t, dt, { words = null, spell = 0, dance = 0 }) {
      if (words !== null && page.show(words)) turned = t;
      const v = town.value,
        k = -Math.expm1(-dt * 9);
      v.set(mix(v.x, spell, k), mix(v.y, dance, k * 0.3), t - turned, 0);
    },
  };
}

// The quay, its lamps and garlands, the launching places, and the people.
function island(w, land, blocks) {
  const skin = skinOf(w, uniform(new T.Vector4(40, 0, 0, 0)));
  const b = new Parts(skin, w.seed ^ 77);
  const front = 3.1,
    end = 15.6;
  b.box(stone(0x37324b), 0, -0.02, 0.5, 2 * end, 0.74, 2 * front - 1);
  b.soft(stone(0x857689), 0, floor - 0.04, front - 0.06, 2 * end + 0.1, 0.09, 0.26, null, 0.03);
  for (const s of sides) b.cyl(stone(0x37324b), s * end, -0.02, 0.5, front - 0.5, 0.74, null, 40);
  for (const o of blocks) {
    b.box(dark, o.x, floor + 0.015, 0, o.wide + 0.5, 0.03, o.deep + 0.5);
    b.box(goldLeaf, o.x, floor + 0.01, 0, o.wide + 0.58, 0.025, o.deep + 0.58);
  }
  for (let i = -9; i <= 9; i++) {
    const x = i * 1.68;
    b.cyl(dark, x, floor + 0.5, front - 0.3, 0.028, 1, null, 7);
    b.lamp(x, floor + 1.06, front - 0.3, 0.065, 0xffb35c, 2.7, 7.5, 0.4 + i);
    b.ring(gold, x + 0.84, 0.05, front + 0.01, 0.1, 0.02);
    // Bulbs between the lamps.
    if (i < 9)
      for (let j = 1; j < 8; j++) {
        const u = j / 8;
        b.lamp(x + 1.68 * u, floor + 1.02 - 1.1 * u * (1 - u), front - 0.3, 0.017, 0xffd08a, 2.2, 5, j + i);
      }
  }
  b.bake(land);
  // Everybody came to watch.
  const rng = random(w.seed ^ 0x77e);
  const who = [];
  for (let x = -15.2; x < 15.4; x += 0.15 + 0.4 * rng() * rng())
    who.push(x, 0.24 + 0.12 * rng(), 0.2 * rng(), rng());
  land.add(
    noCull(
      instances(new T.PlaneGeometry(1, 1).translate(0, 0.5, 0), who.length / 4, { who: [who, 4] }),
      shader(
        w.uniforms,
        /* glsl */ `
        attribute vec4 who;
        uniform float clock;
        uniform vec4 strike;
        varying vec2 st;
        varying vec3 pos;
        flat varying float dice;
        void main(){
          st=position.xy;dice=who.w;
          float hop=max(0.,sin(clock*(5.5+2.*who.w)+40.*who.w))*(.02+.07*strike.x*step(.4,who.w));
          pos=(modelMatrix*vec4(who.x+position.x*who.y*.62,${floor.toFixed(2)}+hop+position.y*who.y*1.35,${(front - 0.5).toFixed(2)}+who.z,1.)).xyz;
          gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
        }`,
        /* glsl */ `
        ${burstsGLSL}
        varying vec2 st;
        varying vec3 pos;
        flat varying float dice;
        void main(){
          vec2 q=st*vec2(1.,1.35)-vec2(0.,.0);
          float head=length((q-vec2(0.,.86))*vec2(1.25,1.))-.135;
          float body=max(abs(q.x)-.20-.10*smoothstep(.0,.55,q.y)*smoothstep(.72,.5,q.y),max(q.y-.70,-q.y));
          float arm=1.;
          if(dice>.55){vec2 a=vec2(abs(q.x)-.26,q.y-.62);float u=clamp(dot(a,vec2(.35,.94))/.5,0.,1.);arm=length(a-vec2(.35,.94)*.5*u)-.05;}
          float d=min(min(head,body),arm);
          if(d>0.)discard;
          vec3 coat=mix(vec3(.10,.035,.05),vec3(.03,.05,.11),fract(dice*13.));
          vec3 c=coat*.9+vec3(.5,.22,.07)*.10*smoothstep(-.09,0.,d);
          c+=burstLight(pos,vec3(0.,1.,0.))*smoothstep(-.16,0.,d)*.22;
          gl_FragColor=vec4(c,1.);
        }`,
        { side: T.DoubleSide },
      ),
      2,
    ),
  );
}

// A long low town on the other side of the harbor. It stays at home.
function farShore(w) {
  const net = w.models.nets.skyline,
    rng = random(w.seed ^ 0x3c3);
  const at = [],
    size = [];
  for (let row = 0; row < 3; row++)
    for (let x = -62; x < 62;) {
      const v = net.sample(rng, 0.25);
      const wide = 1.7 + 0.7 * v[0];
      const hill = 1 + 0.55 * Math.sin(x * 0.11 + 2 * v[7] * 0.2 + row) + 0.35 * Math.sin(x * 0.23 + 1);
      at.push(x + wide / 2, -46 + -4 * row, row, rng());
      size.push(wide, 1.7 + 1.15 * row + 1.25 * hill + 0.9 * v[1], 1.5);
      x += wide + 0.02;
    }
  w.scene.add(
    noCull(
      instances(new T.BoxGeometry().translate(0, 0.5, 0), at.length / 4, { at: [at, 4], size: [size, 3] }),
      shader(
        w.uniforms,
        /* glsl */ `
        attribute vec4 at;
        attribute vec3 size;
        varying vec3 loc,n;
        varying vec4 body;
        void main(){
          loc=position*size;n=normal;body=at;
          gl_Position=projectionMatrix*viewMatrix*vec4(loc+vec3(at.x,0.,at.y),1.);
        }`,
        /* glsl */ `
        ${noiseGLSL}
        ${burstsGLSL}
        varying vec3 loc,n;
        varying vec4 body;
        void main(){
          vec3 c=mix(vec3(.030,.030,.078),vec3(.052,.042,.105),body.z*.5);
          vec2 g=vec2(loc.x*3.4+body.w*70.,loc.y*2.9),id=floor(g),f=fract(g);
          float dice=hash21(id+floor(body.w*400.));
          vec2 a=smoothstep(vec2(.24,.2),vec2(.36,.32),f)*smoothstep(vec2(.24,.2),vec2(.36,.32),1.-f);
          if(n.z>.5)c+=vec3(1.,.55,.22)*a.x*a.y*step(.74,dice)*(.18+.35*fract(dice*31.))*(1.-.2*body.z);
          c+=vec3(.20,.085,.05)*exp(-1.3*loc.y);
          c+=burstLight(vec3(body.x+loc.x,loc.y,-20.),vec3(0.,0.,1.))*vec3(.02,.02,.035);
          gl_FragColor=vec4(c,1.);
        }`,
      ),
      -2,
    ),
  );
}
