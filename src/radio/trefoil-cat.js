import * as T from 'three';
import { sheet } from './stage.js';
import { uniform } from '../world.js';
import { mix, smooth } from '../random.js';
import { trace } from './knot.js';

// The great cat: the band is bent to its outline, and the outline is filled
// with enamel on glass. It sits before the evening sun and plays with it.
const outline = [
  [-0.4, -0.97],
  [-0.72, -0.99],
  [-1.02, -0.84],
  [-1.14, -0.54],
  [-1.04, -0.24],
  [-0.84, -0.16],
  [-0.76, -0.3],
  [-0.88, -0.44],
  [-0.93, -0.6],
  [-0.82, -0.74],
  [-0.64, -0.72],
  [-0.58, -0.45],
  [-0.46, -0.1],
  [-0.32, 0.13],
  [-0.27, 0.3],
  [-0.36, 0.46],
  [-0.37, 0.66],
  [-0.38, 1.02],
  [-0.14, 0.86],
  [0.1, 0.87],
  [0.34, 1.04],
  [0.36, 0.7],
  [0.37, 0.5],
  [0.27, 0.32],
  [0.18, 0.24],
  [0.24, 0.13],
  [0.34, 0.06],
  [0.47, 0.02],
  [0.6, 0.13],
  [0.68, 0.34],
  [0.83, 0.43],
  [0.93, 0.3],
  [0.85, 0.08],
  [0.68, -0.16],
  [0.5, -0.27],
  [0.4, -0.48],
  [0.39, -0.74],
  [0.52, -0.87],
  [0.47, -0.98],
  [0.22, -0.98],
  [0.17, -0.74],
  [0.1, -0.52],
  [-0.03, -0.6],
  [-0.08, -0.76],
  [0.04, -0.85],
  [0.0, -0.97],
  [-0.2, -0.97],
];
const scale = 2.45,
  lift = -1.1;
// The picture shows this part of the plane.
const box = [-1.42, -1.12, 2.6, 2.3];

const turnBy = (p, cx, cy, a) => {
  const c = Math.cos(a),
    s = Math.sin(a),
    x = p[0] - cx,
    y = p[1] - cy;
  p[0] = cx + c * x - s * y;
  p[1] = cy + s * x + c * y;
};
// Head, paw and tail move; the shader does the same with the enamel.
const bend = (x, y, [head, paw, tail]) => {
  const p = [x, y];
  turnBy(p, 0, 0.24, head * smooth(0.14, 0.4, y) * smooth(0.52, 0.4, x));
  turnBy(p, 0.42, -0.14, paw * smooth(0.36, 0.62, x) * smooth(-0.4, 0, y));
  turnBy(p, -0.52, -0.86, tail * smooth(-0.6, -0.95, x) * smooth(0.1, -0.1, y));
  return p;
};
const place = ([x, y]) => [scale * x, scale * y + lift, 0.3 * Math.sin(1.3 * x + 0.4) - 0.3 * y];
export const bendGLSL = /* glsl */ `
  uniform vec4 limbs;
  void turnBy(inout vec2 p,vec2 c,float a){p-=c;p=c+vec2(cos(a)*p.x-sin(a)*p.y,sin(a)*p.x+cos(a)*p.y);}
  vec3 figure(vec2 r){
    vec2 p=r;
    turnBy(p,vec2(0.,.24),limbs.x*smoothstep(.14,.4,r.y)*smoothstep(.52,.4,r.x));
    turnBy(p,vec2(.42,-.14),limbs.y*smoothstep(.36,.62,r.x)*smoothstep(-.4,0.,r.y));
    turnBy(p,vec2(-.52,-.86),limbs.z*smoothstep(-.6,-.95,r.x)*smoothstep(.1,-.1,r.y));
    return vec3(${scale}*p.x,${scale}*p.y+(${lift}),.3*sin(1.3*p.x+.4)-.3*p.y);
  }
`;

const beat = 2.7;
export class GreatCat {
  constructor(samples) {
    this.rest = trace(outline, new Float32Array(samples * 3), (x, y) => [x, y, 0]);
    this.line = new Float32Array(samples * 3);
    // The strip stands on edge, seen a little from the side.
    this.line.across = () => [0.3, 0.2, 0.93];
    this.ball = [0, 0, 0];
    this.gaze = [0, 0];
  }
  spot(x, y, limbs) {
    return place(bend(x, y, limbs));
  }
  // It strikes the sun, which flies up and comes down again. How far head, paw
  // and tail are turned, and how hard it strikes.
  step(t, punch) {
    const s = (t / beat + 0.35) % 1,
      strike = Math.exp(-(((s < 0.5 ? s : s - 1) / 0.085) ** 2));
    const ready = smooth(0.62, 0.92, s) * (1 - strike);
    const limbs = [
      -0.1 + 0.09 * Math.sin(Math.PI * s) + 0.03 * Math.sin(1.1 * t),
      -0.32 + 0.62 * strike - 0.22 * ready + 0.05 * punch,
      0.2 * Math.sin(1.7 * t),
      strike,
    ];
    const { rest, line } = this;
    for (let i = 0; i < rest.length; i += 3) line.set(this.spot(rest[i], rest[i + 1], limbs), i);
    const [x, y, z] = this.spot(0.86, 0.46, [0, 0.1, 0]);
    const up = 4 * s * (1 - s);
    this.ball = [x + 0.4 + 0.45 * Math.sin(Math.PI * s), y + 0.24 + 1.2 * up, z];
    this.gaze = [0.75 + 0.1 * Math.sin(Math.PI * s), mix(-0.15, 0.65, up)];
    return limbs;
  }
}

// Red: which of two enamels. Green: gold wire. Blue: how white. The right half
// has the shape of the cat, and how far inside it one is.
function painted(rest, samples) {
  const h = 768,
    w = Math.round((h * box[2]) / box[3]);
  const canvas = document.createElement('canvas');
  canvas.width = 2 * w;
  canvas.height = h;
  const c = canvas.getContext('2d');
  const px = h / box[3];
  const X = (x) => (x - box[0]) * px,
    Y = (y) => h - (y - box[1]) * px;
  const body = new Path2D();
  for (let i = 0; i < samples; i++) body.lineTo(X(rest[3 * i]), Y(rest[3 * i + 1]));
  body.closePath();
  const curve = (points, closed) => {
    const p = new Path2D(),
      n = points.length;
    const at = (i) => [X(points[(i + n) % n][0]), Y(points[(i + n) % n][1])];
    if (closed) {
      const [a, b] = [at(-1), at(0)];
      p.moveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      for (let i = 0; i < n; i++) {
        const q = at(i),
          r = at(i + 1);
        p.quadraticCurveTo(...q, (q[0] + r[0]) / 2, (q[1] + r[1]) / 2);
      }
      p.closePath();
    } else {
      p.moveTo(...at(0));
      for (let i = 1; i < n - 1; i++) {
        const q = at(i),
          r = at(i + 1),
          last = i === n - 2;
        p.quadraticCurveTo(...q, last ? r[0] : (q[0] + r[0]) / 2, last ? r[1] : (q[1] + r[1]) / 2);
      }
    }
    return p;
  };
  const whiskers = [-1, 1].flatMap((s) =>
    [0.09, 0.0, -0.08].map((k) => [
      [0.0 + s * 0.12, 0.42 + 0.3 * k],
      [0.0 + s * 0.32, 0.44 + 0.9 * k],
      [0.0 + s * 0.56, 0.4 + 1.8 * k],
    ]),
  );
  const line = (points, width = 0.016, closed = false) => {
    c.lineWidth = width * px;
    c.stroke(curve(points, closed));
  };
  c.lineCap = c.lineJoin = 'round';
  c.fillStyle = '#000';
  c.fillRect(0, 0, 2 * w, h);
  c.save();
  c.clip(body);
  const cell = (points, fill) => {
    c.fillStyle = fill;
    c.fill(curve(points, true));
    c.strokeStyle = '#00ff00';
    line(points, 0.017, true);
  };
  const dark = '#c80000',
    white = '#0000ff',
    pink = '#ff00a0';
  // Stripes on the back, the haunch and the tail.
  for (let i = 0; i < 6; i++) {
    const y = 0.1 - 0.13 * i,
      x = -0.36 - 0.045 * i;
    cell(
      [
        [x - 0.16, y + 0.05],
        [x + 0.06, y + 0.035],
        [x + 0.25 - 0.012 * i, y - 0.05],
        [x + 0.04, y - 0.035],
        [x - 0.18, y - 0.03],
      ],
      dark,
    );
  }
  for (let i = 0; i < 7; i++) {
    const a = -1.35 - 0.62 * i,
      x = -0.72 + 0.36 * Math.cos(a) - 0.02 * i,
      y = -0.58 + 0.34 * Math.sin(a) + 0.01 * i;
    const [u, v] = [Math.cos(a), Math.sin(a)];
    cell(
      [
        [x + 0.14 * u - 0.05 * v, y + 0.14 * v + 0.05 * u],
        [x + 0.14 * u + 0.05 * v, y + 0.14 * v - 0.05 * u],
        [x - 0.16 * u + 0.035 * v, y - 0.16 * v - 0.035 * u],
        [x - 0.16 * u - 0.035 * v, y - 0.16 * v + 0.035 * u],
      ],
      dark,
    );
  }
  // Bib and belly.
  cell(
    [
      [-0.12, 0.26],
      [0.14, 0.26],
      [0.24, 0.08],
      [0.27, -0.12],
      [0.2, -0.36],
      [0.08, -0.47],
      [-0.06, -0.38],
      [-0.12, -0.12],
      [-0.17, 0.08],
    ],
    white,
  );
  c.strokeStyle = '#00ff00';
  for (let i = 0; i < 3; i++)
    line([
      [-0.07 + 0.02 * i, 0.12 - 0.14 * i],
      [0.06, 0.06 - 0.14 * i],
      [0.19, 0.12 - 0.14 * i],
    ]);
  // The haunch, and socks.
  line(
    [
      [-0.53, -0.74],
      [-0.5, -0.46],
      [-0.28, -0.34],
      [-0.1, -0.46],
      [-0.06, -0.66],
    ],
    0.022,
  );
  for (const sock of [
    [
      [-0.3, -0.84],
      [-0.1, -0.86],
      [0.1, -0.82],
      [0.1, -1.05],
      [-0.4, -1.05],
    ],
    [
      [0.1, -0.8],
      [0.35, -0.77],
      [0.6, -0.78],
      [0.6, -1.05],
      [0.1, -1.05],
    ],
    [
      [0.6, 0.27],
      [0.72, 0.2],
      [0.88, 0.17],
      [1.05, 0.2],
      [1.0, 0.55],
      [0.7, 0.5],
    ],
  ])
    cell(sock, white);
  c.strokeStyle = '#00ff00';
  for (const [x, y, u, v] of [
    [-0.1, -0.92, 0, -0.08],
    [-0.19, -0.92, 0, -0.08],
    [0.36, -0.91, 0, -0.08],
    [0.44, -0.91, 0, -0.08],
    [0.79, 0.35, -0.02, 0.09],
    [0.86, 0.33, 0.03, 0.08],
  ])
    line([
      [x, y],
      [x + u / 2, y + v / 2],
      [x + u, y + v],
    ]);
  // Ears, forehead, cheeks and muzzle.
  for (const s of [-1, 1]) {
    cell(
      [
        [-0.01 + 0.31 * s, 0.93],
        [-0.01 + 0.16 * s, 0.84],
        [-0.01 + 0.22 * s, 0.76],
        [-0.01 + 0.31 * s, 0.74],
      ],
      pink,
    );
    for (let i = 0; i < 2; i++)
      cell(
        [
          [0.0 + 0.42 * s, 0.56 - 0.1 * i],
          [0.0 + 0.27 * s, 0.525 - 0.085 * i],
          [0.0 + 0.4 * s, 0.505 - 0.1 * i],
        ],
        dark,
      );
  }
  for (const x of [-0.09, 0, 0.09])
    cell(
      [
        [x - 0.026, 0.95],
        [x + 0.026, 0.95],
        [x * 0.75 + 0.01, 0.7],
        [x * 0.75 - 0.01, 0.7],
      ],
      dark,
    );
  cell(
    [
      [0, 0.5],
      [0.1, 0.47],
      [0.17, 0.39],
      [0.1, 0.31],
      [0, 0.33],
      [-0.1, 0.31],
      [-0.17, 0.39],
      [-0.1, 0.47],
    ],
    white,
  );
  cell(
    [
      [-0.055, 0.478],
      [0.055, 0.478],
      [0, 0.415],
    ],
    pink,
  );
  for (const s of [-1, 1])
    line([
      [0, 0.43],
      [0.01 * s, 0.375],
      [0.05 * s, 0.355],
      [0.09 * s, 0.38],
    ]);
  c.restore();
  c.strokeStyle = '#00ff00';
  for (const points of whiskers) line(points, 0.013);
  // The shape.
  c.translate(w, 0);
  c.beginPath();
  c.rect(0, 0, w, h);
  c.clip();
  c.fillStyle = '#ffff00';
  c.fill(body);
  for (let i = 0; i <= 14; i++) {
    c.strokeStyle = `rgb(255 ${Math.round(255 * Math.sin((1 - i / 14) * 1.57))} 0)`;
    c.lineWidth = px * 0.24 * (1 - i / 14) + 3;
    c.save();
    c.clip(body);
    c.stroke(body);
    c.restore();
  }
  c.strokeStyle = '#ff8000';
  for (const points of whiskers) line(points, 0.013);
  const texture = new T.CanvasTexture(canvas);
  texture.anisotropy = 8;
  return texture;
}

export const enamelGLSL = /* glsl */ `
  uniform sampler2D enamel;
  vec2 onPage(vec2 r){return clamp((r-vec2(${box[0]},${box[1]}))/vec2(${box[2]},${box[3]}),.002,.998);}
  vec3 cellAt(vec2 r){return texture2D(enamel,onPage(r)*vec2(.5,1.)).rgb;}
  vec2 shapeAt(vec2 r){return texture2D(enamel,onPage(r)*vec2(.5,1.)+vec2(.5,0.)).rg;}
  // The color of the glass.
  vec3 glaze(vec3 cell,vec2 r){
    vec3 body=dye[0]*1.15+.03;
    vec3 c=mix(body,dye[1]*1.1+.01,smoothstep(.3,.6,cell.r));
    c=mix(c,vec3(.97,.90,.78),smoothstep(.35,.65,cell.b)*(1.-smoothstep(.3,.7,cell.r)));
    return mix(c,vec3(.95,.38,.42),smoothstep(.3,.7,cell.r)*smoothstep(.35,.6,cell.b));
  }
`;

export function greatCat(w, great, samples, hall, vary, twice) {
  const u = w.uniforms;
  u.limbs = uniform(new T.Vector4());
  u.gaze = uniform(new T.Vector2());
  u.enamel = uniform(painted(great.rest, samples));
  twice(
    sheet(
      w,
      1,
      64,
      56,
      /* glsl */ `
      vec2 r=vec2(${box[0]},${box[1]})+st*vec2(${box[2]},${box[3]});
      p=figure(r);
      vec3 a=figure(r+vec2(.01,0.))-p,b=figure(r+vec2(0.,.01))-p;
      face=normalize(cross(a,b));
      lie=vec4(r,0.,0.);
      open=vec2(1.);
      if(glass>.5)p.y=2.*GROUND-p.y;
      if(omen.x<=.5)p=vec3(0.,-99.,0.);
    `,
      {
        order: 6,
        code: hall + vary + bendGLSL,
        fragmentCode: hall + vary + enamelGLSL + 'uniform vec2 gaze;',
        fragment: /* glsl */ `
      vec2 r=lie.xy;
      vec2 shape=shapeAt(r);
      // It is poured in from below while the band comes to rest.
      float level=mix(-1.3,1.4,smoothstep(.62,.97,omen.x)),wave=.03*sin(9.*r.x+3.*clock)+.02*sin(17.*r.x-2.*clock);
      if(shape.x<.5||r.y+wave>level)discard;
      vec3 pos=at,v=eyeFor(pos);
      vec3 cell=cellAt(r);
      vec2 e=vec2(.012,0.);
      vec2 dome=vec2(shapeAt(r+e.xy).y-shapeAt(r-e.xy).y,shapeAt(r+e.yx).y-shapeAt(r-e.yx).y);
      vec2 wires=vec2(cellAt(r+e.xy*.5).g-cellAt(r-e.xy*.5).g,cellAt(r+e.yx*.5).g-cellAt(r-e.yx*.5).g);
      vec4 pour=fieldAt(neuralA,field3,8,r*2.4+salt);
      vec3 flat_=normalize(face);if(dot(flat_,v)<0.)flat_=-flat_;
      vec3 n=normalize(flat_-vec3(dome*1.1+wires*.35-.05*pour.xy,0.));
      float nv=sat(dot(n,v));
      vec3 tint=glaze(cell,r)*(1.+.05*pour.z+.16*(fbm(r*9.)-.5));
      // The sun shines through it, most where it stands behind.
      float thick=.45+.55*shape.y;
      vec3 through=pow(max(tint,.01),vec3(.65+.5*thick));
      vec3 toSun=normalize(pos-cameraPosition);
      if(glass>.5)toSun=-v;
      float halo=.42+.9*exp(-5.*(1.-sat(dot(toSun,sun.xyz))));
      vec3 c=through*(sunHue*halo*1.15+fill(vec3(0.,.3,1.))*.35);
      c+=tint*fill(n)*.45;
      c+=air(reflect(-v,n),.1)*(.05+.6*pow(1.-nv,4.));
      c+=vec3(1.,.96,.88)*pow(sat(dot(n,normalize(v+keyWay))),60.)*.5;
      // The eyes follow the sun and shut now and then.
      vec2 q=vec2(abs(r.x)-.165,r.y-.575);
      float blink=smoothstep(.0,.03,abs(fract(.19*clock)-.5));
      float lid=mix(.1,1.,blink);
      float slant=q.y-.25*q.x;
      float eye=length(vec2(q.x,slant/lid)*vec2(1.,1.25))-.098;
      float px=fwidth(r.x)*1.2;
      vec2 look=vec2(q.x*(r.x<0.?-1.:1.),slant)-vec2(.032,.03)*gaze;
      vec3 iris=mix(vec3(1.,.74,.1),vec3(.45,.8,.25),smoothstep(.02,.09,length(look)))*(.75+.35*halo);
      iris=mix(iris,vec3(.015,.01,.02),smoothstep(px,-px,length(look*vec2(1.7,.95))-.05));
      iris+=smoothstep(px,-px,length(look-vec2(-.03,.035))-.014)*vec3(1.2);
      c=mix(c,iris,smoothstep(px,-px,eye));
      float wire=max(smoothstep(.35,.6,cell.g),smoothstep(.013+px,.013,abs(eye)));
      wire=max(wire,step(shape.y,.6)*step(.4,shape.y)*step(.35,cell.g));
      c=mix(c,gold(n,v,vec2(1.),.08)*1.1+vec3(.12,.07,.02),wire);
      gl_FragColor=vec4(c,1.);
    `,
      },
    ),
  );
}
