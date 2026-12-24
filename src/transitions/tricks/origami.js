import { mix, smooth } from '../../random.js';
import { pose, sheetOf } from './crane.js';
import { haze, room, stage } from './studio.js';

// The old picture is a sheet of paper with the next one printed on its back.
// Its margins fold behind, the square closes into a tall diamond, two legs swing
// up as a neck and a tail, the wings open: a crane, with the old picture on every
// side of it. It wheels before us, and small cranes made of the next picture come
// to meet it. Then it folds back into the diamond and the square, turned about,
// and its margins open like two doors on the next scene.

// [when, heading, up, x, y, depth]. The first and the last pose are the sheet
// itself, seen from its front and from its back.
const d = Math.SQRT1_2;
const route = [
  [0.04, [d, d, 0], [0, 0, 1], 0, 0, 0],
  [0.14, [0.8, 0.58, 0.16], [-0.34, 0.24, 0.9], 0, 0.02, -0.46],
  [0.27, [1, 0.02, 0.1], [0, 0.97, 0.2], 0, 0, -0.34],
  [0.38, [0.95, 0.1, 0.28], [-0.16, 0.9, 0.42], -0.06, -0.24, 0.1],
  [0.48, [0.84, 0.36, 0.38], [-0.3, 0.72, 0.62], -0.14, -0.2, 0.14],
  [0.575, [0.3, 0.82, 0.48], [-0.32, -0.36, 0.88], 0.02, 0.04, 0],
  [0.66, [-0.84, 0.36, 0.38], [0.24, 0.76, 0.6], 0.12, -0.17, 0.06],
  [0.75, [-1, 0.02, 0.1], [0, 0.97, 0.16], 0, -0.02, -0.26],
  [0.86, [-0.78, 0.6, 0.1], [0.12, 0.22, -0.95], 0, 0, -0.42],
  [0.96, [-d, d, 0], [0, 0, -1], 0, 0, 0],
];
// The small ones: [x, y, depth, how it leans].
const flock = [
  [-1.9, 0.5, -3.4, 0.2],
  [-1.15, 0.85, -4.6, -0.1],
  [1.5, 0.75, -3.9, 0.15],
  [2.2, 0.25, -4.8, -0.2],
  [0.55, 1.15, -5.6, 0.1],
  [-2.6, -0.2, -5.2, 0.3],
  [1.75, -0.75, -3.2, -0.15],
  [-1.6, -0.8, -4.2, 0.1],
];
const crowd = 1 + flock.length;

export const origami = {
  name: 'origami',
  proxy: 'folds',
  seconds: 7.8,
  linger: [[0.86, 0.07, 0.6]],
  calm: true,
  // Two sides of different color, and not so busy that the creases are lost.
  suits: (a, b) => 0.6 - 0.08 * (a[5] + b[5]) + 0.12 * Math.abs(a[4] - b[4]),
  make(kit) {
    const { T, renderer } = kit;
    const air = haze(kit),
      deep = stage(kit);
    const mine = {
      haze: air.map,
      away: { value: 0 },
      crisp: { value: 0 },
      attitude: { value: Array.from({ length: crowd }, () => new T.Matrix4()) },
      upright: { value: 0 },
      flown: { value: new Array(crowd).fill(0) },
      focal: { value: 4 },
    };
    const back = room(kit, { haze: mine.haze, away: mine.away }, 1.35);
    // One draw for the crane and its company: the first is the crane.
    const paper = new T.InstancedBufferGeometry();
    const sheet = kit.mesh(
      paper,
      `attribute vec2 spot;
      uniform mat4 attitude[${crowd}];
      uniform float flown[${crowd}];   // 0 for the crane, else how far off a small one is
      varying float off;
      uniform float focal,upright;
      varying vec3 at;
      varying vec2 page,home,other;
      void main(){
        // The back is read when the sheet has turned over about its short side.
        page=home=spot;other=vec2(-spot.x,spot.y);
        if(upright>.5){home=vec2(-home.y,home.x);other=vec2(-other.y,other.x);}
        off=flown[gl_InstanceID];
        vec4 v=attitude[gl_InstanceID]*vec4(position,1.);
        at=v.xyz;
        float depth=focal-v.z,near=.05*focal,far=8.*focal;
        gl_Position=vec4(focal*v.xy/aspect,(depth*(far+near)-2.*far*near)/(far-near),depth);
      }`,
      `uniform sampler2D haze;
      uniform float focal,away,crisp;
      varying float off;
      varying vec3 at;
      varying vec2 page,home,other;
      float crease(vec2 p,vec2 a,vec2 b){
        vec2 d=b-a;
        return length(p-a-d*clamp(dot(p-a,d)/dot(d,d),0.,1.));
      }
      void main(){
        vec3 n=normalize(cross(dFdx(at),dFdy(at)));
        vec3 v=normalize(vec3(0.,0.,focal)-at);
        n*=sign(dot(n,v));
        // The picture reads the right way round only from its own side.
        vec2 a=dFdx(page),b=dFdy(page);
        bool front=a.x*b.y>a.y*b.x;
        vec3 c=off>0.?will(frame(home*.6)):front?was(frame(home)):will(frame(other));
        // Printed on warm stock: a night is ink, not a hole, and white is paper, not a lamp.
        float l0=luma(c);
        vec3 ink=c*(1.+1.1*crisp*(1.-l0)*(1.-l0))+crisp*vec3(.075,.07,.064)*(1.-l0);
        ink=mix(ink,ink*vec3(.93,.9,.85),crisp);
        // The fiber shows.
        float fiber=fbm(page*vec2(38.,46.))-.5+.5*(noise(page*260.)-.5);
        ink+=.05*fiber*(.25+c);
        vec3 lamp=textureLod(haze,clamp(frame(at.xy),0.,1.),0.).rgb;
        vec3 l=normalize(vec3(-.55*hand,.7,.62));
        float day=dot(n,l);
        float shade=mix(1.,.5+.72*max(day,0.)+.2*(.5+.5*n.y)+.2*max(-day,0.),ramp(0.,.6,crisp)+(1.-ramp(0.,.6,crisp))*.6);
        // Where it has been folded the paper is worn pale, with a valley beside it.
        vec2 s=abs(page);if(s.x>1.)s.x=2.-s.x;
        float hem=abs(abs(page.x)-1.);
        if(s.y>s.x)s=s.yx;
        float line=min(min(crease(s,vec2(0.),vec2(1.)),crease(s,vec2(0.),vec2(.5858,0.))),
          min(min(crease(s,vec2(.5858,0.),vec2(1.)),crease(s,vec2(.5858,0.),vec2(.2929))),crease(s,vec2(.5858,0.),vec2(1.,0.))));
        line=min(line,hem);
        float px=length(fwidth(page))*.7,worn=.0045+px;
        ink=mix(ink,vec3(.86,.83,.77)*(.55+.45*l0),.62*crisp*(1.-smoothstep(worn*.4,worn*1.4,line)));
        shade*=1.-.15*crisp*exp(-line*55.);
        // The cut edge of the sheet.
        vec2 rim=(aspect.x>aspect.y?aspect:aspect.yx)-abs(page);
        ink=mix(ink,vec3(.9,.87,.8),.75*crisp*(1.-smoothstep(worn*.6,worn*1.6,min(rim.x,rim.y))));
        float sheen=pow(max(dot(reflect(-l,n),v),0.),18.);
        ink=ink*shade+(lamp*.8+.04)*(sheen*.32+.35*pow(1.-abs(dot(n,v)),3.));
        // Bright paper rolls off well before white.
        ink=mix(ink,ink/(1.+.26*ink*ink),crisp);
        c=mix(c,ink,away);
        if(off>0.)c=mix(c,lamp*2.1+.02,off);
        gl_FragColor=vec4(land(c),1.);
      }`,
      mine,
      { depth: true },
    );
    const keys = [1, -1].map((hand) => {
      const local = new T.Matrix4().makeBasis(
        new T.Vector3(hand * d, d, 0),
        new T.Vector3(0, 0, 1),
        new T.Vector3(d, -hand * d, 0),
      );
      local.transpose();
      let last;
      return route.map(([, heading, up]) => {
        const x = new T.Vector3(heading[0] * hand, heading[1], heading[2]).normalize(),
          y = new T.Vector3(up[0] * hand, up[1], up[2]);
        y.addScaledVector(x, -x.dot(y)).normalize();
        const turn = new T.Matrix4().makeBasis(x, y, x.clone().cross(y)).multiply(local);
        const q = new T.Quaternion().setFromRotationMatrix(turn).toArray();
        if (last && q.reduce((sum, v, i) => sum + v * last[i], 0) < 0) q.forEach((v, i) => (q[i] = -v));
        return (last = q);
      });
    });
    // A smooth curve through the values of all keys, at rest at both ends.
    const along = (q, value) => {
      if (q <= route[0][0]) return value(0);
      const n = route.length - 1;
      if (q >= route[n][0]) return value(n);
      const i = route.findIndex((_, j) => q < route[j + 1][0]);
      const t0 = route[i][0],
        long = route[i + 1][0] - t0,
        t = (q - t0) / long;
      const slope = (j) => {
        if (!j || j === n) return value(j).map(() => 0);
        const a = value(j - 1),
          b = value(j + 1);
        return a.map((v, k) => (b[k] - v) / (route[j + 1][0] - route[j - 1][0]));
      };
      const [a, b, u, v] = [value(i), value(i + 1), slope(i), slope(i + 1)];
      const s = t * t * (3 - 2 * t);
      return a.map((x, k) => mix(x, b[k], s) + long * t * (1 - t) * ((1 - t) * u[k] - t * v[k]));
    };
    const step = new T.Matrix4(),
      turn = new T.Quaternion(),
      friend = new T.Quaternion();
    let model = null;
    return ({ next, pass, target }) => {
      const { x, y } = kit.u.aspect.value;
      const long = Math.max(x, y);
      const { q, hand, sound, calm } = pass;
      if (model?.long !== long || model.hand !== hand) {
        model = sheetOf(long, hand);
        const spots = model.triangles.flatMap((parts) => parts.flatMap((part) => part.home));
        paper.dispose();
        paper.setAttribute(
          'position',
          new T.Float32BufferAttribute(new Float32Array((spots.length / 2) * 3), 3),
        );
        paper.setAttribute('spot', new T.Float32BufferAttribute(spots, 2));
        mine.focal.value = 2.3 * long;
        mine.upright.value = y > x ? 1 : 0;
      }
      const up = mine.upright.value;
      const during = (a, b, c, e) => smooth(a, b, q) * (1 - smooth(c, e, q));
      const flight = during(0.36, 0.44, 0.6, 0.69),
        open = during(0.29, 0.41, 0.6, 0.71);
      // Slow deep beats. The outer half of a wing follows the inner one.
      const beat = (late) => Math.sin((q - 0.4) * (calm ? 26 : 42) - late);
      const depth = (0.44 + 0.1 * sound[0]) * (calm ? 0.5 : 1);
      const doors = [0, 0.028].map((late) => during(0.04 + late, 0.13 + late, 0.845 + late, 0.93 + late));
      pose(
        model,
        {
          hem: doors,
          fold: during(0.16, 0.27, 0.75, 0.845),
          legs: during(0.275, 0.385, 0.62, 0.72),
          lift: mix(1.47, 0.34 + flight * depth * beat(0), open),
          bend: open * (-0.12 + flight * 0.75 * depth * beat(1)),
        },
        paper.attributes.position.array,
      );
      paper.attributes.position.needsUpdate = true;
      mine.away.value = smooth(0, 0.07, q) * smooth(1, 0.94, q);
      mine.crisp.value = during(0.03, 0.16, 0.83, 0.95);
      const facing = keys[hand > 0 ? 0 : 1];
      turn.fromArray(along(q, (i) => facing[i])).normalize();
      const [px, py, pz] = along(q, (i) => route[i].slice(3));
      const m = mine.attitude.value[0];
      m.makeTranslation(px * hand * (up ? 0.5 : 1), py - 0.05 * flight * beat(0), pz * long * (up ? 1.7 : 1));
      // On an upright screen the sheet starts on its side and the bird does not.
      if (up) m.multiply(step.makeRotationZ((Math.PI / 2) * (1 - during(0.13, 0.27, 0.75, 0.88))));
      m.multiply(step.makeRotationFromQuaternion(turn));
      const solid = deep.open(next);
      air.draw();
      renderer.autoClear = true;
      back(solid);
      renderer.autoClear = false;
      const company = during(0.37, 0.46, 0.6, 0.69);
      paper.instanceCount = company > 0 ? crowd : 1;
      if (company > 0) {
        // They come out of the distance on their own side and are gone again.
        const drift = (q - 0.55) * (calm ? 1 : 3.4);
        flock.forEach(([fx, fy, fz, lean], i) => {
          const m = mine.attitude.value[i + 1];
          mine.flown.value[i + 1] = 1 - company * (0.78 + 0.05 * fz);
          m.makeTranslation(
            hand * (fx * (up ? 0.6 : 1) - drift * (1 + 0.12 * i)) * 1.4,
            (fy * (up ? 1.7 : 1) + 0.05 * Math.sin(3 * pass.age + i)) * 1.4,
            fz * long * 0.62,
          );
          m.multiply(step.makeRotationFromQuaternion(friend.fromArray(facing[6]))).multiply(
            step.makeRotationX(lean),
          );
          m.multiply(step.makeScale(0.62, 0.62, 0.62));
        });
      }
      sheet(solid);
      deep.show(target);
    };
  },
};
