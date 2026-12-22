// A black hole, the light it bends, and a dragon that lives on that light. Seen
// behind the hole the dragon is drawn out into a ring. It comes round, eats the disc
// until it glows itself, lies around the shadow with its tail in its mouth, and
// gives the light back.
import * as T from 'three';
import { gradual } from '../gradual.js';
import { mix, smooth, TAU, wrap } from '../random.js';
import { color, noCull, shader, uniform } from '../world.js';
import { omens } from './dream.js';
import { along, cross, dot, unit } from './hide.js';
import { dragon, headLength } from './pulsar-dragon.js';
import {
  bentGLSL,
  coatFragment,
  coatVertex,
  poleGLSL,
  skinFragment,
  skinVertex,
  stations,
} from './pulsar-glsl.js';
import { body, guard, hunt, size } from './pulsar-way.js';
import { heavens } from './sky.js';
import { backdrop, scatter, studio } from './stage.js';

const dress = {
  crimson: [
    [0x3a040c, 0xb01c10, 0xffa726, 0xf6e4bd],
    [2.5, 0.72, 0.08],
  ],
  jade: [
    [0x03261f, 0x0f8260, 0xffc044, 0xf6ecc8],
    [2.3, 0.95, 0.14],
  ],
  ice: [
    [0x0b1048, 0x2360dc, 0x8fd8ff, 0xe4f4ff],
    [0.14, 0.85, 2.3],
  ],
};
const reach = headLength * size;
// How much of the disc is left where: the spiral that was eaten, then the light that
// spreads again from the middle.
const leftGLSL = /* glsl */ `
${poleGLSL}
uniform vec4 meal,rest;
float left(vec3 p,float r){
  float a=atan(p.z,dot(p,vec3(pole().y,-pole().x,0.)));
  float since=mod((a-meal.x)*rest.z,tau);
  // It thins out behind the jaws, and where the first bite was. The last term is
  // the second time round.
  float bite=max(smoothstep(0.,.7,since)*smoothstep(0.,.7,meal.w-since),smoothstep(0.,.7,meal.w-since-tau));
  float eaten=bite*smoothstep(-.2,.12,r-meal.y-.36*since);
  // What is about to be eaten is drawn towards the mouth and shines.
  float lure=(meal.w>0.?1.4*bell(2.4*(tau-since))*bell(.9*(r-meal.y-.4)):0.)*rest.x;
  return max((1.-eaten)*rest.x*(1.+lure),smoothstep(.5,-.5,r-rest.y)*(1.+1.2*bell(1.4*(r-rest.y))));
}
`;

class Dragon {
  constructor(w, { skin, coat }, order) {
    const spine = new Float32Array(stations * 8);
    this.texture = new T.DataTexture(spine, stations, 2, T.RGBAFormat, T.FloatType);
    this.spine = spine;
    const own = (this.own = {
      spine: uniform(this.texture),
      bearing: uniform(new T.Vector4(1, 0, 0, 0)),
      crown: uniform(new T.Vector4(0, 1, 0, 0)),
      size: uniform(size),
      inks: uniform([0, 1, 2, 3].map(() => new T.Color())),
      ember: uniform(new T.Color()),
      fire: uniform(new T.Vector4()),
      gulp: uniform(new T.Vector4(-1, -1, -1, -1)),
      wink: uniform(0),
    });
    this.group = new T.Group();
    this.echo = new T.Group();
    for (const [group, second] of [
      [this.group, 0],
      [this.echo, 1],
    ]) {
      const u = { ...w.uniforms, ...own, second: uniform(second) },
        both = { side: T.DoubleSide, forceSinglePass: true };
      group.add(noCull(skin, shader(u, skinVertex, skinFragment, both), order));
      group.add(noCull(coat, shader(u, coatVertex, coatFragment, both), order + 1));
      w.scene.add(group);
    }
    this.mouth = [0, 0, 0];
    this.ahead = [1, 0, 0];
    this.gone();
  }
  wear(name) {
    const [inks, [r, g, b]] = dress[name];
    this.own.inks.value = inks.map((c) => color(c));
    this.own.ember.value.setRGB(r, g, b);
  }
  gone() {
    this.way = null;
    this.group.visible = this.echo.visible = false;
  }
  begin(way, dir) {
    Object.assign(this, {
      way,
      dir,
      s: 0,
      last: 0,
      front: 0,
      glow: 0,
      jaw: 0,
      jawWas: 0,
      gulps: [-1, -1, -1, -1],
      next: 0,
      blink: 0,
    });
  }
  swallow() {
    this.gulps[this.next++ % 4] = 0;
  }
  step(dt, quick) {
    this.last = this.s;
    this.jawWas = this.jaw;
    this.s += dt * quick * this.way.at(this.s, scratch)[8];
    this.gulps = this.gulps.map((g) => (g < 0 || g > 1.1 ? -1 : g + dt * 0.42));
    this.blink = wrap(this.blink + dt, 4.7);
    return this.s < this.way.length;
  }
  pose(fraction, frame, time) {
    if (!this.way) return;
    const s = mix(this.last, this.s, fraction),
      { spine, own, way } = this;
    let behind = false;
    for (let i = 0; i < stations; i++) {
      const [p, up] = frame(
        way.at(s - (body * i) / (stations - 1), scratch),
        s - (body * i) / (stations - 1),
        time,
      );
      spine.set(p, i * 4);
      spine.set(up, (stations + i) * 4);
      if (frame.depth(p) < -1) behind = true;
    }
    this.texture.needsUpdate = true;
    const at = (d) => frame(way.at(s + d, scratch), s + d, time)[0];
    const nape = at(-0.15),
      nose = at(1.05);
    let ahead = unit(along(nose, nape, -1));
    // Close by, it turns its face a little to us.
    const { near, eat } = way.marks;
    const look = near ? smooth(near - 9, near + 2, s) * smooth(eat + 1, eat - 5, s) : 0;
    ahead = unit(along(ahead, frame.toUs(nape), 0.42 * look));
    const jaw = mix(this.jawWas, this.jaw, fraction);
    own.bearing.value.set(...ahead, jaw);
    own.crown.value.set(...frame(way.at(s, scratch), s, time)[1], 0);
    own.fire.value.set(this.front, this.glow, this.glow, 0);
    own.gulp.value.fromArray(this.gulps);
    own.wink.value = this.blink < 0.24 ? Math.sin((Math.PI * this.blink) / 0.24) : 0;
    this.ahead = ahead;
    this.mouth = along(nape, ahead, reach * 0.7);
    this.group.visible = true;
    this.echo.visible = behind;
  }
}
const scratch = new Float64Array(9);

export const pulsar = gradual(function* (models, seed) {
  const w = studio(models, seed, 'pulsar', { bloom: 0.138, exposure: 0.854 });
  w.palette([0xc11d12, 0xff9328, 0x8ad3ff], [0x7d22e0, 0xfc6254, 0x3bedff], [0xcb2e27, 0xffb454, 0x79a6ff]);
  const { design: v, rng, uniforms: u } = w;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  u.meal = uniform(new T.Vector4(0, 9, 0, 0));
  u.rest = uniform(new T.Vector4(1, 0, 1, 0));
  u.lamp = uniform(1);
  u.maw = uniform(new T.Vector4(0, 0, 0, 0));
  u.breath = uniform(new T.Vector4(0, 0, 0, 0));
  let quiet = false;
  const omen = omens(w, { rest: 40, first: 14, rise: 2, hold: 11, fall: 3, ready: () => quiet });
  backdrop(
    w,
    `${heavens}
    ${leftGLSL}
    uniform float lamp;
    vec4 disc(float r, vec3 p, float shift){
      if(r>9.6 || r<1.84)return vec4(0.);
      float u=log(r), omega=2.72*swift/pow(r,.91);
      vec2 vel=turn(u*(4.3+.27*wash.y)-omega)*vec2(dot(p,vec3(pole().y,-pole().x,0.)),p.z);
      vec4 fil=fieldAt(neuralA,field1,16,vel*6.+u*vec2(11.,4.));
      vec4 tide=fieldAt(neuralB,field2,8,vec2(u*16.,swift*.8)+vel*1.45);
      float cloud=fbm(vel*5.+u*21.+.5*fil.xy+vec2(salt,3.*sin(u)));
      float distanceBand=sat((u-.68)/1.58);
      int ring=int(distanceBand*11.999);
      // Shear the gas inward around the shadow. Both direct and
      // lensed images meet the same wave at their point on the disc.
      vec3 shear=chordAt(1.-distanceBand,atan(vel.y,vel.x)/tau);
      float line=64.*u+.87*shear.x+.62*shear.y*tide.x+.59*shear.z*sin(11.*u)+.96*tide.x+2.*cloud+.36*fil.w+1.26*beat(ring)+.69*inflect.z+.54*punch.x*bell(3.41*sin(3.19*u-.63*swift));
      float bands=noise(vec2(.64*line+.73*tide.y,vel.x+salt))+
        .43*noise(vec2(1.7*line,vel.y*3.))+.24*noise(vec2(4.1*line,.4*fil.z));
      float Doppler=sat(.47+.65*shift+.074*movement.z+.13*wash.x);
      float heat=1.-smoothstep(1.97,9.3,r);
      float opacity=smoothstep(1.86,2.26,r)*(1.-smoothstep(5.14,9.45,r+.74*cloud+.32*tide.z));
      float intensity=(.22+1.21*cloud)*pow(bands+.035,2.7);
      vec3 gas=mix(dye[0]*.58,dye[1],heat*heat);
      gas=mix(gas,dye[2],pow(Doppler,4.)*.96);
      gas=mix(gas,vec3(1.,.92,.76),.54*heat*smoothstep(.44,1.94,intensity));
      float there=left(p,r);
      gas*=there;opacity*=sat(1.6*there);
      return vec4(gas*(.09+intensity)*(.093+heat*heat*1.87)*(.54+1.41*Doppler)
        *shimmer(.66*pluck[ring]+.5*crest(distanceBand)),opacity);
    }
    vec3 sky(vec3 ray,vec2 xy){
      vec3 z=normalize(cameraPosition), y=pole();
      float b=max(.002,length(cross(cameraPosition,ray)));
      vec3 transverse=ray-z*dot(ray,z);
      vec3 e=transverse/max(1.e-7,length(transverse));
      float phi=atan(max(.018,dot(z,y)),-dot(e,y));
      float delta=asin(min(.999,b/length(cameraPosition)));
      float shadow=1.37+.032*movement.x+.041*punch.y;
      float chord=smoothstep(shadow-.018,shadow+.026,b);
      float angle=1.12/max(.31,b-.56)+.33*exp(-3.6*abs(b-shadow));
      vec3 light=heavens(normalize(ray*cos(angle)-e*sin(angle)));
      float edge=b-shadow;
      float doppler=dot(cross(z,e),y);
      // The indirect image has already rounded the hole. The shadow
      // cuts off that image and the background sky, not the foreground.
      vec3 radial=z*cos(phi)+e*sin(phi);
      float indirect=-sin(phi+delta)+.71*(1.+cos(phi))/b;
      vec4 underside=disc(b/max(.013,indirect),-radial,doppler);
      light=mix(light,underside.rgb,.62*underside.a)*chord;
      vec4 flux=fieldAt(neuralA,field3,8,vec2(dot(y,e),doppler)*4.+.73*swift);
      vec3 shine=mix(dye[1],dye[2],smoothstep(.16,.98,doppler));
      float photon=exp(-abs(edge)*51.)*2.1+bell(edge*7.)*.21;
      float aura=exp(-abs(edge)*1.82)*.093+bell(dot(y,e)*b*1.72)*.098*lamp;
      light+=shine*((photon*(1.+.27*flux.z)+aura*(1.+.41*flux.y))*
        (.66+.38*doppler)*smoothstep(-.46,-.035,edge));
      // A ray that will be captured can still meet luminous gas on its
      // way in. Composite the direct intersection in front of the rim.
      float direct=sin(phi+delta)+.71*(1.-cos(phi))/b;
      vec4 band=disc(b/max(.013,direct),radial,doppler);
      float nearSide=smoothstep(0.,.16,cos(phi));
      return mix(light,band.rgb,band.a*mix(chord,1.,nearSide));
    }`,
  );
  scatter(
    w,
    11220,
    `
    float r=2.35+6.23*fract(id*.08151)+.35*A.w;
    float a=tau*fract(id*.618)+2.7*swift/r+.43*C.y+B.x;
    vec3 jet=chordAt((9.-r)*.14,a/tau);
    a+=.059*jet.y;
    r-=.19*jet.x;
    vec3 normalD=pole();
    p=vec3(r*cos(a)*normalD.y,-r*cos(a)*normalD.x,r*sin(a))+
      normalD*(.21*jet.z*A.y+.154*A.z+.143*D.x+.097*E.y+sat(r*.4-1.)*.14*beat(idx));
    angle=atan(normalD.y,normalD.x)-.5*pi;
    float impact=length(cross(cameraPosition,normalize(p-cameraPosition)));
    shape=vec2(1.4+.67*F.w,.53);
    size=.036+.013*F.x+.027*lightBand(idx);
    paint=mix(dye[1],dye[2],smoothstep(-.15,.68,cos(a)));
    float front=smoothstep(.14,.62,dot(normalize(cameraPosition),p)/r);
    float shadow=1.37+.032*movement.x+.041*punch.y;
    float visible=mix(smoothstep(shadow+.05,shadow+.34,impact),.74,front);
    alpha=visible*(.22+.28*B.w+.21*pluck[idx%12])
      *(1.-smoothstep(6.,9.,r))*left(p,length(p));
  `,
    { code: leftGLSL },
  );
  current(w);
  const parts = yield* dragon.steps();
  yield;
  const pair = [new Dragon(w, parts, 2), new Dragon(w, parts, 4)],
    [first] = pair;
  const kind = Math.floor(3 * wrap(0.35 * v[2] + rng(), 1));
  let side = v[7] > 0 ? 1 : -1,
    pause = 1.2,
    acts = 0,
    since = 9,
    bed = 0,
    turned = 0,
    lastAngle = 0,
    rest = 1,
    refill = 0,
    level = 1,
    feed = 0,
    blow = 0,
    room = 0,
    roomWas = 0,
    guarded = 0;
  w.simulations.push((dt) => {
    const { response, drive } = w.meter,
      hit = 0.6 * response.punch[0] + 0.4 * response.punch[3],
      struck = hit - bed > 0.22 && since > 0.42;
    bed += (hit - bed) * -Math.expm1(-3 * dt);
    since = struck ? 0 : since + dt;
    const quick = (0.9 + 0.22 * drive + 0.3 * hit) * (still ? 0.7 : 1);
    if (!first.way) {
      pause -= dt;
      quiet = pause < 2;
      if (omen.value.x > 0 && omen.value.z !== guarded) {
        guarded = omen.value.z;
        pair[0].wear('crimson');
        pair[1].wear('ice');
        pair[0].begin(guard(-1, true), -1);
        pair[1].begin(guard(1, false), 1);
        quiet = false;
      } else if (pause < 0) {
        first.wear(Object.keys(dress)[(kind + acts) % 3]);
        first.begin(hunt(side, still), side);
        side = -side;
        acts++;
        quiet = false;
        turned = 0;
      }
    }
    // A little more room for the ring, and for two.
    const { way } = first;
    let wide = 0;
    if (way?.marks.hold) wide = 3.4;
    else if (way && first.s > way.marks.close - 6 && first.s < way.marks.free + 4) wide = 2.2;
    roomWas = room;
    room += (wide - room) * -Math.expm1(-0.7 * dt);
    feed += (0 - feed) * -Math.expm1(-4 * dt);
    blow += (0 - blow) * -Math.expm1(-2.4 * dt);
    if (!first.way) return;
    const { marks } = first.way,
      { s } = first;
    let open = 0.04;
    if (marks.eat) {
      const eating = s > marks.eat + 1 && s < marks.closed - 3;
      if (s > marks.near - 1 && s < marks.near + 7)
        open =
          0.62 * smooth(marks.near - 1, marks.near + 2.5, s) * smooth(marks.near + 7, marks.near + 4.5, s);
      if (eating) {
        const [x, , z] = u.maw.value.toArray(),
          tilt = 0.5 * w.movement.pose[9] + 0.26 * Math.sin(w.time * 0.12),
          a = Math.atan2(z, x * Math.cos(tilt) + u.maw.value.y * Math.sin(tilt));
        if (!turned) lastAngle = a;
        const step = wrap((lastAngle - a) * first.dir + Math.PI, TAU) - Math.PI;
        turned = Math.max(1e-3, turned + Math.max(0, step));
        lastAngle = a;
        if (s < marks.close) {
          const r = Math.hypot(...u.maw.value.toArray().slice(0, 3));
          u.meal.value.set(a, r, 0, turned);
          open = 0.34 + 0.4 * smooth(0.5, 0, since);
          feed = 1;
          if (struck) first.swallow();
        }
        first.front = smooth(marks.eat, marks.closed, s) * 1.1;
        first.glow = 0.75 * smooth(marks.eat, marks.close, s);
      }
      if (s > marks.close) rest = smooth(marks.close + 7, marks.close, s);
      if (s > marks.closed - 3 && s < marks.free - 6) {
        // The tail is between the teeth.
        open = 0.2;
        first.glow = 0.75 + 0.35 * response.mass[0];
        if (struck) first.swallow();
      }
      if (s > marks.free - 6) {
        const k = s - marks.free;
        open = 0.7 * smooth(-6, -4, k) * smooth(12, 8, k);
        if (k > -4.6 && k < 9) blow = 1;
        refill += dt * 2.3;
        first.glow = Math.max(0, first.glow - dt * 0.22);
      }
      level = Math.max(rest * (1 - 0.8 * smooth(marks.eat, marks.close, s)), smooth(1, 8, refill));
      u.rest.value.set(rest, refill > 0 ? refill + 1 : 0, first.dir, 0);
    } else {
      const k = smooth(marks.hold - 9, marks.hold, s) * smooth(marks.free + 9, marks.free, s);
      rest = 1 - 0.72 * k;
      level = rest;
      u.rest.value.set(rest, 0, 1, 0);
      u.meal.value.w = 0;
      open = k * (0.16 + 0.5 * smooth(0.45, 0, since));
      for (const one of pair) {
        one.front = 1.1;
        one.glow = 0.4 * k + 0.4 * k * response.mass[0];
        if (struck && k > 0.5) one.swallow();
      }
    }
    for (const one of pair) {
      if (!one.way) continue;
      one.jaw += (open - one.jaw) * -Math.expm1(-11 * dt);
      if (!one.step(dt, quick)) {
        one.gone();
        if (one === first) {
          pause = 1.4;
          rest = 1;
          refill = 0;
          u.rest.value.set(1, 0, 1, 0);
          u.meal.value.w = 0;
        }
      }
    }
  });
  w.updates.push((_, fraction) => {
    const v = w.movement.pose,
      t = w.time;
    const tilt = 0.5 * v[9] + 0.26 * Math.sin(t * 0.12);
    const h = 4.7 + 1.86 * v[5] + 1.34 * Math.cos(t * 0.226);
    w.view(
      [-Math.sin(tilt) * h + 0.82 * v[4], Math.cos(tilt) * h, 24],
      [0.72 * v[4], 0.26 * v[7], 0],
      18.7 + 2.41 * v[6] + mix(roomWas, room, fraction),
      1.53,
    );
    // Two frames to fly in: that of the viewer and that of the gas.
    const z = unit(w.camera.position.toArray()),
      x = unit(cross([0, 1, 0], z)),
      y = cross(z, x),
      n = [-Math.sin(tilt), Math.cos(tilt), 0],
      a = [n[1], -n[0], 0];
    const frame = ([px, py, pz, ux, uy, uz, flat, wave], s, time) => {
      py += wave * Math.sin(0.92 * s + 0.6 * time);
      const place = (qx, qy, qz) =>
        [0, 1, 2].map(
          (i) =>
            (1 - flat) * (qx * x[i] + qy * y[i] + qz * z[i]) +
            flat * (qx * a[i] + qy * n[i] + (i === 2 ? qz : 0)),
        );
      return [place(px, py, pz), place(ux, uy, uz)];
    };
    frame.depth = (p) => dot(p, z);
    frame.toUs = (p) => unit(along(w.camera.position.toArray(), p, -1));
    for (const one of pair) one.pose(fraction, frame, still ? 0.4 * t : t);
    if (first.way) u.maw.value.set(...first.mouth, feed);
    u.breath.value.set(...first.ahead, blow);
    u.lamp.value = level;
  });
  w.hero = () => ({ at: [0, 0, 0], radius: 1.37 + 0.032 * u.movement.value.x });
  // The bones are textures, which nobody else gives back.
  const { dispose } = w;
  w.dispose = () => {
    for (const { texture } of pair) texture.dispose();
    dispose?.call(w);
  };
  return w;
});
// Light on its way into the mouth, and out of it again.
function current(w) {
  scatter(
    w,
    2600,
    /* glsl */ `
    if(maw.w+breath.w<.02){p=vec3(0.,0.,99.);size=0.;alpha=0.;}
    else{
      float own=hash21(vec2(id,3.)),t=fract(hash21(vec2(id,7.))+clock*(.7+.5*own));
      vec3 n=pole(),side=vec3(n.y,-n.x,0.);
      if(breath.w>maw.w){
        // Breath: a cone of flame that rolls as it opens.
        vec3 b=normalize(cross(breath.xyz,vec3(0.,1.,.2))),c=cross(b,breath.xyz);
        float a=tau*hash21(vec2(7.,id))+3.*t,r=(.05+1.15*t*t)*sqrt(own);
        p=maw.xyz+breath.xyz*(5.4*t-.1)+(b*cos(a)+c*sin(a))*r+c*.35*sin(5.*t-6.*clock)*t;
        size=.05+.26*t;
        paint=mix(vec3(1.7,1.35,.8),mix(dye[1]*1.5,dye[1]*.7,t),smoothstep(0.,.55,t));
        alpha=breath.w*.4*(1.-t)*smoothstep(0.,.06,t);
      }else{
        // Gas ahead of the mouth, wound in as by a drain.
        float a=atan(maw.z,dot(maw.xyz,side))-rest.z*(.12+1.15*pow(hash21(vec2(7.,id)),.8));
        float r=meal.y+1.1*(hash21(vec2(id,1.))-.55);
        vec3 from=side*cos(a)*r+vec3(0.,0.,1.)*sin(a)*r+n*.1*A.z;
        float k=t*t;
        p=mix(from,maw.xyz,k);
        p+=(n*sin(9.*t+id)+side*cos(9.*t+id))*.22*k*(1.-t)*2.;
        size=.028+.03*own;
        float seen;
        p=bent(p,0.,seen);
        paint=mix(mix(dye[1],dye[2],.5+.5*cos(a)),vec3(1.6,1.3,.8),.6*k)*seen;
        alpha=maw.w*.75*smoothstep(0.,.15,t)*smoothstep(1.,.93,t);
      }
    }
  `,
    { code: poleGLSL + bentGLSL + 'uniform vec4 maw,breath,meal,rest;', order: 9 },
  );
}
