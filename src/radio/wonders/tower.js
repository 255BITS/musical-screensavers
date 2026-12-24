import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { stageGLSL } from '../stage.js';
import { noCull, shader, uniform } from '../../world.js';
import { horses, places } from './carving.js';
import { lanternGLSL } from './lantern.js';

// The lamp of the zoetrope is a small tower. Its brass wall has thirteen tall
// slits, as the drum of a real one has, with a flame behind them; over them is
// a gallery that carries the birds, then a lesser lantern and a striped dome.
const brass = 0,
  cage = 1,
  stars = 2,
  dome = 3,
  crest = 4;

export function tower(w) {
  const floor = horses.floor;
  const turn = (line, n = 78) =>
    new T.LatheGeometry(
      line.map(([r, y]) => new T.Vector2(r, y)),
      n,
    );
  const columns = [];
  for (let i = 0; i < places; i++) {
    const a = (Math.PI * 2 * i) / places;
    const post = (r, h, y) => {
      const g = new T.CylinderGeometry(r, r, h, 10, 1);
      g.translate(0.435 * Math.cos(a), y, 0.435 * Math.sin(a));
      return g;
    };
    const bead = new T.SphereGeometry(0.03, 12, 8);
    bead.translate(0.5 * Math.cos(a), 1.665, 0.5 * Math.sin(a));
    columns.push(post(0.017, 0.8, 1.04), post(0.03, 0.05, 0.64), post(0.03, 0.05, 1.42), bead);
  }
  const lathed = (...lines) => lines.map((line) => turn(line));
  const parts = [
    [
      brass,
      mergeGeometries([
        ...lathed(
          [
            [0.68, floor],
            [0.68, 0.46],
            [0.63, 0.49],
            [0.6, 0.5],
            [0.55, 0.55],
            [0.5, 0.57],
            [0.5, 0.61],
            [0.4, 0.62],
          ],
          [
            [0.4, 1.44],
            [0.47, 1.46],
            [0.5, 1.5],
            [0.47, 1.54],
            [0.53, 1.57],
            [0.55, 1.61],
            [0.52, 1.64],
            [0.3, 1.66],
          ],
          [
            [0.26, 1.98],
            [0.33, 2.0],
            [0.35, 2.03],
            [0.31, 2.06],
          ],
          [
            [0.032, 2.68],
            [0.06, 2.71],
            [0.06, 2.75],
            [0.026, 2.78],
            [0.016, 2.88],
          ],
        ),
        ...columns,
      ]),
    ],
    [
      cage,
      turn([
        [0.4, 0.61],
        [0.4, 1.45],
      ]),
    ],
    [
      stars,
      turn([
        [0.27, 1.65],
        [0.27, 1.99],
      ]),
    ],
    [
      dome,
      turn([
        [0.3, 2.05],
        [0.345, 2.12],
        [0.35, 2.19],
        [0.32, 2.28],
        [0.25, 2.38],
        [0.16, 2.48],
        [0.09, 2.57],
        [0.05, 2.65],
        [0.03, 2.7],
      ]),
    ],
    [crest, star()],
  ];
  for (const [kind, geometry] of parts) {
    const mesh = noCull(
      geometry,
      shader(
        { ...w.uniforms, kind: uniform(kind) },
        /* glsl */ `
        ${stageGLSL}
        uniform float kind;
        varying vec3 at,norm,own;
        void main(){
          own=position;at=position;norm=normal;
          if(kind==${crest}.){
            // The star on top turns slowly.
            mat2 m=turn(.5*swift);
            at.xz=m*at.xz;norm.xz=m*norm.xz;at.y+=2.98;
          }
          gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
        }`,
        fragment,
        { side: T.DoubleSide, forceSinglePass: true },
      ),
      -31,
    );
    w.scene.add(mesh);
  }
}

function star() {
  const shape = new T.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (Math.PI * i) / 5 + Math.PI / 2,
      r = i % 2 ? 0.052 : 0.125;
    shape[i ? 'lineTo' : 'moveTo'](r * Math.cos(a), r * Math.sin(a));
  }
  const g = new T.ExtrudeGeometry(shape, {
    depth: 0.014,
    bevelSize: 0.012,
    bevelThickness: 0.018,
    bevelSegments: 1,
  });
  g.translate(0, 0, -0.007);
  return g;
}

const fragment = /* glsl */ `
  ${stageGLSL}
  ${lanternGLSL}
  uniform float kind;
  varying vec3 at,norm,own;
  void main(){
    vec3 v=normalize(cameraPosition-at),n=normalize(norm);
    if(dot(n,v)<0.)n=-n;
    vec3 lamp=lampTint(),gold=vec3(1.,.56,.17),key=normalize(vec3(-.45,.72,.6));
    float a=atan(at.z,at.x),open=0.,rim=0.,leaf=0.,u=0.,h=0.;
    vec3 tint=gold;
    if(kind==${cage}.){
      // Tall slits with a round head, and a small one like an eye above each pillar.
      u=(fract(a/tau*${places}.)-.5)*tau/${places}.*.4;
      h=at.y;
      float d=h>1.26?length(vec2(u,h-1.26)):h<.7?length(vec2(u,h-.7)):abs(u);
      float w=(fract(a/tau*${places}.+.5)-.5)*tau/${places}.*.4;
      d=min(d-.058,length(vec2(w,h-1.375))-.026);
      float soft=fwidth(h)+.002;
      open=smoothstep(soft,-soft,d);
      rim=smoothstep(.014+soft,.008,d)*(1.-open);
    }else if(kind==${stars}.){
      u=(fract(a/tau*${places}.)-.5)*tau/${places}.*.27;
      h=at.y-1.82;
      float b=atan(h,u),d=length(vec2(u,h))*(1.-.36*cos(5.*(b-.5*pi)))-.034;
      open=smoothstep(.006,-.004,d);
      rim=smoothstep(.016,.01,d)*(1.-open);
      d=length(vec2(fract(a/tau*26.)-.5,1.)*vec2(tau/26.*.27,abs(abs(h)-.125)))-.011;
      open=max(open,smoothstep(.005,-.004,d));
    }else if(kind==${dome}.){
      // Striped enamel with gilt ribs.
      float s=a/tau*${places}.,edge=abs(fract(s)-.5);
      float odd=mod(floor(s)+13.,2.);
      tint=mix(dye[2]*.2,vec3(.09,.05,.07),odd);
      leaf=smoothstep(.41,.46,edge);
      leaf=max(leaf,smoothstep(.014,.008,abs(at.y-2.115)));
      tint=mix(tint,gold,leaf);
      n=normalize(n+.5*(fract(s)-.5)*leaf*vec3(-n.z,0.,n.x));
    }
    float nv=sat(dot(n,v)),edge=pow(1.-nv,4.);
    vec3 back=reflect(-v,n);
    float metal=kind==${dome}.?leaf:1.;
    vec3 c=tint*(.04+.4*sat(dot(n,key)*.75+.25))*(1.-.4*dusk);
    c+=mix(vec3(.05+.5*edge),gold*1.35,metal)*around(back);
    c+=mix(vec3(.5),gold,metal)*pow(sat(dot(back,key)),mix(60.,24.,metal))*.9;
    // The slits light what is near them from below.
    c+=tint*lamp*lamp*(.12*bell((at.y-1.5)*5.)+.09*bell((at.y-2.02)*6.)+.12*bell((at.y-.56)*7.));
    c*=1.-.35*rim;
    c+=gold*lamp*rim*.6;
    if(open>0.){
      // Behind the slit is frosted glass, and a flame that leans with the bass.
      float side=dot(normalize(vec3(-n.z,0.,n.x)),v)*.4;
      float y=kind==${cage}.?at.y-.92:at.y-1.82,x=side-u;
      float lick=x+.03*sin(at.y*9.-6.*swift)*(at.y-.6);
      float heart=exp(-sq(lick/.13)-sq(y/.3));
      vec3 glow=lamp*(1.05+.35*nv)+vec3(1.,.84,.55)*1.5*heart*(kind==${cage}.?1.:.55);
      c=mix(c,glow*(.86+.2*mass.x),open);
    }
    if(kind==${crest}.)c=c*.6+vec3(1.,.76,.4)*(.55+.3*punch.x);
    gl_FragColor=vec4(c,1.);
  }
`;
