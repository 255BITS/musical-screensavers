import * as T from 'three';
import { stageGLSL } from '../stage.js';
import { noCull, shader, uniform } from '../../world.js';
import { metalGLSL, rim, sheetHalf } from './epicycle-parts.js';
import { smooth } from '../../random.js';
import { POINTS } from './epicycle-math.js';

// The set piece. Seen from farther off the whole machine is a watch on a string of
// watches: each draws the picture, and the string of them is the picture.
export const far = 50;
const most = 256,
  wheels = 7;

// Beads at even distances along the line. Where the line passes close to itself
// the later ones give way, so that none lies on another.
export class Necklace {
  constructor() {
    this.data = new Float32Array(4 * most);
    this.seats = new T.DataTexture(this.data, most, 1, T.RGBAFormat, T.FloatType);
    this.seats.needsUpdate = true;
    this.count = 0;
    this.large = new Float32Array(most);
  }
  thread(line) {
    const { data } = this,
      size = (2 * (rim + 0.2)) / far;
    let long = 0;
    const step = (i) => Math.hypot(line[4 * i] - line[4 * i - 4], line[4 * i + 1] - line[4 * i - 3]);
    for (let i = 1; i <= POINTS; i++) long += step(i);
    const fresh = !this.count;
    this.count ||= Math.min(most, Math.round(long / (1.07 * size)));
    const gap = long / this.count;
    let at = 0,
      n = 0;
    for (let i = 1; i <= POINTS; i++) {
      const d = step(i);
      while (n < this.count && n * gap <= at + d) {
        const k = d > 0 ? (n * gap - at) / d : 0;
        data[4 * n] = line[4 * i - 4] + k * (line[4 * i] - line[4 * i - 4]);
        data[4 * n + 1] = line[4 * i - 3] + k * (line[4 * i + 1] - line[4 * i - 3]);
        n++;
      }
      at += d;
    }
    this.count = n;
    // Their sizes are settled once, or beads would swell and shrink on the way.
    for (let i = 0; fresh && i < n; i++) {
      let near = 1;
      for (let j = 0; j < i; j++) {
        if (!this.large[j]) continue;
        near = Math.min(
          near,
          Math.hypot(data[4 * i] - data[4 * j], data[4 * i + 1] - data[4 * j + 1]) / size,
        );
      }
      this.large[i] = near * smooth(0.5, 0.75, near);
    }
    for (let i = 0; i < n; i++) data[4 * i + 2] = this.large[i];
    this.seats.needsUpdate = true;
  }
}

const seatGLSL = /* glsl */ `
  uniform vec4 small,large,ride;    // ride: pen, number of watches, how much they shine, presence
  uniform highp sampler2D coefs,seats;
  float key;
  vec3 seat(int i){
    key=float(i);
    vec4 s=texelFetch(seats,ivec2(i,0),0);
    return vec3(large.xy+s.xy*large.z,small.z*s.z);
  }
  // The first is the machine itself.
  bool hidden(int i){return ride.w<=0.||i==0||key>=ride.y;}
`;

export function swarm(w, { order, small, large, seats }) {
  const u = {
    ...w.uniforms,
    small,
    large,
    seats: uniform(seats),
    fire: (w.uniforms.fire = uniform(0)),
    ride: (w.uniforms.ride = uniform(new T.Vector4(0, 0, 1, 0))),
  };
  const paint = {
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: T.CustomBlending,
    blendSrc: T.OneFactor,
    blendDst: T.OneMinusSrcAlphaFactor,
    side: T.DoubleSide,
    forceSinglePass: true,
  };
  const add = (geometry, count, vert, frag, at, until = 2) => {
    const g = new T.InstancedBufferGeometry();
    g.index = geometry.index;
    g.setAttribute('position', geometry.attributes.position);
    g.instanceCount = count;
    const mesh = noCull(
      g,
      shader(u, stageGLSL + seatGLSL + vert, stageGLSL + metalGLSL + frag, paint),
      order + at,
    );
    w.scene.add(mesh);
    w.updates.push(() => (mesh.visible = u.ride.value.w > 0 && u.ride.value.z < until));
  };
  // The case, its dial and the enamel picture on it.
  add(
    new T.PlaneGeometry(2, 2),
    most,
    /* glsl */ `
    varying vec2 p;
    varying vec3 at;
    flat varying float who,gone;
    void main(){
      vec3 s=seat(gl_InstanceID);
      p=position.xy*2.5; who=key; gone=ride.w;
      at=vec3(s.xy+p*s.z,large.w);
      gl_Position=hidden(gl_InstanceID)?vec4(0.,0.,9.,1.):projectionMatrix*viewMatrix*vec4(at,1.);
    }`,
    /* glsl */ `
    uniform sampler2D poured,cushion;
    uniform vec4 front,ride;
    uniform float fire;
    varying vec2 p;
    varying vec3 at;
    flat varying float who,gone;
    void main(){
      float r=length(p),aa=max(length(dFdx(p)),length(dFdy(p)));
      vec3 v=normalize(cameraPosition-at);
      vec3 tone=dye[int(mod(who,3.))];
      float a=atan(p.y,p.x),beat_=lightBand(int(mod(who,12.)));
      vec3 c=mix(vec3(.004,.011,.035),tone*.05,.6)*(1.3-.3*r);
      c+=brass*.12*(sat((.006-abs(r-1.8))/aa+.5)+.5*sat((.004-abs(r-.9))/aa+.5));
      vec2 uv=p/vec2(${(2 * sheetHalf[0]).toFixed(3)},${(2 * sheetHalf[1]).toFixed(3)})+.5;
      if(r<2.){
        float wind=max(0.,texture2D(poured,uv).r)*step(.01,front.z);
        vec4 soft=texture2D(cushion,uv);
        float dx=texture2D(cushion,uv+vec2(.006,0.)).r-soft.r,dy=texture2D(cushion,uv+vec2(0.,.01)).r-soft.r;
        vec3 n=normalize(vec3(-dx*2.4,-dy*2.4,1.));
        // Old gold, black in the hollows.
        float worn=wind>.3?fbm(p*4.+who):0.;
        vec3 gold=vec3(1.,.6,.2)*(.62*room(reflect(-v,n))+.1)*(.3+.9*worn)*(.45+.55*smoothstep(.45,.98,soft.r)),glass=tone*(.3+1.2*beat_)+.12*room(reflect(-v,n));
        c=mix(c,mix(gold,glass,smoothstep(1.3,1.7,wind)),smoothstep(.3,.7,wind));
        c+=tone*.12*soft.g;
      }
      // From far off they are lamps, and the song runs along the string.
      float place_=who/max(ride.y,1.);
      // A few are stained, the rest burn like candles behind horn.
      float h=fract(who*.61803);
      vec3 ember=mix(vec3(1.,.24,.035),vec3(1.,.5,.14),fract(who*.377));
      vec3 lamp=h<.8?ember:tone/(.2+max(tone.r,max(tone.g,tone.b)));
      c*=1.-.75*ride.z;
      float core=exp(-r*r*2.6)+.12*smoothstep(2.1,1.,r);
      // The flame lights each lamp as it comes by.
      float since=fire*1.12-.04-place_,burning=smoothstep(0.,.02,since);
      c+=ride.z*(mix(lamp,vec3(1.,.72,.34),.6)*core*2.6*burning*exp(-max(since,0.)*13.)*step(fire,.9999));
      c+=ride.z*mix(.4,1.,burning)*lamp*core*(.32+.5*fract(who*.7548)+.5*beat_+1.5*partAt(0.,place_,.5));
      float x=(r-${(rim + 0.1).toFixed(2)})/.1;
      vec3 n=normalize(vec3(p/r*x*1.3,1.));
      vec3 b=metal(n,vec3(-p.y,p.x,0.)/r,v,at,brass,.7);
      c=mix(c,b,sat((1.-abs(x))*.1/aa+.5));
      float cover=sat((${(rim + 0.2).toFixed(2)}-r)/aa+.5);
      float shade_=.6*smoothstep(2.5,2.1,r)*(1.-cover);
      gl_FragColor=vec4(c*cover,cover+shade_)*gone;
    }`,
    0,
  );
  // Their wheels: the longest arms of the same picture, each set at its own hour.
  const ring = [],
    index = [];
  for (let i = 0; i <= 48; i++) {
    const a = (2 * Math.PI * i) / 48;
    ring.push(a, 0, 0, a, 1, 0);
    if (i < 48) index.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 2, 2 * i + 1, 2 * i + 3);
  }
  const n = ring.length / 3;
  ring.push(0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1);
  index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  const wheel = new T.BufferGeometry();
  wheel.setAttribute('position', new T.Float32BufferAttribute(ring, 3));
  wheel.setIndex(index);
  add(
    wheel,
    most * wheels,
    /* glsl */ `
    varying vec3 at;
    varying vec2 q,dial;
    flat varying vec4 made;
    flat varying float gone;
    void main(){
      int who=gl_InstanceID/${wheels},n=gl_InstanceID%${wheels};
      vec3 s=seat(who);
      float hour=ride.x+key*.38197;
      vec2 c=texelFetch(coefs,ivec2(${wheels},0),0).xy,arm=vec2(0.);
      for(int j=0;j<${wheels};j++){
        vec4 k=texelFetch(coefs,ivec2(j,0),0);
        arm=turn(tau*fract(k.z*hour))*k.xy;
        if(j==n)break;
        c+=arm;
      }
      float R=length(arm),w=.011+.052*pow(R,.8);
      vec2 p=position.z<.5?(R+(position.y*2.-1.)*1.5*w)*vec2(cos(position.x),sin(position.x))
        :arm*position.x+normalize(vec2(-arm.y,arm.x))*(position.y-.5)*2.*w;
      q=p; dial=c+p; made=vec4(R,w,position.z,float(n)+key); gone=ride.w;
      at=vec3(s.xy+(c+p)*s.z,large.w+.1*s.z);
      gl_Position=hidden(who)?vec4(0.,0.,9.,1.):projectionMatrix*viewMatrix*vec4(at,1.);
    }`,
    /* glsl */ `
    varying vec3 at;
    varying vec2 q,dial;
    flat varying vec4 made;
    flat varying float gone;
    uniform sampler2D poured;
    uniform vec4 front,ride;
    void main(){
      vec3 v=normalize(cameraPosition-at);
      float r=length(q),aa=max(length(dFdx(q)),length(dFdy(q)));
      float x=(r-made.x)/made.y,c=made.z<.5?sat((1.-abs(x))*made.y/aa+.5):.8;
      vec2 er=q/max(r,1e-5);
      vec3 m=metal(normalize(vec3(er*x*.7,1.)),vec3(-er.y,er.x,0.),v,at,mod(made.w,3.)<1.5?brass:rose,.7);
      c*=min(1.,2.*made.y/aa)*gone;
      // They run behind the picture.
      vec2 uv=dial/vec2(${(2 * sheetHalf[0]).toFixed(3)},${(2 * sheetHalf[1]).toFixed(3)})+.5;
      c*=1.-smoothstep(.3,.7,abs(texture2D(poured,uv).r))*step(.01,front.z);
      c*=1.-smoothstep(.0,.3,ride.z);
      gl_FragColor=vec4(m*c,c);
    }`,
    1,
    0.3,
  );
}
