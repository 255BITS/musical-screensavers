// Paint that is thrown. Where an animal dives in, the ink stands up in a crown: a
// thin wall of it that the water throws out for a moment, every part of it in free
// flight from then on, higher in some fingers than between them. It is drawn out
// until it tears, and falls back. The drops leave the tips of the same fingers.
import * as T from 'three';
import { TAU } from '../random.js';
import { noCull, shader, uniform } from '../world.js';
import { stageGLSL } from './stage.js';
import { roomGLSL } from './ebru-room.js';

const fall = 5.2,
  lasts = 1;
const f = (x) => x.toFixed(4);

// What light does on wet paint in this room.
const wetGLSL = /* glsl */ `
vec3 wet(vec3 ink,vec3 n,vec3 at){
  vec3 v=normalize(cameraPosition-at);
  if(dot(n,v)<0.)n=-n;
  vec3 a=vec3(-2.6,1.3,.7)-at,b=vec3(2.7,1.3,.7)-at,moon=normalize(vec3(-.35,-.45,.85));
  float la=1./(1.+.16*dot(a,a)),lb=1./(1.+.16*dot(b,b)),edge=pow(1.-sat(dot(n,v)),3.);
  a=normalize(a);b=normalize(b);
  // Some light comes through a thin film from behind.
  vec3 c=ink*(vec3(.24,.26,.34)+vec3(.45,.56,.8)*max(0.,dot(n,moon))
    +vec3(1.5,.92,.56)*(la*(.3+.7*abs(dot(n,a)))+lb*(.3+.7*abs(dot(n,b)))));
  c+=vec3(.55,.7,1.)*.55*pow(max(0.,dot(n,normalize(moon+v))),60.);
  c+=vec3(1.,.6,.28)*.8*(la*pow(max(0.,dot(n,normalize(a+v))),50.)+lb*pow(max(0.,dot(n,normalize(b+v))),50.));
  return c+room(reflect(-v,n).xyz*vec3(1.,1.,1.))*(.03+.4*edge);
}
`;

// The fingers of a crown: how high they stand round the ring, 0 to 1.
const many = 13;
export const finger = (a, seed) => {
  const q = Math.cos(0.5 * (many * a + seed + 0.8 * Math.sin(2 * a + seed) + 0.6 * Math.sin(3 * a + 2.1 * seed)));
  return Math.abs(q) ** 2.6 * (0.55 + 0.45 * Math.sin(5 * a + 3 * seed));
};
// Where they stand: the paint gathers into a bead at the end of each.
export function tips(seed) {
  const all = [];
  for (let i = 0; i < 360; i++) {
    const [a, b, c] = [-1, 0, 1].map((k) => finger(((i + k) * TAU) / 360, seed));
    if (b > a && b >= c && b > 0.15) all.push([(i * TAU) / 360, b]);
  }
  return all;
}
export const throws = (k) => ({ out: 0.42 + 0.34 * k, up: 1.35 + 0.72 * k });

export function crowns(w) {
  const at = uniform(new T.Vector4(0, 0, 0, 9)),
    own = uniform(new T.Vector2());
  const mesh = noCull(
    new T.PlaneGeometry(1, 1, 260, 18).translate(0.5, 0.5, 0),
    shader(
      { ...w.uniforms, crown: at, own },
      /* glsl */ `
      ${stageGLSL}
      uniform vec4 crown; // where, how big, how long ago
      uniform vec2 own;   // seed, inks
      varying vec3 at;
      varying vec3 film;
      varying float born;
      void main(){
        float a=${f(TAU)}*position.x,v=position.y,s=own.x;
        float q=cos(.5*(${f(many)}*a+s+.8*sin(2.*a+s)+.6*sin(3.*a+2.1*s)));
        float k=pow(abs(q),2.6)*(.55+.45*sin(5.*a+3.*s));
        // The foot of the wall is thrown last, and least.
        float late=.24*(1.-v),age=crown.w-late,go=mix(.42,1.,pow(v,.7));
        k*=v*v*v;
        float r=.1+.75*late,out_=(.42+.34*k)*go,up=(1.35+.72*k)*go,t=max(0.,age);
        r+=out_*t;
        r*=1.+.04*sin(7.*a+4.*s)*v;
        float z=up*t-${f(fall / 2)}*t*t;
        born=min(z,age);
        film=vec3(a,v,k);
        at=vec3(crown.xy+crown.z*r*vec2(cos(a),sin(a)),.012+crown.z*max(z,-.02));
        gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
      }
    `,
      /* glsl */ `
      ${stageGLSL}
      ${roomGLSL}
      ${wetGLSL}
      uniform vec3 pigments[30];
      uniform vec4 crown;
      uniform vec2 own;
      varying vec3 at;
      varying vec3 film;
      varying float born;
      void main(){
        // Rings of the animal's ink, wound round the wall and drawn up into the fingers.
        float a=film.x,v=film.y;
        vec2 round_=vec2(cos(a),sin(a));
        float n=noise(round_*3.+own.x)+.5*noise(round_*7.+vec2(3.*v,own.x));
        float band=4.6*(v*(1.-.35*film.z)+.5*n)+.5*own.x,e=fract(band),w_=fwidth(band)+.02;
        int o=5+5*int(own.y+.5),i=int(floor(band))&3;
        vec3 c=pigments[o+1+i],d=pigments[o+1+((i+1)&3)];
        c=mix(c,d,smoothstep(1.-w_,1.,e));
        // It grows thin, and opens in holes that run together.
        float thin=.62*noise(vec2(9.*n+11.*round_.x,11.*round_.y+5.*v))+.38*noise(round_*23.+9.*v);
        float hold=thin+.55*film.z+.35*v*v-1.45*smoothstep(.22,.8,crown.w),h=fwidth(hold)+.02;
        float rim=smoothstep(1.,1.-1.5*fwidth(v)-.02,v);
        float shown=smoothstep(-h,h,hold)*smoothstep(-.004,.012,born)*rim*smoothstep(${f(lasts)},.7,crown.w);
        if(shown<.02)discard;
        vec3 nor=normalize(cross(dFdx(at),dFdy(at)));
        // Along a hole the film has a round lip.
        nor=normalize(nor+.5*(noise(round_*17.+6.*v)-.5));
        gl_FragColor=vec4(wet(c*(1.-.35*smoothstep(4.*h,0.,hold)),nor,at),shown);
      }
    `,
      { side: T.DoubleSide, forceSinglePass: true, transparent: true },
    ),
    7,
  );
  mesh.visible = false;
  w.scene.add(mesh);
  return (last, now) => {
    const age = last ? now - last.at : 9;
    mesh.visible = age >= 0 && age < lasts;
    if (!mesh.visible) return;
    at.value.set(last.x, last.y, last.big, age);
    own.value.set(last.seed, last.set);
  };
}

// Drops that fly: round in front, drawn out behind. Set matrix (y the way it
// goes) and colour of each.
export function beads(w, count) {
  const g = new T.SphereGeometry(1, 14, 12),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i),
      k = y < 0.2 ? ((1 + y) / 1.2) ** 0.75 : 1;
    p.setX(i, p.getX(i) * k);
    p.setZ(i, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  const mesh = new T.InstancedMesh(
    g,
    shader(
      w.uniforms,
      /* glsl */ `
      varying vec3 at,nor,ink;
      void main(){
        mat4 m=modelMatrix*instanceMatrix;
        vec4 v=m*vec4(position,1.);
        at=v.xyz;ink=instanceColor;
        nor=normalize(mat3(m)*(normal/vec3(dot(m[0].xyz,m[0].xyz),dot(m[1].xyz,m[1].xyz),dot(m[2].xyz,m[2].xyz))));
        gl_Position=projectionMatrix*viewMatrix*v;
      }
    `,
      /* glsl */ `
      ${stageGLSL}
      ${roomGLSL}
      ${wetGLSL}
      varying vec3 at,nor,ink;
      void main(){gl_FragColor=vec4(wet(ink,normalize(nor),at),1.);}
    `,
    ),
    count,
  );
  mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(3 * count).fill(0.8), 3);
  mesh.frustumCulled = false;
  mesh.count = 0;
  w.scene.add(mesh);
  return mesh;
}
