// A black hole and the light it bends. The disc of light is a dragon asleep: its
// streams close up into coils with scales, a head rises out of them and the coils are
// drawn off after it. It passes us, is bent to a ring behind the hole, takes its tail
// in its mouth, turns faster and faster, and scale by scale it is light again.
import * as T from 'three';
import { gradual } from '../gradual.js';
import { mix, smooth, wrap } from '../random.js';
import { color, noCull, shader, uniform } from '../world.js';
import { omens } from './dream.js';
import { along, cross, dot, unit } from './hide.js';
import { dragon, long } from './pulsar-dragon.js';
import {
  bentGLSL,
  coatFragment,
  coatVertex,
  coilGLSL,
  leftGLSL,
  poleGLSL,
  skinFragment,
  skinVertex,
  stations,
} from './pulsar-glsl.js';
import { big, chase, inner, pitch, ring, small, wake, wide } from './pulsar-way.js';
import { heavens } from './sky.js';
import { backdrop, scatter, studio } from './stage.js';

const dress = {
  gold: [
    [0x3c1503, 0xc06a12, 0xffcf5e, 0xfff0cc],
    [2.4, 1.0, 0.2],
  ],
  crimson: [
    [0x3a040c, 0xb01c10, 0xffa726, 0xf6e4bd],
    [2.5, 0.72, 0.08],
  ],
  ice: [
    [0x0b1048, 0x2360dc, 0x8fd8ff, 0xe4f4ff],
    [0.14, 0.85, 2.3],
  ],
};

class Dragon {
  constructor(w, { skin, coat }, order) {
    const spine = new Float32Array(stations * 8);
    this.texture = new T.DataTexture(spine, stations, 2, T.RGBAFormat, T.FloatType);
    this.spine = spine;
    const own = (this.own = {
      spine: uniform(this.texture),
      bearing: uniform(new T.Vector4(1, 0, 0, 0)),
      crown: uniform(new T.Vector4(0, 1, 0, 0)),
      size: uniform(big),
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
    this.spine.fill(0);
    this.texture.needsUpdate = true;
  }
  begin(way, size) {
    const { start } = way.marks;
    this.own.size.value = size;
    Object.assign(this, {
      way,
      length: long * size,
      s: start,
      last: start,
      glow: 0,
      jaw: 0.04,
      jawWas: 0.04,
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
  }
  // gas(f, s) is how much of the body, f of the way to the tail, is light.
  pose(fraction, frame, time, gas) {
    if (!this.way) return;
    const s = mix(this.last, this.s, fraction),
      { spine, own, way, length } = this;
    let behind = false,
      flesh = false;
    for (let i = 0; i < stations; i++) {
      const f = i / (stations - 1),
        place = s - length * f;
      const [p, up] = frame(way.at(place, scratch), place, time),
        light = gas(f, place);
      spine.set(p, i * 4);
      spine[i * 4 + 3] = light;
      spine.set(up, (stations + i) * 4);
      if (light < 0.99) {
        flesh = true;
        if (frame.depth(p) < -1) behind = true;
      }
    }
    this.texture.needsUpdate = true;
    const size = own.size.value;
    const at = (d) => frame(way.at(s + d * size, scratch), s + d * size, time)[0];
    const nape = at(-0.45),
      nose = at(3.1);
    let ahead = unit(along(nose, nape, -1));
    // Close by, it turns its face a little to us.
    const { near } = way.marks;
    const look = near ? smooth(near - 5, near - 1, s) * smooth(near + 6, near + 1, s) : 0;
    ahead = unit(along(ahead, frame.toUs(nape), 0.5 * look));
    own.bearing.value.set(...ahead, mix(this.jawWas, this.jaw, fraction));
    own.crown.value.set(...frame(way.at(s, scratch), s, time)[1], 0);
    own.fire.value.set(1.1, this.glow, this.glow, 0);
    own.gulp.value.fromArray(this.gulps);
    own.wink.value = this.blink < 0.24 ? Math.sin((Math.PI * this.blink) / 0.24) : 0;
    this.group.visible = flesh;
    this.echo.visible = flesh && behind;
  }
}
const scratch = new Float64Array(9);

export const pulsar = gradual(function* (models, seed) {
  const w = studio(models, seed, 'pulsar', { bloom: 0.138, exposure: 0.854 });
  w.palette([0xc11d12, 0xff9328, 0x8ad3ff], [0x7d22e0, 0xfc6254, 0x3bedff], [0xcb2e27, 0xffb454, 0x79a6ff]);
  const { design: v, rng, uniforms: u } = w;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  u.rest = uniform(new T.Vector4(10, ring, -0.6, 0));
  u.coil = uniform(new T.Vector4(0, 0, inner + 3 * pitch, 0));
  u.lamp = uniform(1);
  u.slope = uniform(0);
  let quiet = false;
  const omen = omens(w, { rest: 40, first: 14, rise: 1, hold: 17, fall: 1, ready: () => quiet });
  backdrop(
    w,
    `${heavens}
    ${poleGLSL}
    ${leftGLSL}
    ${coilGLSL}
    uniform float lamp;
    vec4 disc(float r, vec3 p, float shift){
      if(r>9.6 || r<1.84)return vec4(0.);
      float u=log(r), omega=2.72*swift/pow(r,.91);
      vec2 lie=vec2(dot(p,vec3(pole().y,-pole().x,0.)),p.z);
      vec2 vel=turn(u*(4.3+.27*wash.y)-omega)*lie;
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
      float there=left(r);
      float glow=.09+intensity;
      if(coil.x>.003){
        vec3 scale=coils(lie,r);
        gas=mix(gas,mix(gas,vec3(1.,.86,.55)*dot(gas,vec3(.5)),.5*scale.y),scale.z);
        glow=mix(glow,scale.x*(.8+.75*scale.y)*(.8+.2*min(2.,2.*intensity)),scale.z);
        opacity=mix(opacity,smoothstep(1.86,2.2,r)*smoothstep(8.,6.6,r),scale.z);
      }
      gas*=there;opacity*=sat(1.6*there);
      return vec4(gas*glow*(.093+heat*heat*1.87)*(.54+1.41*Doppler)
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
      *(1.-smoothstep(6.,9.,r))*left(length(p));
  `,
    { code: poleGLSL + leftGLSL },
  );
  const parts = yield* dragon.steps();
  yield;
  const pair = [new Dragon(w, parts, 2), new Dragon(w, parts, 4)],
    [first] = pair;
  pair.forEach((one, i) => shed(w, one, i));
  yield;
  const kind = Math.floor(3 * wrap(0.35 * v[2] + rng(), 1));
  const once = wake(),
    twice = [chase(0.3), chase(0.3 + Math.PI)];
  // The turns of one act, each timed in seconds from its own start: asleep, the dragon
  // awake, and light again.
  let asleep = 0,
    acts = 0,
    two = 0,
    done = 0,
    since = 9,
    bed = 0,
    slid = 0,
    guarded = 0,
    room = 0,
    raise = 0;
  const seen = { room: 0, raise: 0, two: 0, done: 0, slid: 0 },
    was = { ...seen };
  w.simulations.push((dt) => {
    const { response, drive } = w.meter,
      hit = 0.6 * response.punch[0] + 0.4 * response.punch[3],
      struck = hit - bed > 0.22 && since > 0.42;
    bed += (hit - bed) * -Math.expm1(-3 * dt);
    since = struck ? 0 : since + dt;
    const quick = (0.9 + 0.22 * drive + 0.3 * hit) * (still ? 0.75 : 1);
    Object.assign(was, seen);
    slid += dt * quick * 1.5;
    let open = 0.04,
      far = 0,
      high = 0;
    if (!first.way) {
      asleep += dt * (0.8 + 0.4 * drive);
      quiet = asleep < 1.5;
      done = Math.min(1, done + dt / 3);
      high = 1;
      if (omen.value.x > 0 && omen.value.z !== guarded) {
        guarded = omen.value.z;
        pair.forEach((one, i) => {
          one.wear(i ? 'ice' : 'crimson');
          one.begin(twice[i], small);
        });
        two = 1e-3;
        done = asleep = 0;
        quiet = false;
      } else if (asleep > 4.4) {
        first.wear(Object.keys(dress)[(kind + acts++) % 3]);
        first.begin(once, big);
        done = asleep = 0;
        quiet = false;
      }
    } else if (two) {
      two += dt * (0.85 + 0.3 * drive);
      done = Math.max(0, (two - 12.5) / 4.5);
      far = 1;
      high = 1;
      // They snap at each other's tails.
      open = 0.16 + 0.5 * smooth(0.5, 0, since);
    } else {
      const { marks } = once,
        k = first.s - marks.near,
        held = first.s - marks.close;
      high = smooth(marks.out + 9, marks.out - 1, first.s);
      far = smooth(marks.out, marks.near, first.s) * 0.35;
      if (held > -9) far = 0.8;
      open = 0.05 + 0.62 * smooth(-3, -0.6, k) * smooth(4.5, 1.6, k);
      if (held > 0) open = 0.04 + 0.16 * smooth(0, 3, held);
      if (held > 26) high = 1;
      if (held > 31) {
        done += dt / 7;
      }
    }
    for (const one of pair) {
      if (!one.way) continue;
      one.glow = 0.12 + 0.3 * response.mass[0] + 1.2 * smooth(0, 0.5, done);
      if (struck) one.swallow();
      one.jaw += (open - one.jaw) * -Math.expm1(-9 * dt);
      one.step(dt, quick * (1 + 2.2 * smooth(0, 0.55, done)));
    }
    if (first.way && done >= 1) {
      pair.forEach((one) => one.gone());
      two = 0;
      asleep = 0;
    }
    room += (far - room) * -Math.expm1(-0.9 * dt);
    raise += (high - raise) * -Math.expm1(-0.8 * dt);
    Object.assign(seen, { room, raise, two, done, slid });
  });
  w.updates.push((_, fraction) => {
    const v = w.movement.pose,
      t = w.time,
      now = (key) => (seen[key] < was[key] ? seen[key] : mix(was[key], seen[key], fraction));
    const tilt = (0.5 * u.movement.value.y + 0.26 * Math.sin(t * 0.12)) * (1 - 0.4 * now('raise'));
    u.slope.value = tilt;
    const h = mix(4.7 + 1.86 * v[5] + 1.34 * Math.cos(t * 0.226), 10 + v[5], now('raise'));
    const both = now('two');
    w.view(
      [-Math.sin(tilt) * h + 0.82 * v[4], Math.cos(tilt) * h, 24],
      [0.72 * v[4], 0.26 * v[7], 0],
      mix(18.7 + 2.41 * v[6] + 1.6 * now('raise'), both ? 24.6 : 23.8, now('room')),
      1.53,
    );
    const over = now('done'),
      { marks } = once,
      s = first.way ? mix(first.last, first.s, fraction) : 0;
    // How far the ring has toppled from the picture into the plane of the gas.
    const sway = both
      ? 0.17 * (1 - Math.cos((Math.PI * Math.max(0, both - 6.6)) / 3))
      : 0.09 * (1 + Math.sin(0.5 * t)) * smooth(0, 6, s - marks.close);
    const lie = Math.max(sway, both ? smooth(6.6, 3, both) : 0, smooth(0.04, 0.56, over));
    // The disc: worn away while they wake, and spreading again from the ring.
    let edge = 10,
      coiled = smooth(0.7, 2.6, asleep);
    if (both) {
      edge = mix(10, 0.6, smooth(2.4, 6.2, both));
      coiled = smooth(0, 1, both);
    } else if (first.way) {
      edge = mix(10, 0.6, smooth(marks.out - 1, marks.near + 9, s));
      coiled = 1;
    }
    u.rest.value.set(
      edge,
      both ? wide : ring,
      first.way ? mix(-0.6, 7.5, smooth(0.27, 1, over)) : -0.6,
      1.6 * smooth(1, 0.7, over),
    );
    u.coil.value.x = first.way && edge < 1 ? 0 : coiled;
    u.coil.value.y = now('slid');
    u.coil.value.w = first.way ? 6 : 6 * smooth(0.7, 3.4, asleep);
    // Three frames to fly in: that of the viewer, that of the gas, and one on its way
    // from the first to the second.
    const z = unit(w.camera.position.toArray()),
      x = unit(cross([0, 1, 0], z)),
      y = cross(z, x),
      n = [-Math.sin(tilt), Math.cos(tilt), 0],
      a = [n[1], -n[0], 0],
      turn = (lie * Math.PI) / 2,
      tx = unit([0, 1, 2].map((i) => mix(x[i], a[i], lie))),
      ty = unit([0, 1, 2].map((i) => Math.cos(turn) * y[i] + (i === 2 ? Math.sin(turn) : 0))),
      tz = cross(tx, ty);
    const frame = ([px, py, pz, ux, uy, uz, flat, wave], s, time) => {
      py += wave * Math.sin(0.92 * s + 0.6 * time);
      const place = (qx, qy, qz) =>
        [0, 1, 2].map(
          (i) =>
            (1 - flat) * (qx * tx[i] + qy * ty[i] + qz * tz[i]) +
            flat * (qx * a[i] + qy * n[i] + (i === 2 ? qz : 0)),
        );
      return [place(px, py, pz), place(ux, uy, uz)];
    };
    frame.depth = (p) => dot(p, z);
    frame.toUs = (p) => unit(along(w.camera.position.toArray(), p, -1));
    const { out } = marks;
    const melt = (f) => smooth(0.45 - 0.35 * f, 0.72 - 0.25 * f, over);
    for (const one of pair)
      one.pose(
        fraction,
        frame,
        still ? 0.4 * t : t,
        both
          ? (f) => Math.max(1 - smooth(1.2 + 2.4 * f, 3 + 2.6 * f, both), melt(f))
          : (f, s) => Math.max(smooth(out + 0.4, out - 5.4, s), melt(f)),
      );
    u.lamp.value = Math.max(smooth(1, 9, edge), smooth(0.45, 1, over));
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
// Sparks where scales turn to light, or light to scales.
function shed(w, { own, texture }, i) {
  const name = 'thread' + i;
  w.uniforms[name] = own.spine;
  scatter(
    w,
    1500,
    /* glsl */ `
    float own=hash21(vec2(id,3.)),t=fract(hash21(vec2(id,7.))+clock*(.3+.3*own));
    int k=int(own*${stations - 2}.);
    vec4 a=texelFetch(${name},ivec2(k,0),0),b=texelFetch(${name},ivec2(k+1,0),0);
    float turning=4.*a.w*(1.-a.w);
    if(turning<.02){p=vec3(0.,0.,99.);size=0.;alpha=0.;}
    else{
      vec3 back=normalize(b.xyz-a.xyz+1.e-4),side=normalize(cross(back,vec3(.2,1.,.3)));
      float r=tau*hash21(vec2(5.,id));
      p=a.xyz+back*1.6*t+(side*cos(r)+cross(back,side)*sin(r))*(.2+.75*t*sqrt(hash21(vec2(id,1.))));
      size=.018+.032*hash21(vec2(id,9.));
      float seen;
      p=bent(p,0.,seen);
      paint=mix(mix(dye[1],dye[2],smoothstep(-2.5,2.5,p.x)),vec3(1.4,1.2,.9),.45)*seen;
      alpha=turning*.8*falloff(t);
    }
  `,
    { code: bentGLSL + `uniform highp sampler2D ${name};`, order: 9 },
  );
}
