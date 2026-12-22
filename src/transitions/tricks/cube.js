import { clamp, mix, smooth } from '../../random.js';
import { haze, stage } from './studio.js';

// The old picture is one side of a puzzle cube. We draw back, and it twists by
// itself, a turn to a beat. It seems to get hopelessly mixed up. But the pieces
// that come round belong to the next picture, and the last turn solves it.
//
// It is an honest cube. These eight turns, found by a search through two hundred
// thousand states from either end, bring every sticker of the three hidden sides
// to the three that we see. So each sticker carries its true piece all along.
// [axis, layer, quarter turns]
export const turns = [
  [0, 1, -1],
  [2, 0, 1],
  [0, -1, 1],
  [0, 1, -1],
  [1, -1, 2],
  [0, 0, 2],
  [1, 1, 2],
  [0, -1, 1],
];
const cubies = Array.from({ length: 27 }, (_, i) => [
  (i % 3) - 1,
  (Math.floor(i / 3) % 3) - 1,
  Math.floor(i / 9) - 1,
]);
// The front, the top and the right side are seen, each with its picture upright.
const seen = (n) => n[0] + n[1] + n[2] > 0.5;
const onFace = (n, p) => (n[2] > 0.5 ? [p[0], p[1]] : n[1] > 0.5 ? [p[0], -p[2]] : [-p[2], p[1]]);

// How every cubie is turned after each number of moves: 0 none, 8 solved.
export function solve(T) {
  const axes = [new T.Vector3(1, 0, 0), new T.Vector3(0, 1, 0), new T.Vector3(0, 0, 1)];
  const poses = [cubies.map(() => new T.Quaternion())];
  const at = new T.Vector3();
  const moved = turns.map(([axis, layer, quarters], i) => {
    const step = new T.Quaternion().setFromAxisAngle(axes[axis], (quarters * Math.PI) / 2);
    const goes = cubies.map(
      (home, c) => Math.round(at.fromArray(home).applyQuaternion(poses[i][c]).getComponent(axis)) === layer,
    );
    poses.push(poses[i].map((q, c) => (goes[c] ? step.clone().multiply(q) : q)));
    return goes;
  });
  return { axes, poses, moved };
}

// All stickers. `page` is where a point lies on its picture, from -1 to 1 over
// the face of the cube, and which picture: 0 old, 1 new, 2 none, inside.
export function build(T, solved) {
  const last = solved.poses[turns.length];
  const list = { position: [], sharp: [], normal: [], page: [], tile: [], cubie: [] },
    index = [];
  const h = 1 / 3,
    r = 0.055;
  const ring = [-1, -1 + 0.4 * (r / h), -1 + r / h, 1 - r / h, 1 - 0.4 * (r / h), 1];
  const v = new T.Vector3(),
    n = new T.Vector3();
  cubies.forEach((home, c) => {
    for (let side = 0; side < 6; side++) {
      const axis = side >> 1,
        way = side & 1 ? -1 : 1;
      const normal = [0, 0, 0];
      normal[axis] = way;
      const outside = home[axis] === way;
      n.fromArray(normal).applyQuaternion(last[c]);
      const goal = n.toArray();
      const kind = !outside ? 2 : seen(normal) ? 0 : 1;
      const first = list.cubie.length;
      for (const b of ring)
        for (const a of ring) {
          const flat = [0, 0, 0];
          flat[axis] = way * h;
          flat[(axis + 1) % 3] = a * h;
          flat[(axis + 2) % 3] = b * h;
          const core = flat.map((x) => clamp(x, r - h, h - r));
          const out = v.set(...flat.map((x, i) => x - core[i])).normalize();
          const place = home.map((x) => (x * 2) / 3);
          list.position.push(...core.map((x, i) => place[i] + x + r * out.getComponent(i)));
          list.normal.push(out.x, out.y, out.z);
          const sharp = flat.map((x, i) => place[i] + x);
          list.sharp.push(...sharp);
          v.fromArray(sharp);
          if (kind === 1) v.applyQuaternion(last[c]);
          list.page.push(...(kind === 2 ? [0, 0] : onFace(kind ? goal : normal, v.toArray())), kind);
          list.tile.push(a, b);
          list.cubie.push(c);
        }
      for (let j = 0; j < 5; j++)
        for (let i = 0; i < 5; i++) {
          const k = first + j * 6 + i;
          index.push(k, k + 1, k + 6, k + 1, k + 7, k + 6);
        }
    }
  });
  const geometry = new T.BufferGeometry();
  const size = { page: 3, tile: 2, cubie: 1 };
  for (const [key, values] of Object.entries(list))
    geometry.setAttribute(key, new T.Float32BufferAttribute(values, size[key] ?? 3));
  geometry.setIndex(index);
  return geometry;
}

const begin = 0.17,
  end = 0.79;

export const cube = {
  name: 'cube',
  proxy: 'honeycomb',
  seconds: 7.4,
  calm: true,
  // The pieces of two pictures of different color are easy to tell apart, and a
  // large subject can be known by a ninth of it.
  suits: (a, b, heroes) =>
    0.56 + 0.12 * Math.abs(a[4] - b[4]) + 0.1 * Math.abs(a[3] - b[3]) + 0.06 * (heroes?.[1]?.[2] > 0.3),
  make(kit) {
    const { T, renderer } = kit;
    const air = haze(kit),
      deep = stage(kit);
    const solved = solve(T);
    const pose = cubies.map(() => new T.Vector4(0, 0, 0, 1));
    const own = {
      haze: air.map,
      pose: { value: pose },
      facing: { value: new T.Matrix3() },
      seat: { value: new T.Vector4(0, 0, 1, 0) }, // x, y, size, 1 while it is a thing in a room
      crop: { value: new T.Vector4(0, 0, 0, 0) }, // the middle of either picture on its side
      large: { value: new T.Vector2(1, 1) }, // the scale of either picture on its side
      ground: { value: -1 }, // where the table is
      veil: { value: 0 }, // 1 to lay the polish of the table over the reflection
      click: { value: 9 }, // seconds since the last turn ended
      upside: { value: 0 },
    };
    const light = `
      uniform sampler2D haze;
      uniform vec4 seat;
      uniform float ground;
      const float eye=4.6;
      vec3 soft(vec2 uv){return textureLod(haze,clamp(uv,0.,1.),0.).rgb;}
      // The lamps in the room, as something polished sees them.
      vec3 lamps(vec3 r){
        vec2 a=vec2(r.x*hand,r.y)/(1.+max(r.z,-.6));
        vec2 w=(a-vec2(-.42,.46))*rot(.12);
        float pane=(1.-ramp(.15,.175,abs(w.x)))*(1.-ramp(.19,.215,abs(w.y)));
        pane*=ramp(.004,.016,abs(w.x))*ramp(.004,.016,abs(w.y-.03));
        float strip=(1.-ramp(.03,.06,abs(a.x-.72)))*(1.-ramp(.3,.5,abs(a.y-.1)));
        return vec3(1.,.95,.88)*pane+(vec3(.7,.82,1.)+2.*soft(vec2(.8,.4)))*strip*.5;
      }`;
    const back = kit.pass(
      `${light}
      uniform float veil;
      void main(){
        vec2 p=plane(st);
        float level=ground*.58,down=level-p.y;
        if(veil>.5&&down<=0.)discard;
        // A dark room with a few lamps far out of focus, and a polished table.
        vec2 at=vec2(p.x,down>0.?level+down*1.2:p.y);
        float s=dot(at,vec2(.86*hand,.5));
        vec3 c=soft(frame(at*.8))*(.3+1.1*gauss((s+.2)*1.5)*ramp(-1.2,1.,at.y));
        c+=soft(vec2(.5+.1*at.x,.6))*.9*exp(-1.3*dot(at,at));
        for(int i=0;i<9;i++){
          float k=hash21(vec2(float(i)*3.7,salt)),k2=hash21(vec2(float(i)*1.9+4.,salt));
          vec2 o=vec2((float(i)+.2+.6*k)/9.*2.-1.,.1+.8*k2)*vec2(max(aspect.x,1.)*1.05,aspect.y);
          float R=.04+.13*k2*k2,l=length(at-o);
          float disc=(1.-ramp(R-.012,R+.006,l))*(.55+.45*ramp(.3*R,R,l));
          c+=(soft(vec2(k,k2))*2.2+vec3(.3,.18,.08)*k)*disc*(.42+.25*sin(age*.8+9.*k)+.25*pulse.w*step(.5,k2));
        }
        if(down>0.){
          // Dark planks, long ways, with a pool of light and a true shadow.
          float w=eye*ground/p.y;
          vec2 s=vec2(p.x*w/eye,eye-w);
          float board=s.y*1.7+.2,k=hash21(vec2(floor(board),salt));
          float seam=ramp(0.,.04,.5-abs(fract(board)-.5));
          float vein=fbm(vec2(s.x*1.3+9.*k,board*9.));
          vec3 wood=vec3(.3,.145,.07)*(.65+.5*k)*(.55+.9*vein)*(.35+.65*seam);
          vec3 lit=soft(vec2(.5+.12*s.x,.55));
          wood*=(vec3(.5,.42,.36)+lit*1.6)*(.2+1.2*exp(-.35*dot(s-vec2(0.,-.4),s-vec2(0.,-.4))));
          c=wood+c*.16*exp(-down*3.);
          vec2 d=(s-vec2(seat.x+.14*hand,-seat.z))/(seat.z*1.45);
          c*=1.-.8*exp(-1.1*dot(d,d));
        }
        c/=1.+.6*luma(c);
        c*=1.-.16*dot(st*2.-1.,st*2.-1.);
        c+=(hash21(gl_FragCoord.xy)-.5)/200.;
        gl_FragColor=vec4(mix(q<.5?was(st):will(st),c,seat.w),veil>.5?.74:1.);
      }`,
      own,
      { transparent: true },
    );
    const geometry = build(T, solved);
    const put = `attribute vec3 sharp,page;
      attribute vec2 tile;
      attribute float cubie;
      uniform vec4 pose[27];
      uniform mat3 facing;
      uniform float upside;
      varying vec3 at,out_,leaf;
      varying vec2 spot;
      vec3 turned(vec4 r,vec3 v){return v+2.*cross(r.xyz,cross(r.xyz,v)+r.w*v);}
      void main(){
        vec4 r=pose[int(cubie+.5)];
        vec3 p=facing*turned(r,mix(sharp,position,seat.w))*seat.z;
        out_=facing*turned(r,normal);
        p+=vec3(seat.xy,-seat.z);
        if(upside>.5){p.y=2.*ground-p.y;out_.y=-out_.y;}
        at=p;leaf=page;spot=tile;
        float w=eye-p.z;
        gl_Position=vec4(p.xy/aspect*eye,(12.*w-6.)/11.5+upside*w*.05,w);
      }`;
    const body = kit.mesh(
      geometry,
      `${light}${put}`,
      `${light}
      uniform vec4 crop;
      uniform vec2 large;
      uniform float click;
      varying vec3 at,out_,leaf;
      varying vec2 spot;
      vec2 fold(vec2 uv){return 1.-abs(1.-mod(uv,2.));}
      void main(){
        float open=seat.w;
        bool fresh=leaf.z>.5;
        vec2 uv=fold(frame((fresh?crop.zw:crop.xy)+leaf.xy*(fresh?large.y:large.x)));
        vec3 pic=leaf.z>1.5?vec3(.012):fresh?will(uv):was(uv);
        // A sticker with round corners, a little proud of the black body.
        vec2 k=abs(spot)-.8;
        float d=length(max(k,0.))+min(max(k.x,k.y),0.)-.125,e=fwidth(d)+1e-4;
        float on=leaf.z>1.5?0.:1.-ramp(-e,e,d);
        vec3 n=normalize(out_),v=normalize(vec3(0.,0.,eye)-at);
        // Its edge is bevelled. Its slope runs along the face.
        vec3 ax=dFdx(at),ay=dFdy(at);
        vec2 sx=dFdx(spot),sy=dFdy(spot);
        vec3 tu=ax*sy.y-ay*sx.y,tv=ay*sx.x-ax*sy.x;
        float side=sign(sx.x*sy.y-sx.y*sy.x);
        vec2 to=min(k.x,k.y)>0.?normalize(k):vec2(step(k.y,k.x),step(k.x,k.y));
        to*=sign(spot)*side;
        vec3 slope=to.x*tu/max(length(tu),1e-9)+to.y*tv/max(length(tv),1e-9);
        n=normalize(n+slope*.5*exp(-pow((d+.02)*32.,2.))*step(leaf.z,1.5));
        vec3 r=reflect(-v,n),l=normalize(vec3(-.5*hand,.72,.62));
        float day=max(dot(n,l),0.),f=pow(1.-max(dot(n,v),0.),4.);
        float bright=.5+.62*day;
        // A night on a sticker still shows what it is.
        vec3 ink=mix(pic,pow(pic,vec3(.7))*1.04,.7);
        vec3 c=ink*bright;
        vec3 shine=lamps(r)*(.2+.8*f)+soft(.5+.45*r.xy)*(.1+.9*f);
        c+=(1.-min(c,1.))*shine;
        // A cool light from behind draws its edges.
        c+=(1.-min(c,1.))*(soft(vec2(.5+.4*n.x,.7))*1.5+vec3(.05,.06,.08))*pow(1.-max(dot(n,v),0.),2.)*.55;
        vec3 dark=vec3(.012,.012,.015)+soft(.5+.4*r.xy)*(.1+.5*f)+lamps(r)*.22+vec3(.03,.032,.04)*day;
        c=mix(dark,c,on);
        // A turn that snaps home sends a glint along the seams.
        c+=(1.-c)*exp(-abs(d)*22.)*exp(-click*7.)*(.12+.5*pic)*step(leaf.z,1.5);
        c=mix(pic,c,open);
        gl_FragColor=vec4(land(c),1.);
      }`,
      own,
      { depth: true },
    );
    const finish = kit.pass(
      `uniform sampler2D map;
      void main(){
        vec3 c=textureLod(map,st,0.).rgb;
        gl_FragColor=vec4(land(mix(mix(was(st),c,ramp(0.,.16,q)),will(st),ramp(.84,.99,q))),1.);
      }`,
      { map: { value: null } },
    );
    const step = new T.Quaternion(),
      now = new T.Quaternion(),
      rotation = new T.Matrix4(),
      euler = new T.Euler();
    let done, struck, before, clicked, middle;
    return ({ next, pass, target, first }) => {
      const { q, age, duration, calm, sound } = pass;
      const { x: ax, y: ay } = kit.u.aspect.value;
      if (first) {
        done = 0;
        struck = null;
        before = 1;
        clicked = -9;
        middle = [0, 1].flatMap((i) => {
          const [x, y] = pass.heroes?.[i] ?? [0, 0];
          return [clamp(x, 1 - ax, ax - 1), clamp(y, 1 - ay, ay - 1)];
        });
      }
      // A turn starts on a beat, or at the latest when its time has come.
      const pace = duration / cube.seconds,
        due = ((q - begin) / (end - begin)) * turns.length;
      const long = () => (turns[done][2] === 2 ? 0.52 : 0.4) * pace;
      const beat = sound[3] > 0.3 && sound[3] > before + 0.02;
      before = sound[3];
      while (struck !== null && age - struck >= long()) {
        clicked = struck + long();
        done++;
        struck = null;
        if (done < turns.length && due - done > 0.9) struck = clicked;
      }
      if (struck === null && done < turns.length && (due > done + 0.35 || (beat && due > done - 0.45)))
        struck = age;
      let part = struck === null ? 0 : clamp((age - struck) / long());
      // It is thrown, passes its mark a little and snaps back.
      part =
        part * part * (3 - 2 * part) +
        0.09 * Math.sin(Math.PI * part) * Math.sin(Math.PI * part * part * 1.6 - 0.5) * part;
      const base = solved.poses[done];
      if (struck !== null) {
        const [axis, , quarters] = turns[done];
        step.setFromAxisAngle(solved.axes[axis], (part * quarters * Math.PI) / 2);
      }
      pose.forEach((v, c) => {
        now.copy(base[c]);
        if (struck !== null && solved.moved[done][c]) now.premultiply(step);
        v.set(now.x, now.y, now.z, now.w);
      });

      const glide = (a, b) => {
        const t = clamp((q - a) / (b - a));
        return t * t * t * (t * (6 * t - 15) + 10);
      };
      const away = calm ? 1 : glide(0, 0.24),
        home = calm ? 0 : glide(0.76, 0.985);
      const far = away * (1 - home);
      const huge = 1.07 * Math.max(ax, ay),
        small = 0.6;
      const size = Math.exp(mix(Math.log(huge), Math.log(small), far));
      const tilt = calm ? 1 : glide(0.07, 0.28) * (1 - glide(0.77, 0.93));
      const sway = calm ? 0 : Math.sin(age * 0.9 + pass.salt);
      euler.set(tilt * (0.44 + 0.05 * sway), tilt * (-0.86 + 0.42 * glide(0.1, 0.8)), 0);
      own.facing.value.setFromMatrix4(rotation.makeRotationFromEuler(euler));
      own.seat.value.set(0, 0.1 * far, size, smooth(0.008, 0.09, q) * (1 - smooth(0.93, 0.985, q)));
      if (calm) own.seat.value.w = 1;
      own.ground.value = 0.1 * far - size * 1.62;
      // While it is larger than the frame the picture keeps its own scale. Then
      // the side of the cube is cut out of the middle of it, or near its subject.
      const scale = 1 + (huge - 1) * clamp((size - 1.1) / (huge - 1.1)) ** 1.5;
      own.large.value.set(scale, scale);
      const slack = 1 - smooth(1, 1.25, scale);
      const [cx, cy, dx, dy] = middle;
      own.crop.value.set(cx, cy, dx, dy).multiplyScalar(slack);
      own.click.value = age - clicked;

      const solid = deep.open(next);
      air.draw();
      own.veil.value = 0;
      renderer.autoClear = true;
      back(solid);
      renderer.autoClear = false;
      if (far > 0.5) {
        own.upside.value = 1;
        body(solid);
        own.veil.value = 1;
        back(solid);
      }
      own.upside.value = own.veil.value = 0;
      body(solid);
      if (calm) {
        finish.uniforms.map.value = solid.texture;
        finish(target);
      } else deep.show(target);
    };
  },
};
