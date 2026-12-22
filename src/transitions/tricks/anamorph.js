import { clamp, random, smooth } from '../../random.js';
import { haze, room, stage } from './studio.js';

// The old picture stands still, then we step aside: it was painted on some
// hundred panes of glass that hang at very different depths and only make a
// picture from that one spot. The panes swarm together into a butterfly. It
// claps its wings, and when they open they are painted with the next picture.
// It bursts, the panes hang in the air again, and as we step back to the one
// right spot they snap together into the new world.
//
// Every pane is a cell of one grid. The middle column is the body, the columns
// beside it are the wings, the upper rows the fore wings and the lower ones the
// hind wings, so the picture on the wings is still in order.
const degrees = Math.PI / 180;
const fore = [1.47, 1.4, 1.22, 1.06, 1.02],
  hind = [0.98, 1.06, 1.0, 1.27, 0.86];
const waist = [0.02, 0.062, 0.07, 0.098, 0.085, 0.062, 0.055, 0.04, 0.012];
const table = (list, v) => {
  const x = clamp(v, 0, 1) * (list.length - 1),
    i = Math.min(list.length - 2, Math.floor(x));
  return list[i] + (list[i + 1] - list[i]) * (x - i);
};

// Where the wing has the point u (body to margin), v (front to back).
function wing(u, v, back) {
  const angle = back ? -13 - 72 * v : 54 - 64 * v;
  const bow = back ? 0 : 15 * (1 - v) * Math.sin(Math.PI * u);
  const a = (angle + bow) * degrees,
    r = table(back ? hind : fore, v) * (0.09 + 0.91 * u ** 0.85);
  return [0.075 + r * Math.cos(a), (back ? 0.03 : 0.08) + r * Math.sin(a)];
}

// The panes: `home` is the outline in the old and new frames, `wings` the same
// corners in the butterfly, `part` 0 for the body, 1 fore wing, 2 hind wing.
export function panes(ax, ay, salt) {
  const rng = random(Math.floor(salt * 1e5));
  const upright = ay > ax;
  const across = upright ? 9 : 13,
    down = upright ? 12 : 8,
    middle = (across - 1) / 2;
  const grid = Array.from({ length: down + 1 }, (_, j) =>
    Array.from({ length: across + 1 }, (_, i) => {
      const loose = (n, size) => (n && size ? 0.62 * (rng() - 0.5) : 0);
      return [
        ax * ((2 * (i + loose(i, i < across))) / across - 1),
        ay * (1 - (2 * (j + loose(j, j < down))) / down),
      ];
    }),
  );
  const list = [];
  for (let j = 0; j < down; j++)
    for (let i = 0; i < across; i++) {
      const back = j >= down / 2,
        side = Math.sign(i - middle);
      const place = (ci, cj) => {
        const v = cj / down;
        if (!side) return [(ci - middle - 0.5) * 2 * table(waist, v), 0.45 - 1.12 * v];
        const u = (side > 0 ? ci - middle - 1 : middle - ci) / middle;
        const [x, y] = wing(u, 2 * v - (back ? 1 : 0), back);
        return [side * x, y];
      };
      // Counter-clockwise from the lower left.
      let corners = [
        [i, j + 1],
        [i + 1, j + 1],
        [i + 1, j],
        [i, j],
      ];
      const cells = [];
      if (side && rng() < 0.2) {
        const turn = rng() < 0.5 ? 1 : 0;
        corners = [...corners.slice(turn), ...corners.slice(0, turn)];
        cells.push([0, 1, 2], [0, 2, 3]);
      } else cells.push([0, 1, 2, 3]);
      for (const cell of cells)
        list.push({
          part: side ? (back ? 2 : 1) : 0,
          home: cell.map((n) => grid[corners[n][1]][corners[n][0]]),
          wings: cell.map((n) => place(...corners[n])),
          dice: [rng(), rng(), rng()],
        });
    }
  return list;
}
const middleOf = (ring) => [0, 1].map((k) => ring.reduce((sum, p) => sum + p[k], 0) / ring.length);

// Triangles: a front, a back and the edge between them for every pane.
function build(list) {
  const out = { home: [], wings: [], hearts: [], dice: [], look: [] };
  for (const { part, home, wings, dice } of list) {
    const h = middleOf(home),
      w = middleOf(wings);
    // How far the middle is from the nearest edge, for a ground edge of even width.
    const inside = (ring, m) =>
      Math.min(
        ...ring.map((p, i) => {
          const o = ring[(i + 1) % ring.length],
            dx = o[0] - p[0],
            dy = o[1] - p[1];
          return Math.abs(dx * (m[1] - p[1]) - dy * (m[0] - p[0])) / Math.hypot(dx, dy);
        }),
      );
    const deep = [inside(home, h), inside(wings, w)];
    const add = (i, layer, inward, edge) => {
      out.home.push(...(i < 0 ? h : home[i]), layer, part);
      out.wings.push(...(i < 0 ? w : wings[i]));
      out.hearts.push(...h, ...w);
      out.dice.push(...dice);
      out.look.push(inward * deep[0], inward * deep[1], edge);
    };
    home.forEach((_, i) => {
      const o = (i + 1) % home.length;
      (add(-1, 0, 1, 0), add(i, 0, 0, 0), add(o, 0, 0, 0));
      (add(-1, 1, 1, 0), add(o, 1, 0, 0), add(i, 1, 0, 0));
      (add(i, 0, 0, 1), add(i, 1, 0, 1), add(o, 1, 0, 1));
      (add(i, 0, 0, 1), add(o, 1, 0, 1), add(o, 0, 0, 1));
    });
  }
  return out;
}

const common = `
uniform mat4 view,butterfly;
uniform vec3 eye;
uniform float focal,away,flap,clap;
uniform sampler2D haze;
varying vec3 at;
varying vec2 paint;
varying vec3 mark;
varying float depth;
float rise(float t){t=clamp(t,0.,1.);return t*t*t*(t*(6.*t-15.)+10.);}
`;
const place = `
// A wing swings on the body. The hind wing comes a little later.
vec3 winged(vec2 w,float part,float back){
  if(part<.5){
    // The body is round: its two sides fall away.
    return (butterfly*vec4(w.x,w.y,back>.5?-.07:.05,1.)).xyz;
  }
  float a=part<1.5?flap:flap*.86+.07;
  float s=sign(w.x),x=abs(w.x);
  vec3 p=vec3(s*x*cos(a),w.y,x*sin(a)),n=vec3(-s*sin(a),0.,cos(a));
  p-=n*(back*.02+(part>1.5?.03:0.));
  return (butterfly*vec4(p,1.)).xyz;
}
void put(vec3 p){
  at=p;
  vec3 v=(view*vec4(p,1.)).xyz;
  depth=-v.z;
  float near=.04*focal,far=14.*focal;
  gl_Position=vec4(focal*v.xy/aspect,(depth*(far+near)-2.*far*near)/(far-near),depth);
}`;
const look = `
vec3 air(){return textureLod(haze,gl_FragCoord.xy/(2.*aspect)*2./height,0.).rgb;}
vec3 lamp(){vec3 c=air()*2.5;return vec3(.47,.47,.5)+c/(1.+.8*luma(c));}
// Glass in the light of the room.
vec3 lit(vec3 c,vec3 n,float gloss){
  vec3 v=normalize(eye-at),l=normalize(vec3(-.45*hand,.7,.7));
  float shade=.66+.5*max(dot(n,l),0.);
  float rim=pow(1.-abs(dot(n,v)),4.);
  float glint=pow(max(dot(reflect(-l,n),v),0.),40.);
  float sheet=pow(max(dot(reflect(-l,n),v),0.),5.);
  vec3 k=c*shade*1.12+lamp()*(gloss*(.3*rim+glint*(.3+.5*pulse.w))+.05*sheet)*(1.-.6*luma(c));
  k/=1.+.15*k*k;
  float fog=1.-exp(-max(depth/focal-1.,0.)*.9);
  return mix(c,mix(k,air()*.7,fog*.8),away);
}`;

export const anamorph = {
  name: 'anamorph',
  proxy: 'folds',
  seconds: 6.6,
  suits: (a, b) => 0.62 + 0.12 * (a[5] + b[5]) + 0.1 * Math.abs(a[3] - b[3]),
  make(kit) {
    const { T, renderer } = kit;
    const mine = {
      view: { value: new T.Matrix4() },
      butterfly: { value: new T.Matrix4() },
      eye: { value: new T.Vector3() },
      focal: { value: 1 },
      away: { value: 0 },
      flap: { value: 0 },
      clap: { value: 0 },
    };
    const air = haze(kit);
    mine.haze = air.map;
    // Until it has gone, the picture behind them hides the seams.
    const back = room(kit, { haze: mine.haze, away: mine.away }, 1.6);
    const cloud = new T.BufferGeometry();
    const glass = kit.mesh(
      cloud,
      `${common}
      attribute vec4 home,hearts;
      attribute vec2 wings;
      attribute vec3 dice,look;
      ${place}
      mat3 spin(vec3 a,float t){
        float c=cos(t),s=sin(t);
        return mat3(c)+(1.-c)*outerProduct(a,a)+s*mat3(0.,a.z,-a.y,-a.z,0.,a.x,a.y,-a.x,0.);
      }
      // A pane on its way out from the one right eye, thicker away from it, so
      // that from there no edge of it can be seen.
      vec3 hang(vec2 p,float k,float back){
        float s=mix(.62,1.5,k)*(1.+.007*back);
        return mix(vec3(0.,0.,focal),vec3(p,0.),s);
      }
      void main(){
        paint=home.xy;
        float k=dice.x,back=home.z,part=home.w;
        // Those nearest to the body leave first and arrive last.
        float far=length(hearts.zw);
        float go=rise((q-.12-.05*far-.05*dice.y)/.2),come=rise((q-.64-.03*(1.4-far)-.04*dice.y)/.17);
        float u=go*(1.-come);mark=vec3(mix(look.x,look.y,u),look.z,dice.x);
        float fly=sin(pi*clamp(u,0.,1.));
        float depth_=q<.5?k:fract(k*7.3+dice.z);
        // Free of the wall a pane also turns a little about itself.
        float loose=ramp(.05,.22,q)*(1.-ramp(.76,.905,q));
        vec3 axis=normalize(vec3(dice.yz-.5,.35*(dice.x-.5))+1e-3);
        vec3 c=hang(hearts.xy,depth_,0.),h=hang(home.xy,depth_,back)-c;
        h=spin(axis,loose*(.55*(dice.z-.5)*2.+.3*sin(age*1.3+k*20.)+pulse.w*.12))*h;
        c+=axis*pulse.x*.05*loose;
        vec3 cw=winged(hearts.zw,part,0.),w=winged(wings,part,back)-cw;
        // In between they swirl round the butterfly and tumble.
        vec3 p=mix(c,cw,u);
        float turn_=hand*fly*(q<.5?1.5:-1.1)*(.6+.8*dice.y);
        p.xz=rot(turn_)*p.xz;
        p.y+=fly*(dice.z-.5)*.7;
        vec3 shape=spin(axis,6.2832*(q<.5?go:-come))*mix(h,w,u);
        put(p+shape);
      }`,
      `${common}
      ${look}
      void main(){
        vec3 n=normalize(cross(dFdx(at),dFdy(at)));
        if(dot(n,eye-at)<0.)n=-n;
        vec2 uv=frame(paint);
        vec3 a=was(uv),b=will(uv);
        // The wings close upwards, and the side they show then is the next picture.
        vec3 c=gl_FrontFacing||mark.y>.5?mix(a,b,clap):mix(b,a,step(.78,q));
        float free_=away;
        // A dark pane still holds some light, as colored glass does.
        c*=1.+.35*free_*(1.-luma(c));c+=free_*(air()*.5+.012)*(1.-c)*(1.-c);
        // No two panes sit quite even in their lead.
        vec3 bent=normalize(n+.22*(vec3(mark.z,fract(mark.z*7.7),fract(mark.z*13.1))-.5));
        vec3 k=lit(c,bent,1.);
        if(mark.y>.5)k=mix(c,c*.8+air()*.4+lamp()*(.06+.5*pow(abs(n.y),3.)+.3*pulse.w),free_);
        else{
          // A bright ground edge, and a dark line of lead inside it.
          float px=max(fwidth(mark.x),1e-5);
          float wide=max(.0045,1.1*px);
          float edge=1.-smoothstep(wide-px,wide+px,mark.x);
          float shade=(1.-smoothstep(wide,wide*3.2,mark.x))*(1.-edge);
          vec3 l=normalize(vec3(-.45*hand,.7,.7));
          k*=1.-.45*shade*free_;
          k=mix(k,c*.7+lamp()*(.22+.75*pow(abs(dot(n,l)),3.)+.4*pulse.z),edge*free_*.85);
        }
        gl_FragColor=vec4(land(k),1.);
      }`,
      mine,
      { depth: true },
    );
    // Two feelers, drawn out of the head when the butterfly is whole.
    const curve = new T.CatmullRomCurve3(
      [
        [0.02, 0.42, 0.02],
        [0.07, 0.62, 0.09],
        [0.17, 0.83, 0.13],
        [0.31, 0.96, 0.12],
        [0.36, 0.95, 0.1],
      ].map((p) => new T.Vector3(...p)),
    );
    const tube = new T.TubeGeometry(curve, 24, 0.0085, 7);
    const pair = new T.InstancedBufferGeometry();
    pair.index = tube.index;
    for (const key of ['position', 'uv']) pair.setAttribute(key, tube.attributes[key]);
    pair.instanceCount = 2;
    const feelers = kit.mesh(
      pair,
      `${common}
      ${place}
      void main(){
        float grown=ramp(.35,.42,q)*(1.-ramp(.62,.655,q));
        mark=vec3(uv.x,grown,0.);paint=vec2(0.);
        vec3 p=position;
        p.x*=gl_InstanceID==0?1.:-1.;
        put((butterfly*vec4(p,1.)).xyz);
      }`,
      `${common}
      ${look}
      void main(){
        if(mark.x>mark.y)discard;
        gl_FragColor=vec4(lamp()*(.5+.5*ramp(.85,1.,mark.x)),1.);
      }`,
      mine,
      { depth: true },
    );
    const deep = stage(kit);
    const zero = new T.Vector3(),
      up = new T.Vector3(0, 1, 0);
    const turn = new T.Euler(),
      still = new T.Vector3(1, 1, 1),
      at = new T.Vector3(),
      spin = new T.Quaternion();
    // Stops on the walk: the moment, the angle, the height and the distance.
    const walk = [
      [0.02, 0, 0, 1],
      [0.2, -0.55, 0.14, 1.1],
      [0.43, -0.34, 0.3, 0.96],
      [0.68, 0.6, 0.12, 1.08],
      [0.905, 0, 0, 1],
    ];
    const stroll = (q) => {
      let i = 0;
      while (i < walk.length - 2 && q > walk[i + 1][0]) i++;
      const [a, b] = [walk[i], walk[i + 1]];
      const t = smooth(0, 1, clamp((q - a[0]) / (b[0] - a[0]), 0, 1));
      return [1, 2, 3].map((k) => a[k] + (b[k] - a[k]) * t);
    };
    let ready = false;
    return ({ next, pass, target, first }) => {
      const solid = deep.open(next);
      const { q, age } = pass;
      if (first || !ready) {
        const { x, y } = kit.u.aspect.value;
        const set = build(panes(x, y, pass.salt));
        // Frees the panes of the last time.
        cloud.dispose();
        cloud.setAttribute('position', new T.Float32BufferAttribute((set.home.length / 4) * 3, 3));
        for (const [key, size] of [
          ['home', 4],
          ['wings', 2],
          ['hearts', 4],
          ['dice', 3],
          ['look', 3],
        ])
          cloud.setAttribute(key, new T.Float32BufferAttribute(set[key], size));
        cloud.setDrawRange(0, set.home.length / 4);
        mine.focal.value = 2.5 * Math.max(x, y);
        ready = true;
      }
      const { focal } = mine;
      const [angle, lift, far] = stroll(q);
      const eye = mine.eye.value.set(
        Math.sin(angle * pass.hand) * Math.cos(lift),
        Math.sin(lift),
        Math.cos(angle * pass.hand) * Math.cos(lift),
      );
      eye.multiplyScalar(focal.value * far);
      mine.view.value.lookAt(eye, zero, up).setPosition(eye).invert();
      mine.away.value = smooth(0.02, 0.17, q) * (1 - smooth(0.83, 0.95, q));
      // It rests open, beats once, then claps its wings shut and opens them again.
      const shut = Math.exp(-(((q - 0.515) / 0.026) ** 2));
      const beat = Math.sin(Math.max(0, age - 0.36 * pass.duration) * 9) * smooth(0.36, 0.4, q);
      mine.flap.value = (0.24 + 0.24 * beat * (1 - shut) + 0.1 * pass.sound[0]) * (1 - shut) + 1.5 * shut;
      mine.clap.value = q < 0.515 ? 0 : 1;
      const size = Math.min(kit.u.aspect.value.x / 1.6, 0.7);
      turn.set(-0.42, 0.1 * Math.sin(age * 1.7), 0.16 * pass.hand * Math.cos(age * 1.3));
      at.set(0, 0.02 - 0.09 * mine.flap.value + 0.05 * Math.sin(age * 2), 0.1);
      mine.butterfly.value.compose(at, spin.setFromEuler(turn), still.setScalar(size));
      air.draw();
      renderer.autoClear = true;
      back(solid);
      renderer.autoClear = false;
      glass(solid);
      if (q > 0.35 && q < 0.66) feelers(solid);
      deep.show(target);
    };
  },
};
