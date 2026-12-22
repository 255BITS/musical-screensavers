import { clamp, mix, smooth } from '../../random.js';
import { pose, sheetOf } from './crane.js';
import { haze, room, stage } from './studio.js';

// The old picture is a sheet of paper with the next one printed on its back.
// It folds itself into a crane, which flies round in one wide turn, passes over
// us, and opens in the air with the other side down.

// [when, heading, up, x, y, depth]. The first and the last pose are the sheet
// itself, seen from its front and from its back.
const d = Math.SQRT1_2;
const route = [
  [0.1, [d, d, 0], [0, 0, 1], 0, 0, 0],
  [0.24, [0.8, 0.5, 0.2], [-0.2, 0.45, 0.85], -0.1, -0.04, -0.5],
  [0.38, [0.93, 0.12, 0.3], [-0.16, 0.84, 0.5], -0.3, -0.2, -0.46],
  [0.5, [0.74, 0.02, 0.66], [-0.3, 0.8, 0.52], 0.3, -0.06, -0.38],
  [0.6, [-0.2, 0.04, 0.95], [-0.3, 0.82, 0.42], 0.42, 0.04, -0.3],
  [0.72, [-0.6, 0.62, 0.5], [-0.12, 0.5, -0.8], 0.06, 0.04, -0.3],
  [0.86, [-d, d, 0], [0, 0, -1], 0, 0, 0],
];

export const origami = {
  name: 'origami',
  proxy: 'folds',
  seconds: 7,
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
      attitude: { value: new T.Matrix4() },
      upright: { value: 0 },
      focal: { value: 4 },
    };
    const back = room(kit, { haze: mine.haze, away: mine.away });
    const paper = new T.BufferGeometry();
    const sheet = kit.mesh(
      paper,
      `attribute vec2 spot;
      uniform mat4 attitude;
      uniform float focal,upright;
      varying vec3 at;
      varying vec2 page,home,other;
      void main(){
        // The back is read when the sheet has turned over about its short side.
        page=home=spot;other=vec2(-spot.x,spot.y);
        if(upright>.5){home=vec2(-home.y,home.x);other=vec2(-other.y,other.x);}
        vec4 v=attitude*vec4(position,1.);
        at=v.xyz;
        float depth=focal-v.z,near=.05*focal,far=8.*focal;
        gl_Position=vec4(focal*v.xy/aspect,(depth*(far+near)-2.*far*near)/(far-near),depth);
      }`,
      `uniform sampler2D haze;
      uniform float focal,away,crisp;
      varying vec3 at;
      varying vec2 page,home,other;
      void main(){
        vec3 n=normalize(cross(dFdx(at),dFdy(at)));
        vec3 v=normalize(vec3(0.,0.,focal)-at);
        n*=sign(dot(n,v));
        // The picture reads the right way round only from its own side.
        vec2 a=dFdx(page),b=dFdy(page);
        vec3 c=a.x*b.y>a.y*b.x?was(frame(home)):will(frame(other));
        // Thin paper glows in the light of the room, or a night would be lost in it.
        c=mix(c,pow(c,vec3(.6))*1.04+.03,crisp);
        // Printed on white stock: the fiber shows, and the darkest ink is gray.
        float fiber=fbm(page*vec2(38.,46.))-.5+.5*(noise(page*260.)-.5);
        vec3 lamp=textureLod(haze,clamp(frame(at.xy),0.,1.),0.).rgb;
        vec3 ink=c*.94+.03+.05*crisp*(1.-c)*(1.-luma(c))+.05*fiber*(.25+c);
        vec3 l=normalize(vec3(-.55*hand,.75,.7));
        float day=dot(n,l),sky=.5+.5*n.y;
        float shade=.62+.54*max(day,0.)+.16*sky;
        // Light comes through a sheet that faces away from it.
        shade+=.22*max(-day,0.);
        float sheen=pow(max(dot(reflect(-l,n),v),0.),14.);
        ink=ink*shade*1.06+(lamp*1.4+.07)*(sheen*.5+.2*pow(1.-abs(dot(n,v)),3.));
        gl_FragColor=vec4(land(mix(c,ink,away)),1.);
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
      turn = new T.Quaternion();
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
      const flight = during(0.34, 0.42, 0.62, 0.74);
      // Slow deep beats. The outer half of a wing follows the inner one.
      const beat = (late) => Math.sin((q - 0.36) * (calm ? 26 : 40) - late);
      const depth = (0.46 + 0.1 * sound[0]) * (calm ? 0.5 : 1);
      pose(
        model,
        {
          hem: during(0.04, 0.17, 0.83, 0.95),
          fold: clamp((q - 0.15) / 0.24) * (1 - clamp((q - 0.66) / 0.19)),
          lift: 0.3 + flight * depth * beat(0),
          bend: -0.12 + flight * 0.75 * depth * beat(1),
        },
        paper.attributes.position.array,
      );
      paper.attributes.position.needsUpdate = true;
      mine.away.value = smooth(0, 0.08, q) * smooth(1, 0.92, q);
      mine.crisp.value = during(0.15, 0.35, 0.68, 0.85);
      const facing = keys[hand > 0 ? 0 : 1];
      turn.fromArray(along(q, (i) => facing[i])).normalize();
      const [px, py, pz] = along(q, (i) => route[i].slice(3));
      const m = mine.attitude.value;
      m.makeTranslation(px * hand * (up ? 0.5 : 1), py - 0.05 * flight * beat(0), pz * long * (up ? 1.7 : 1));
      // On an upright screen the sheet starts on its side and the bird does not.
      if (up) m.multiply(step.makeRotationZ((Math.PI / 2) * (1 - during(0.15, 0.36, 0.68, 0.86))));
      m.multiply(step.makeRotationFromQuaternion(turn));
      const solid = deep.open(next);
      air.draw();
      renderer.autoClear = true;
      back(solid);
      renderer.autoClear = false;
      sheet(solid);
      deep.show(target);
    };
  },
};
