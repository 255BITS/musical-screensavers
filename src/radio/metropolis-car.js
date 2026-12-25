import * as T from 'three';
import { mix, smooth } from '../random.js';

// A long armored night sedan, drawn as one smooth shell. z runs backwards, from
// the nose to the tail. The fragment shader cuts the glass, the seams, the light
// bars and the wheel arches out of the shell, so that they are sharp at any size.
export const car = { nose: -2.62, tail: 2.62, front: -1.62, rear: 1.6, tire: 0.335, arch: 0.385 };
export const kinds = { shell: 0, nose: 1, tail: 2, dark: 3, wheel: 4 };

// Rows of [z, value]; in between they ease.
const read = (rows, z) => {
  let i = 0;
  while (i < rows.length - 2 && z > rows[i + 1][0]) i++;
  const [a, b] = [rows[i], rows[i + 1]];
  return mix(a[1], b[1], smooth(a[0], b[0], z));
};
const wide = [[-2.62, 0.8], [-2.36, 0.93], [-1.5, 0.99], [1.5, 1.01], [2.3, 0.97], [2.62, 0.9]];
const belt = [[-2.62, 0.52], [-2.1, 0.72], [-1, 0.78], [1.2, 0.82], [2.3, 0.86], [2.62, 0.79]];
const cabin = [[-1.12, 0], [-0.1, 0.36], [0.5, 0.37], [2.05, 0]];
const sill = [[-2.62, 0.27], [-2.1, 0.16], [2, 0.17], [2.62, 0.33]];

// Half a rib, from the middle of the floor to the middle of the roof.
function rib(z) {
  const w = read(wide, z),
    b = read(belt, z),
    s = read(sill, z),
    h = read(cabin, z);
  return [
    [0, s],
    [0.86 * w, s],
    [0.95 * w, s + 0.05],
    [0.975 * w, 0.55 * s + 0.45 * b],
    [w, b - 0.15],
    [0.99 * w, b - 0.06],
    [0.955 * w, b - 0.012],
    [0.88 * w, b + 0.012],
    [mix(0.84, 0.8, h * 2) * w, b + 0.016 + 0.3 * h],
    [mix(0.78, 0.72, h * 2) * w, b + 0.022 + 0.7 * h],
    [mix(0.7, 0.655, h * 2) * w, b + 0.028 + 0.93 * h],
    [mix(0.56, 0.54, h * 2) * w, b + 0.034 + h],
    [0.28 * w, b + 0.045 + h],
    [0, b + 0.048 + h],
  ];
}

export function sedan() {
  const position = [],
    normal = [],
    uv = [],
    kind = [];
  function add(vertices, index, k) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(vertices.flatMap((v) => v.slice(0, 3)), 3));
    g.setIndex(index);
    g.computeVertexNormals();
    const n = g.attributes.normal.array;
    for (const i of index) {
      position.push(...vertices[i].slice(0, 3));
      normal.push(n[3 * i], n[3 * i + 1], n[3 * i + 2]);
      uv.push(vertices[i][3] ?? 0, vertices[i][4] ?? 0);
      kind.push(k);
    }
    g.dispose();
  }
  // The shell. uv: which strip of the rib, and how high the cabin stands here.
  const slices = 34,
    ribs = [];
  for (let i = 0; i <= slices; i++) {
    // Closer together at the ends, where the body turns in.
    const t = (2 * i) / slices - 1,
      z = car.tail * (0.72 * t + 0.28 * Math.sin((t * Math.PI) / 2) ** 3);
    const half = rib(z),
      h = read(cabin, z);
    ribs.push([
      ...half.map(([x, y], j) => [x, y, z, j, h]),
      ...half
        .slice(1, -1)
        .map(([x, y], j) => [-x, y, z, j + 1, h])
        .reverse(),
    ]);
  }
  const round = ribs[0].length,
    faces = [];
  for (let i = 0; i < slices; i++)
    for (let j = 0; j < round; j++) {
      const a = i * round + j,
        b = i * round + ((j + 1) % round),
        c = a + round,
        d = b + round;
      faces.push(a, b, d, a, d, c);
    }
  add(ribs.flat(), faces, kinds.shell);
  for (const [end, k] of [
    [ribs[0], kinds.nose],
    [ribs[slices], kinds.tail],
  ]) {
    const z = end[0][2],
      middle = [0, 0.55, z];
    const fan = [];
    for (let j = 0; j < round; j++) {
      const next = (j + 1) % round;
      fan.push(...(k === kinds.tail ? [round, j, next] : [round, next, j]));
    }
    add([...end.map((v) => v.slice(0, 3)), middle], fan, k);
  }
  // What one sees through the arches.
  const box = new T.BoxGeometry(1.36, 0.36, 4.5).toNonIndexed();
  box.translate(0, 0.325, 0);
  for (const [name, list, size] of [
    ['position', position, 3],
    ['normal', normal, 3],
    ['uv', uv, 2],
  ])
    for (let i = 0; i < 36 * size; i++) list.push(box.attributes[name].array[i]);
  for (let i = 0; i < 36; i++) kind.push(kinds.dark);
  box.dispose();
  // Wheels: tread, and a face that lies a little inside the tire.
  const n = 28,
    r = car.tire;
  for (const s of [-1, 1])
    for (const z of [car.front, car.rear]) {
      const at = (i, radius, x) => {
        const a = (2 * Math.PI * i) / n;
        return [s * x, r + radius * Math.cos(a), z + radius * Math.sin(a)];
      };
      const tread = [],
        side = [[s * 0.93, r, z]],
        a = [],
        b = [];
      for (let i = 0; i < n; i++) {
        tread.push(at(i, r, 0.68), at(i, r, 0.95));
        side.push(at(i, 0.8 * r, 0.94), at(i, r, 0.95));
        const j = (i + 1) % n,
          quad = [2 * i, 2 * j, 2 * j + 1, 2 * i, 2 * j + 1, 2 * i + 1];
        a.push(...quad);
        b.push(0, 2 * i + 1, 2 * j + 1, ...quad.map((v) => v + 1));
      }
      if (s < 0) for (const list of [a, b]) for (let i = 0; i < list.length; i += 3) list.splice(i, 2, list[i + 1], list[i]);
      add(tread, a, kinds.wheel);
      add(side, b, kinds.wheel);
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setAttribute('kind', new T.Float32BufferAttribute(kind, 1));
  return g;
}

// The paint, the glass and the lights of a car on a wet night. `shell` is the
// place on the car, `st` what sedan() keeps in uv, `facing` the normal.
export const carGLSL = /* glsl */ `
  // What the lacquer sees: walls of soft window light, the sky, the wet road.
  vec3 around(vec3 r,float quay){
    float side=quay>.5?r.x/(.35+abs(r.z)):r.z/(.35+abs(r.x));
    float walls=quay>.5?smoothstep(.25,-.35,r.z):1.;
    float glow=noise(vec2(side*5.+.22*(at.x+at.z),2.3))*noise(vec2(side*13.-.31*(at.x+at.z),7.1));
    float band=smoothstep(-.02,.1,r.y)*smoothstep(.62,.12,r.y);
    vec3 c=mix(dye[2],dye[0],sat(.5+.8*side))*2.1*glow*band*walls*(1.-.8*gloom());
    c+=haze(20.)*(.35+.5*smoothstep(.7,.1,r.y))*step(0.,r.y);
    c+=vec3(1.,.5,.2)*.018*smoothstep(0.,-.5,r.y);
    return c;
  }
  vec3 lacquer(vec3 n,vec3 v,vec3 tint){
    float quay=step(30.,at.z);
    // The nearest lamp of the causeway, or of the avenue.
    vec3 lamp=quay>.5?vec3(4.+13.*floor((at.x-4.)/13.+.5),6.8,72.9)
      :vec3(at.x<0.?-4.85:4.85,3.6,-8.-6.1*max(0.,floor((-8.-at.z)/6.1+.5)));
    vec3 way=lamp-at;
    float away=length(way);
    way/=away;
    // Rain on the paint: it breaks up the highlights where one is near enough.
    vec2 skin=vec2(shell.z,shell.y+shell.x)*26.;
    float near=smoothstep(.9,.25,max(fwidth(skin.x),fwidth(skin.y)));
    n=normalize(n+near*.13*(vec3(noise(skin),noise(skin+17.),noise(skin+41.))-.5));
    vec3 r=reflect(-v,n);
    float glance=pow(1.-sat(dot(n,v)),4.),hit=sat(dot(r,way));
    vec3 warm=vec3(1.,.66,.34);
    vec3 c=tint*(.05+.5*sat(dot(n,way))/(1.+.12*away*away)*warm*3.);
    c+=around(r,quay)*(.16+.95*glance);
    return c+warm*(.9*pow(hit,90.)+.09*pow(hit,9.))*(quay>.5?1.:.6);
  }
  vec3 bodywork(vec3 n,vec3 v,vec3 tint,float turned){
    int k=int(kindOf+.5);
    float x=abs(shell.x),y=shell.y,z=shell.z;
    vec3 red=vec3(1.,.028,.012);
    if(k==${kinds.dark})return vec3(.0015);
    if(k==${kinds.wheel}){
      // Black covers, seen only by the light that slides over them.
      vec2 hub=vec2(z-(z<0.?${car.front.toFixed(2)}:${car.rear.toFixed(2)}),y-${car.tire.toFixed(3)});
      float r_=length(hub)/${car.tire.toFixed(3)},a=atan(hub.y,hub.x+.0001);
      float face_=step(.92,x)*smoothstep(.8,.76,r_);
      float vane=.75+.25*smoothstep(-.3,.3,sin(5.*(a-turned)+5.*r_));
      vec3 c=vec3(.004,.004,.006)+vec3(1.,.7,.45)*.006*step(.92,x)*sat(hub.y*3.+.3);
      c+=face_*vane*(.35+.65*r_)*vec3(.007,.0075,.01)*(.4+1.2*sat(.6+hub.y*3.));
      return c+vec3(.022,.02,.02)*bell((r_-.77)*22.)*step(.92,x)*smoothstep(-.1,.3,hub.y);
    }
    if(k==${kinds.shell}){
      vec2 a=vec2(z+${(-car.front).toFixed(2)},y-${car.tire.toFixed(3)}),b=vec2(z-${car.rear.toFixed(2)},a.y);
      float arch=min(length(a),length(b));
      if(arch<${car.arch.toFixed(3)}&&x>.7&&st.x<5.2)discard;
      if(dot(n,v)<-.25)return vec3(.001);
      if(dot(n,v)<0.)n=-n;
      float j=st.x,h=st.y,soft=.7*fwidth(j)+.02,fine=fwidth(z)+.004;
      // The glass: one dark band round the cabin, with a thin roof on top.
      float sides=smoothstep(7.25-soft,7.25+soft,j)*smoothstep(10.15+soft,10.15-soft,j)*smoothstep(.09,.13,h);
      sides*=1.-smoothstep(.03+fine,.03,abs(z-.42));
      float screens=smoothstep(10.6-soft,10.6+soft,j)*(smoothstep(-.2,-.24,z)+smoothstep(.8,.84,z))*smoothstep(.05,.09,h);
      float glass=max(sides,screens);
      vec3 c=lacquer(n,v,tint);
      if(glass>0.){
        vec3 r=reflect(-v,n);
        vec3 pane=vec3(.002,.003,.005)+around(r,step(30.,at.z))*(.14+.9*pow(1.-sat(dot(n,v)),3.));
        // Somebody drives, by the light of the instruments.
        pane+=red*.02*bell((z+.55)*3.)*smoothstep(9.,7.6,j);
        c=mix(c,pane,glass);
      }
      // Wet shoulders and the edge of the roof hold a thread of light, so that the
      // whole length of the car can be read between two lamps.
      float shoulder=bell((j-5.)*1.9)+.75*bell((j-10.4)*1.5)*smoothstep(.02,.12,h);
      float run=.55+.75*noise(vec2(z*1.7+at.x*.21+at.z*.13,j));
      vec3 town_=mix(dye[0],vec3(1.,.8,.62),.45+.3*sin(at.x*.17+at.z*.11))*(1.-.45*gloom());
      c+=town_*shoulder*run*(.034+.05*pow(1.-abs(dot(n,v)),2.));
      // The flank gives back the road, a broad dull sheen below the crease.
      c+=mix(haze(4.),vec3(1.,.6,.32)*.05,.25)*(.1+.25*run)*smoothstep(1.7,3.2,j)*smoothstep(5.,3.6,j)*step(j,5.);
      float open=step(1.5,j)*step(j,6.5);
      float seam=(bell((z+.72)*70.)+bell((z-.5)*70.)+bell((z-1.12)*70.)*step(3.5,j))*open*smoothstep(.03,.008,fine);
      seam+=bell((j-6.5)*9.)*.5*step(h,.02)*step(1.7,abs(z));
      c*=1.-.75*sat(seam);
      c*=1.-.8*smoothstep(${(car.arch + 0.07).toFixed(3)},${car.arch.toFixed(3)},arch)*step(.6,x);
      // Low down everything is road dirt and shadow.
      c*=.25+.75*smoothstep(.2,.52,y);
      // One line of light runs round the ends into the sides.
      float bar=smoothstep(.016,.008,abs(y-.7))*step(2.28,z)*step(.7,x);
      c+=red*(2.6*bar+.05*smoothstep(1.75,2.6,z)*smoothstep(.95,.4,abs(y-.7)*3.)*(.3+sat(n.y)));
      bar=smoothstep(.014,.007,abs(y-.485))*step(z,-2.4)*step(.55,x);
      return c+vec3(.9,.95,1.)*1.6*bar;
    }
    if(dot(n,v)<0.)n=-n;
    if(k==${kinds.tail}){
      vec3 c=lacquer(n,v,tint*.5)*(.3+.7*smoothstep(.45,.7,y));
      c*=1.-.85*smoothstep(.5,.47,y)*step(x,.7);
      float line=abs(y-.7);
      float cut=.7+.3*smoothstep(.08,.16,abs(fract(x*7.)-.5));
      c+=red*(smoothstep(.028,.016,line)*(2.6+1.1*punch.x)*cut+.16*exp(-14.*line));
      c+=red*.9*smoothstep(.014,.007,abs(y-.4))*step(.5,x)*step(x,.74);
      // A plate nobody can read.
      vec2 q=abs(vec2(x,y-.55));
      return c+vec3(.05,.045,.035)*step(q.x,.19)*step(q.y,.04)*(.5+.5*step(.4,fract(x*31.)));
    }
    // The nose: no face, a slit across it and two hard lamps low down.
    vec3 c=lacquer(n,v,tint*.5)*.6;
    c*=1.-.8*step(x,.6)*step(y,.44);
    c+=vec3(.85,.93,1.)*(smoothstep(.013,.006,abs(y-.485))*1.5+.1*exp(-20.*abs(y-.485)));
    return c+vec3(1.,.95,.86)*4.*smoothstep(.17,.14,abs(x-.55))*smoothstep(.035,.02,abs(y-.4));
  }
`;
