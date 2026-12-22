import * as T from 'three';
import { noCull, shader, uniform } from '../world.js';
import { clamp } from '../random.js';
import { gradual } from '../gradual.js';
import { additive, backdrop, batch, scatter, stageGLSL, studio } from './stage.js';
import { omens } from './dream.js';
import { Run, size } from './marble-run.js';
import { middle, most, seated } from './marble-wire.js';

const across = 1024,
  rows = most / across;
const guests = 4; // the eyes of a row
const balls = seated + 2 + guests;
const f = (x) => x.toFixed(3);

// An empty studio at night. Two lamps, one in front and one at the side, throw
// the shadow of the wire on two walls.
const roomGLSL = /* glsl */ `
uniform vec4 facing;  // cosine and sine of the quarter, how far round, light of the lamps
uniform vec4 show;    // the line from and to, the beat, a row or not
uniform vec3 lamps[2];
const float WALL=9.;
vec3 placed(vec3 p){return vec3(p.x*facing.x+p.z*facing.y,p.y,p.z*facing.x-p.x*facing.y);}
vec3 lifted(vec3 p){return vec3(p.x*facing.x-p.z*facing.y,p.y,p.z*facing.x+p.x*facing.y);}
float pool(vec2 q){return smoothstep(5.9,5.5,length(q-vec2(0.,${f(middle)})));}
vec3 wall(vec2 q,int side){
  float grain=.86+.2*noise(q*vec2(1.3,1.9))+.08*noise(q*9.);
  vec3 c=vec3(.0085,.0095,.021)*(1.2-.05*q.y)*grain;
  float r=length(q-vec2(0.,${f(middle)}));
  c+=lamps[side]*facing.w*grain*(pool(q)*(.56-.0115*r*r)+.05*exp(-.22*max(0.,r-5.6)));
  return c;
}
vec3 room(vec3 o,vec3 d){
  float a=d.z<0.?(-WALL-o.z)/d.z:1e9,b=d.x<0.?(-WALL-o.x)/d.x:1e9,t=min(a,b);
  vec3 p=o+d*t;
  return a<b?wall(p.xy,0):wall(vec2(-p.z,p.y),1);
}
`;
const wireGLSL = /* glsl */ `
uniform highp sampler2D wire;
uniform vec4 knocks[${seated}];
uniform float flashes[${seated}];
vec4 cell(int i,int k){return texelFetch(wire,ivec2(i&${across - 1},k*${rows}+(i>>10)),0);}
// As one sees them now, two bits of wire behind one another move together.
vec2 across(vec3 d){float a=facing.z*pi*.5;return vec2(d.x*cos(a)-d.z*sin(a),d.y);}
vec3 rung(vec3 p){
  for(int i=0;i<${seated};i++)
    p.y+=knocks[i].w*exp(-1.6*sq(length(across(p-knocks[i].xyz))));
  // It breathes with the beat.
  p.y+=.016*show.z*p.y;
  return p;
}
// Like a broad pen: thick one way, thin the other.
float nib(vec2 way){
  vec2 k=abs(cos(way-.9));
  return mix(k.x,k.y,smoothstep(.2,.8,facing.z));
}
`;

export const marbles = gradual(function* (models, seed) {
  const w = studio(models, seed, 'marbles', { bloom: 0.15, exposure: 1 });
  w.palette(
    [0xff5a48, 0xffb648, 0x3fc3dc],
    [0x46b4ff, 0xf0609c, 0xffc45a],
    [0x3fdcb4, 0x5a86ff, 0xffa078],
    [0xffc44a, 0xff6a50, 0x9a7aff],
  );
  const u = w.uniforms;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  yield;
  const run = new Run(w.design, w.rng, still);
  yield;
  const omen = omens(w, {
    rest: 60,
    first: 16,
    rise: 0.5,
    hold: 16,
    fall: 0.5,
    ready: () => run.stage === 'dance' || run.stage === 'show',
  });
  const map = new T.DataTexture(
    new Float32Array(4 * across * rows * 3),
    across,
    rows * 3,
    T.RGBAFormat,
    T.FloatType,
  );
  const wind = () => {
    const { points, marks, ways } = run.thread;
    [points, marks, ways].forEach((list, k) => map.image.data.set(list, k * list.length));
    map.needsUpdate = true;
  };
  wind();
  const list = (n) => uniform(Array.from({ length: n }, () => new T.Vector4()));
  Object.assign(u, {
    wire: uniform(map),
    facing: uniform(new T.Vector4(1, 0, 0, 0)),
    show: uniform(new T.Vector4()),
    lamps: uniform([new T.Color(), new T.Color()]),
    knocks: list(seated),
    flashes: uniform(new Float32Array(seated)),
    balls: list(balls),
    eyes: list(2),
    hues: uniform(new Float32Array(balls)),
  });
  const { dispose } = w;
  w.dispose = () => {
    map.dispose();
    dispose?.call(w);
  };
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
    ${roomGLSL}
    vec3 sky(vec3 ray,vec2 xy){
      vec3 o=lifted(cameraPosition),d=lifted(ray);
      float t=d.y<0.?-o.y/d.y:1e9;
      vec3 p=o+d*t,c;
      if(d.y<0.&&p.x>-WALL&&p.z>-WALL){
        // Polished, almost black.
        c=vec3(.004,.0045,.01)+room(vec3(p.x,0.,p.z),vec3(d.x,-d.y,d.z))*(.12+.3*pow(1.-sat(-d.y),6.));
      }else c=room(o,d);
      // Behind a drawing the dark is a little less dark.
      c+=vec3(.012,.015,.036)*exp(-1.9*dot(xy*vec2(.7,1.),xy*vec2(.7,1.)));
      return c+(hash21(gl_FragCoord.xy)-.5)*.0016;
    }`,
  );
  yield;
  wires(w, 'floor');
  wires(w, 'front');
  wires(w, 'side');
  wires(w, '');
  yield;
  glass(w);
  dust(w);
  const warm = new T.Color(1, 0.86, 0.66);
  w.updates.push((_, k) => {
    if (run.swapped) {
      wind();
      run.swapped = false;
    }
    const now = run.read(k),
      a = (run.quarter * Math.PI) / 2;
    const row = run.stage === 'row';
    u.facing.value.set(Math.round(Math.cos(a)), Math.round(Math.sin(a)), now.turn, now.light);
    u.show.value.set(now.from, now.drawn, run.beat, +row);
    // The lamps go round with the walls: what was the side is the front next.
    const swap = run.quarter % 2;
    u.lamps.value[swap].copy(u.dye.value[2]).lerp(warm, 0.45);
    u.lamps.value[1 - swap].copy(u.dye.value[0]).lerp(warm, 0.3);
    const drift = still ? 0 : 1.6 * w.movement.pose[4];
    const { eye, at, fov, far } = run.camera(now, 1.62 / w.camera.aspect, drift);
    w.camera.near = Math.max(0.2, far - 40);
    w.camera.far = far + 60;
    w.look(eye, at, fov);
    w.focus = far;
    w.aperture = 0;
    const put = (i, place, r, hue) => {
      u.balls.value[i].set(...run.world(place), r);
      u.hues.value[i] = hue;
    };
    run.balls.forEach((ball, i) => {
      put(i, ball.place, size * ball.there, ball.tint);
      const [x, y, z] = ball.place;
      const seat = y - size - 4 * ball.high * ball.air * (1 - ball.air);
      u.knocks.value[i].set(x, seat, z, row ? 0 : ball.dip);
      u.flashes.value[i] = ball.flash * ball.there;
    });
    // The marble that draws, and the eyes.
    const pen = row ? run.thread.at(now.drawn * most) : run.work.drawnTo(now.drawn);
    const busy = row ? clamp((1 - now.drawn) * 60) : clamp((1 - now.drawn) * 30);
    put(seated, pen, 0.2 * busy, 0.5);
    const look = run.eye(now),
      open = clamp((now.drawn - 0.93) * 15) * clamp(1 - 4 * now.from);
    put(seated + 1, look ?? [0, 0, 0], look ? 0.175 * open : 0, 0.5);
    for (let i = 0; i < guests; i++) {
      const stop = row && run.row.stops[i];
      put(
        seated + 2 + i,
        stop ? stop.eye : [0, 0, 0],
        stop ? 0.2 * clamp((now.drawn - stop.end) * 60 + 1) : 0,
        0.5,
      );
    }
    const [front, side] = run.work.eyes;
    u.eyes.value[0].set(...front, 0.2);
    u.eyes.value[1].set(...side, 0.2);
  });
  return w;
});

// The wire itself, its image in the floor, and its shadow on either wall.
function wires(w, where) {
  const flat = where === 'front' || where === 'side',
    sides = where ? 5 : 9,
    step = where ? 2 : 1,
    n = most / step,
    index = [];
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(3 * n * sides), 3));
  for (let i = 0; i < n - 1; i++)
    for (let j = 0; j < sides; j++) {
      const a = i * sides + j,
        b = i * sides + ((j + 1) % sides);
      index.push(a, b, a + sides, b, b + sides, a + sides);
    }
  g.setIndex(index);
  const onWall = where === 'front' ? 'p.z=-WALL+.03;' : where === 'side' ? 'p.x=-WALL+.03;' : '';
  const mesh = noCull(
    g,
    shader(
      w.uniforms,
      /* glsl */ `
      ${stageGLSL}
      ${roomGLSL}
      ${wireGLSL}
      varying vec3 at,nn,glow;
      varying vec4 mark;
      void main(){
        int i=min(${step}*(gl_VertexID/${sides}),${most - 1});
        float a=float(gl_VertexID%${sides})*tau/${sides}.;
        vec4 q=cell(i,0);
        vec3 p=q.xyz,way=cell(i,2).xyz;
        mark=cell(i,1);
        // Seen as a drawing it is flat and lies as the pen went, or bits that are
        // behind one another would show.
        float turned=facing.z*pi*.5,open=smoothstep(0.,.3,sin(pi*facing.z));
        vec3 v=vec3(sin(turned),0.,cos(turned));
        vec3 pen=facing.z<.5?vec3(cos(mark.z),sin(mark.z),0.):vec3(0.,sin(mark.w),-cos(mark.w));
        float same=dot(way,pen)<0.?-1.:1.;
        vec3 along=normalize(mix(pen,way*same,open));
        vec3 b=cross(along,v);
        b*=(open>.5?same:1.)/max(length(b),1e-3);
        vec3 c=cross(b,along);
        vec3 n=b*cos(a)+c*sin(a);
        // It is there as far as it has been drawn, and thin at both ends.
        float s=mark.x,done=step(.999,show.y),ends=mix(s,mark.y,smoothstep(.3,.7,facing.z));
        float thick=smoothstep(show.x-.004,show.x+.012,s+step(show.x,0.))*smoothstep(show.y+.0005,show.y-.004,s-done);
        thick*=mix(.35+.65*smoothstep(0.,.025,min(ends,1.-ends)),1.,show.w);
        thick*=.036+.05*nib(mark.zw);
        glow=vec3(0.);
        for(int k=0;k<${seated};k++)
          glow+=flashes[k]*ramp(fract(float(k)*.417),0.)*exp(-.9*sq(length(across(p-knocks[k].xyz))));
        p=rung(p)+n*thick;
        nn=n;
        ${onWall}
        at=placed(p);nn=placed(nn);
        ${where === 'floor' ? 'at.y=-at.y;nn.y=-nn.y;' : ''}
        gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
        // What has no width would still be drawn as a hair.
        if(thick<.004)gl_Position=vec4(0.,0.,9.,1.);
      }
    `,
      flat
        ? /* glsl */ `
      ${stageGLSL}
      ${roomGLSL}
      varying vec3 at,nn,glow;
      varying vec4 mark;
      void main(){
        vec3 p=lifted(at);
        float dark=pool(${where === 'front' ? 'p.xy' : 'vec2(-p.z,p.y)'})*smoothstep(.02,.3,facing.w);
        if(dark<.01)discard;
        gl_FragColor=vec4(vec3(1.-.95*dark),1.);
      }
    `
        : /* glsl */ `
      ${stageGLSL}
      ${roomGLSL}
      varying vec3 at,nn,glow;
      varying vec4 mark;
      void main(){
        vec3 n=normalize(nn),v=normalize(cameraPosition-at),r=reflect(-v,n);
        float nv=sat(dot(n,v)),s=mix(mark.x,mark.y,smoothstep(.3,.7,facing.z));
        // Polished gold that keeps some of the light it was drawn with.
        vec3 key=normalize(v+vec3(-.3,1.1,0.));
        vec3 gold=mix(vec3(1.,.56,.2),vec3(1.,.72,.36),nv);
        vec3 c=gold*(.16+.6*sat(dot(n,key))+.8*pow(sat(dot(r,key)),9.));
        c*=1.-.35*sat(-.1*dot(at-vec3(0.,${f(middle)},0.),v));
        // Light runs along it with the music.
        float wave=0.;
        for(int k=0;k<3;k++)wave+=bell((fract(s-.11*clock+float(k)/3.)-.5)*34.)*(.35+1.3*lightBand(k*4+1));
        c+=mix(ramp(.5+.5*sin(9.*s),0.),vec3(1.,.9,.75),.35)*wave*.55;
        c+=glow*.85;
        float fresh=exp(-max(0.,show.y-mark.x)*mix(26.,70.,show.w))*step(show.y,.9995);
        c+=vec3(1.,.8,.5)*fresh*1.5;
        ${where === 'floor' ? 'c*=.2*exp(.42*at.y);' : ''}
        gl_FragColor=vec4(c,1.);
      }
    `,
      where === 'floor'
        ? additive
        : flat
          ? { transparent: true, depthWrite: false, blending: T.MultiplyBlending, premultipliedAlpha: true }
          : {},
    ),
    where === 'floor' ? 1 : flat ? 2 : 3,
  );
  w.scene.add(mesh);
}

// Marbles of clear glass with a ribbon of color inside.
function glass(w) {
  batch(
    w,
    new T.SphereGeometry(1, 36, 24),
    balls,
    /* glsl */ `
    vec4 b=balls[idx];
    nn=normal;own=position;
    p=b.xyz+position*b.w;
    if(b.w<=.001)p=vec3(0.,-99.,0.);
    paint=idx==${seated}?vec3(1.,.8,.48):idx>${seated}?vec3(1.,.93,.82):ramp(hues[idx],0.);
    own.xy=turn(2.*dot(b.xyz,vec3(1.)))*own.xy;
    alpha=idx<${seated}?.25+1.1*flashes[idx]:idx==${seated}?1.5:.9;
  `,
    {
      order: 3,
      code: `uniform vec4 balls[${balls}];uniform float hues[${balls}],flashes[${seated}];varying vec3 nn,own;`,
      fragmentCode: 'varying vec3 nn,own;',
      fragment: /* glsl */ `
    vec3 n=normalize(nn),v=normalize(cameraPosition-at);
    float nv=sat(dot(n,v)),rim=pow(1.-nv,2.5);
    vec3 q=own+.5*(own-dot(own,n)*n);
    float ribbon=bell((q.x+.4*sin(3.2*q.y))*3.4),second=bell((q.x-.5+.3*sin(2.6*q.y+1.))*6.);
    vec3 c=paint*(.1+.5*nv*nv)+mix(paint,vec3(1.),.55)*ribbon*nv*.8+vec3(1.)*second*nv*.3;
    c+=paint*alpha*(.35+nv);
    c+=(paint+.4)*rim*.7;
    // A lamp above, and its light gathered on the other side.
    vec3 up=normalize(v+vec3(-.35,1.,0.)*.9);
    c+=vec3(1.,.96,.9)*2.2*smoothstep(.955,.985,dot(n,up));
    c+=paint*.8*smoothstep(.55,1.,dot(n,normalize(v-vec3(-.35,1.,0.)*.9)));
    gl_FragColor=vec4(c,1.);
  `,
    },
  );
  // A soft light round each, so that it reads from the sofa.
  scatter(
    w,
    balls,
    /* glsl */ `
    vec4 b=balls[idx];
    p=b.w<=.001?vec3(0.,-99.,0.):b.xyz;
    float lit=idx<${seated}?.12+.9*flashes[idx]:idx==${seated}?1.2:.35;
    size=b.w*(idx==${seated}?6.:4.5);
    paint=idx>=${seated}?vec3(1.,.8,.5):ramp(hues[idx],0.);
    alpha=.5*lit;
  `,
    {
      points: true,
      order: 6,
      code: `uniform vec4 balls[${balls}];uniform float hues[${balls}],flashes[${seated}];`,
      fragment: 'float r2=dot(st,st);gl_FragColor=vec4(paint,alpha*exp(-r2*5.)*(1.-r2)*step(r2,1.));',
    },
  );
  // The dark round shadows of the two eyes.
  batch(
    w,
    new T.CircleGeometry(1, 32),
    2,
    /* glsl */ `
    vec4 e=eyes[idx];
    p=idx==0?vec3(e.xy+position.xy*e.w,-WALL+.04):vec3(-WALL+.04,e.y+position.y*e.w,e.z-position.x*e.w);
    alpha=smoothstep(.02,.3,facing.w);
    p=alpha>0.?placed(p):vec3(0.,-99.,0.);
  `,
    {
      order: 2,
      code: `${roomGLSL}uniform vec4 eyes[2];`,
      material: { transparent: true, depthWrite: false },
      fragment: 'gl_FragColor=vec4(vec3(.012,.01,.014),.95*alpha);',
    },
  );
}

// Dust that only shows where the lamps shine. Its places and its drift are
// those of the three fields.
function dust(w) {
  scatter(
    w,
    420,
    /* glsl */ `
    vec3 q=vec3(A.x+.5*C.y,A.y+.4*E.x,A.z+.5*C.w);
    q+=.25*sin(vec3(.21,.17,.24)*clock+vec3(id,id*1.7,id*2.3));
    p=vec3(4.6*q.x,${f(middle)}+3.*q.y,4.6*q.z);
    float beam=max(smoothstep(6.,4.5,length(p.xy-vec2(0.,${f(middle)}))),smoothstep(6.,4.5,length(p.zy-vec2(0.,${f(middle)}))));
    p=placed(p);
    size=.018+.03*hash21(vec2(id,3.));
    paint=mix(lamps[0],lamps[1],step(.5,hash21(vec2(id,5.))));
    alpha=beam*facing.w*(.25+.75*sq(sin(id+.6*clock)))*.8;
  `,
    { points: true, order: 5, code: roomGLSL },
  );
}
