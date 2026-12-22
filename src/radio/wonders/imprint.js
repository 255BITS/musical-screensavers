import * as T from 'three';
import { stageGLSL } from '../stage.js';
import { noCull, shader, uniform } from '../../world.js';
import { steedGLSL } from '../steed.js';
import { birds, horses, places } from './carving.js';
import { lanternGLSL, shadow } from './lantern.js';
import { instanced, seating, shapes } from './posture.js';

// Both rings unrolled into flat strips, drawn once. A strip can be blurred along
// its length exactly, so a spinning ring is a smooth veil and not a crowd of
// ghosts; and the same strips are the shadows on the wall.
const column = 64;
const width = places * column;
// A ring has some depth. It is cut into slices, one behind the other, each on
// a radius of its own: the number of them, half the depth, the height and what
// is below the floor of the ring, in the units of the figure, and its rows.
const cuts = [
  { ...horses, slices: 3, deep: 0.15, low: -0.04, high: 1.12, rows: 144 },
  { ...birds, slices: 14, deep: 1.12, low: -1.05, high: 1.2, rows: 64 },
];
const slices = cuts.flatMap((ring, kind) =>
  Array.from({ length: ring.slices }, (_, i) => ({ ...ring, kind, i })),
);
let total = 0;
for (const s of slices) {
  s.from = total;
  total += s.rows;
}
// Each layer is blurred twice as far as the one before; the first by a
// sixteenth of a place.
const layers = 6;
const span = ({ radius }) => (Math.PI * 2 * radius) / places;

const flat = /* glsl */ `
  varying vec2 st;
  void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}
`;

export function* imprint(w, solids) {
  const u = w.uniforms;
  const still = { depthTest: false, depthWrite: false };
  const strip = (wide, high, options) => {
    const target = new T.WebGLRenderTarget(wide, high, { stencilBuffer: false, samples: 4, ...options });
    target.texture.wrapS = T.RepeatWrapping;
    return target;
  };
  const ladder = (high) => {
    const target = new T.WebGLArrayRenderTarget(width, high, layers, { depthBuffer: false });
    target.texture.wrapS = T.RepeatWrapping;
    target.texture.minFilter = target.texture.magFilter = T.LinearFilter;
    return target;
  };
  const cut = strip(width, total, { depthBuffer: true });
  const cast = strip(places * shadow.column, shadow.rows, { depthBuffer: false });
  const veil = ladder(total),
    haze = ladder(shadow.rows / 2);
  Object.assign(u, {
    veils: uniform(veil.texture),
    shadows: uniform(cast.texture),
    hazes: uniform(haze.texture),
  });

  const camera = new T.Camera();
  const scenes = { cut: new T.Scene(), cast: new T.Scene() };
  const head = `${stageGLSL}\n${steedGLSL}\n${seating}`;
  // One more on each side, for what hangs over the ends.
  const around = places + 2;
  // Red for the horses, green for the birds, blue for wings held up on a horse.
  const tints = { horse: '1.,0.,0.', bird: '0.,1.,0.', wings: '0.,1.,0.', raised: '0.,0.,1.' };
  for (const shape of Object.keys(tints)) {
    const solid = solids[shape] ?? solids.wings;
    const kind = shape === 'horse' ? 0 : 1,
      ring = cuts[kind];
    const own = slices.filter((s) => s.kind === kind);
    const turn = `
      vec3 p=position,n=normal,own;vec4 made;
      int i=gl_InstanceID%${around}-1;
      float phase=phaseOf(i);`;
    if (solids[shape])
      scenes.cut.add(
        noCull(
          instanced(solid, around * ring.slices),
          shader(
            u,
            /* glsl */ `
          ${head}
          varying vec3 part,norm;
          varying vec4 made_;
          varying vec2 where;
          void main(){
            ${turn}
            ${shapes[shape]}
            int k=gl_InstanceID/${around};
            float v=(p.y-(${ring.low.toFixed(3)}))/${(ring.high - ring.low).toFixed(3)};
            part=own;norm=n;made_=made;
            // How far into its slice, and up its strip.
            where=vec2((p.z/${ring.deep}*.5+.5)*${ring.slices}.-float(k),v);
            float s=(float(i)+.5+p.x*${(ring.scale / span(ring)).toFixed(5)})/${places}.;
            gl_Position=vec4(s*2.-1.,(${own[0].from}.+(float(k)+v)*${ring.rows}.)/${total}.*2.-1.,-.8*p.z/${ring.deep},1.);
          }`,
            /* glsl */ `
          ${stageGLSL}
          varying vec3 part,norm;
          varying vec4 made_;
          varying vec2 where;
          void main(){
            if(where.x>1.||where.y<.01||where.y>.99)discard;
            float shade=.72+.28*normalize(norm).y,gold=0.,dyed=0.;
            ${
              shape === 'wings'
                ? 'if(where.x<0.)discard;shade=.9;dyed=smoothstep(.15,.95,made_.w*.55+made_.y*.6);'
                : `
            // Seen from outside: skin that lies behind the slice is no part of it,
            // but the inside of the skin shows where the body goes through.
            if(where.x<0.&&norm.z>0.){gl_FragColor=vec4(0.);return;}
            float hair=smoothstep(.25,.6,made_.z);
            ${
              shape === 'horse'
                ? 'gold=hair;dyed=step(0.,min(.15-abs(part.x+.03),part.y-.52));'
                : 'gold=part.x>.28?hair:0.;dyed=hair-gold;'
            }`
            }
            gl_FragColor=vec4(vec3(1.-gold-dyed,gold,dyed)*shade,1.);
          }`,
            { side: T.DoubleSide, forceSinglePass: true, blending: T.NoBlending },
          ),
        ),
      );
    yield;
    // The shadow of a bird is turned until both of its wings are seen.
    const pose =
      kind === 0
        ? `p=p*${shadow.horse}+vec3(0.,.12,0.);`
        : `p=vec3(p.x+.16*p.z-.3*abs(p.z),p.y*1.02+.34*abs(p.z),0.)*${shadow.bird}+vec3(0.,${shadow.middle},0.);`;
    scenes.cast.add(
      noCull(
        instanced(solid, around),
        shader(
          u,
          /* glsl */ `
          ${head}
          void main(){
            ${turn}
            ${
              solid === solids.wings
                ? `held=${shape === 'raised' ? '.75' : '.4'};feather(phase,1.2,p,n,made);p=shoulder(p,phase);`
                : shapes[shape]
            }
            ${pose}
            float s=(float(i)+.5+p.x/${shadow.span.toFixed(5)})/${places}.;
            gl_Position=vec4(s*2.-1.,p.y/${shadow.high.toFixed(2)}*2.-1.,0.,1.);
          }`,
          `void main(){gl_FragColor=vec4(${tints[shape]},1.);}`,
          {
            ...still,
            side: T.DoubleSide,
            forceSinglePass: true,
            transparent: true,
            blending: T.CustomBlending,
            blendEquation: T.MaxEquation,
            blendSrc: T.OneFactor,
            blendDst: T.OneFactor,
          },
        ),
      ),
    );
    yield;
  }
  // Blurred by a sixteenth of a place first, and then by the one before, twice.
  const plate = new T.PlaneGeometry(2, 2);
  const first = shader(
    { src: uniform(cut.texture), soft: uniform(0) },
    flat,
    /* glsl */ `
    uniform sampler2D src;uniform float soft;varying vec2 st;
    void main(){
      // The slices of the wings slope, so their edges melt into the next ones.
      float reach=st.y>${(slices.find((s) => s.kind).from / total).toFixed(5)}?soft:0.;
      vec4 c=vec4(0.);
      for(int j=-2;j<=2;j++)for(int i=0;i<8;i++)
        c+=texture2D(src,st+vec2((float(i)-3.5)/${16 * 8 * places}.,float(j)*reach));
      gl_FragColor=c/40.;
    }`,
    { ...still, blending: T.NoBlending },
  );
  const next = shader(
    { src: uniform(veil.texture), layer: uniform(0) },
    flat,
    /* glsl */ `
    uniform highp sampler2DArray src;uniform float layer;varying vec2 st;
    void main(){
      float d=exp2(layer)/${32 * places}.;
      gl_FragColor=.5*(texture(src,vec3(st+vec2(d,0.),layer))+texture(src,vec3(st-vec2(d,0.),layer)));
    }`,
    { ...still, blending: T.NoBlending },
  );
  scenes.first = new T.Scene().add(noCull(plate, first));
  scenes.next = new T.Scene().add(noCull(plate, next));
  // One layer cannot be read while another one is written.
  const spare = [total, shadow.rows / 2].map((high) =>
    strip(width, high, { samples: 0, depthBuffer: false }),
  );
  scenes.back = new T.Scene().add(
    noCull(
      plate,
      shader(
        { src: uniform(spare[0].texture) },
        flat,
        'uniform sampler2D src;varying vec2 st;void main(){gl_FragColor=texture2D(src,st);}',
        { ...still, blending: T.NoBlending },
      ),
    ),
  );
  w.offstage = [scenes.cut, scenes.cast];
  let done = false;
  const clear = new T.Color();
  const { dispose } = w;
  w.prepass = (renderer) => {
    if (done) return;
    done = true;
    const alpha = renderer.getClearAlpha();
    renderer.getClearColor(clear);
    renderer.setClearColor(0, 0);
    const draw = (scene, target, layer = 0) => {
      renderer.setRenderTarget(target, layer);
      renderer.render(scene, camera);
    };
    draw(scenes.cut, cut);
    draw(scenes.cast, cast);
    for (const [from, to, i] of [
      [cut, veil, 0],
      [cast, haze, 1],
    ]) {
      first.uniforms.src.value = from.texture;
      first.uniforms.soft.value = i ? 0 : 1.6 / total;
      draw(scenes.first, to, 0);
      next.uniforms.src.value = to.texture;
      scenes.back.children[0].material.uniforms.src.value = spare[i].texture;
      for (let k = 1; k < layers; k++) {
        next.uniforms.layer.value = k - 1;
        draw(scenes.next, spare[i]);
        draw(scenes.back, to, k);
      }
    }
    renderer.setClearColor(clear, alpha);
    cut.dispose();
    for (const target of spare) target.dispose();
  };
  w.dispose = () => {
    dispose?.call(w);
    for (const target of [cut, cast, veil, haze, ...spare]) target.dispose();
    for (const scene of Object.values(scenes))
      for (const { geometry, material } of scene.children) {
        geometry.dispose();
        material.dispose();
      }
  };
  yield;
  mirrored(w);
  for (const kind of [0, 1]) swirl(w, kind);
}

const veilGLSL = /* glsl */ `
uniform highp sampler2DArray veils;
vec4 veil(vec2 q){
  float w=ring.y*(1.+ring.y),k=clamp(log2(max(w,.001)*16.),0.,${layers - 1}.);
  return mix(texture(veils,vec3(q,floor(k))),texture(veils,vec3(q,min(floor(k)+1.,${layers - 1}.))),fract(k));
}
float along(vec3 p){return (hand*(atan(p.z,p.x)-ring.x)*${places}./tau+.5)/${places}.;}
vec3 glaze(vec4 c){return (vec3(.62,.47,.35)*c.r+vec3(1.,.62,.22)*c.g+dye[2]*.78*c.b)/max(c.a,.004);}
// Glints that the turning draws out into threads.
float thread(float up){return pow(.5+.5*sin(up*61.+2.*sin(up*17.)),12.);}
vec3 daylight(float inner,float side){
  return vec3(.42,.46,.55)*mix(1.,.6,inner)*(1.-.45*dusk)+lampTint()*(mix(.34,1.05,inner)+.35*pow(1.-side,2.));
}
`;

// The veil of the horses in the lacquer: a cylinder for every slice, its far half
// and then its near half, in the order in which we look through them.
function mirrored(w) {
  const u = w.uniforms;
  const tube = new T.CylinderGeometry(1, 1, 1, 128, 1, true);
  const place = (s) => s.radius + s.scale * s.deep * ((2 * s.i + 1) / s.slices - 1);
  const shown = slices.filter((s) => s.kind === 0).sort((a, b) => place(b) - place(a));
  const list = [...shown.map((s) => [s, 1]), ...shown.reverse().map((s) => [s, 0])];
  const g = instanced(tube, list.length);
  const put = (name, take, n) =>
    g.setAttribute(name, new T.InstancedBufferAttribute(new Float32Array(list.flatMap(take)), n));
  put('shell', ([s, far]) => [place(s), s.floor + s.low * s.scale, (s.high - s.low) * s.scale, far], 4);
  put('rows', ([s]) => [s.from / total, s.rows / total, s.kind, 0], 4);
  const mesh = noCull(
    g,
    shader(
      u,
      /* glsl */ `
        attribute vec4 shell,rows;
        varying vec3 at;
        varying float up;
        flat varying vec4 row;
        flat varying float far;
        void main(){
          up=position.y+.5;
          at=vec3(position.x*shell.x,shell.y+shell.z*up,position.z*shell.x);
          at.y=2.*${horses.floor}-at.y;
          row=rows;far=shell.w;
          gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
        }`,
      /* glsl */ `
        ${stageGLSL}
        ${lanternGLSL}
        ${veilGLSL}
        varying vec3 at;
        varying float up;
        flat varying vec4 row;
        flat varying float far;
        void main(){
          vec3 v=normalize(cameraPosition-at),n=normalize(vec3(at.x,0.,at.z));
          float side=dot(n,v);
          if(side<0.!=far>.5)discard;
          vec3 q=mix(cameraPosition,at,(cameraPosition.y-${horses.floor})/(cameraPosition.y-at.y));
          if(length(q.xz)>2.66)discard;
          float s=(hand*(atan(at.z,at.x)-ring.x)*${places}./tau+.5)/${places}.;
          vec2 q_=vec2(s,row.x+row.y*clamp(up,.012,.988));
          vec4 c=veil(q_);
          if(c.a<.012)discard;
          // Along the edge of the ring one looks through more of it.
          float thick=1.-pow(1.-min(c.a,.97),clamp(1./max(.01,abs(side)),1.,3.))*smoothstep(.02,.35,abs(side));
          vec3 paint=glaze(c)+lampTint()*thread(up)*.22*ring.y;
          paint*=daylight(far,abs(side));
          float alpha=thick*smoothstep(.03,.2,ring.y);
          alpha*=.8*exp(-1.6*(${horses.floor}-at.y));
          gl_FragColor=vec4(paint,alpha);
        }`,
      { transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true },
    ),
    -49,
  );
  w.scene.add(mesh);
  w.updates.push(() => (mesh.visible = u.ring.value.y > 0.03));
}

// The veil itself is a volume. We look through its near part and its far part
// apart, for the lamp stands between them.
function swirl(w, kind) {
  const own = slices.filter((s) => s.kind === kind);
  const [{ radius, scale, deep, floor, low, high, from, rows }] = own;
  const n = own.length,
    reach = scale * deep;
  const steps = kind ? 9 : 6;
  const bottom = floor + low * scale,
    tall = (high - low) * scale;
  const can = new T.CylinderGeometry(radius + reach, radius + reach, tall, 64);
  can.translate(0, bottom + tall / 2, 0);
  for (const far of [true, false]) {
    const mesh = noCull(
      can,
      shader(
        w.uniforms,
        /* glsl */ `
        varying vec3 at;
        void main(){at=position;gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);}`,
        /* glsl */ `
        ${stageGLSL}
        ${lanternGLSL}
        ${veilGLSL}
        varying vec3 at;
        // Where a ray enters and leaves a round wall.
        vec2 pass(vec3 o,vec3 d,float r){
          float a=dot(d.xz,d.xz),b=dot(o.xz,d.xz)/a,c=(dot(o.xz,o.xz)-r*r)/a,q=b*b-c;
          return q<0.?vec2(-b):vec2(-b-sqrt(q),-b+sqrt(q));
        }
        void main(){
          vec3 o=cameraPosition,d=normalize(at-o);
          vec2 wide=pass(o,d,${(radius + reach).toFixed(4)}),hole=pass(o,d,${(radius - reach).toFixed(4)});
          vec2 slab=(vec2(${bottom.toFixed(4)},${(bottom + tall).toFixed(4)})-o.y)/(abs(d.y)<1e-4?1e-4:d.y);
          float near=max(min(slab.x,slab.y),0.),end=max(slab.x,slab.y);
          vec2 t=${far ? 'vec2(hole.y,wide.y)' : 'vec2(wide.x,hole.x)'};
          t=vec2(max(t.x,near),min(t.y,end));
          if(t.y<=t.x)discard;
          float ds=(t.y-t.x)/${steps}.,h=t.x+ds*fract(52.98*fract(dot(floor(gl_FragCoord.xy),vec2(.06711,.00584))));
          vec4 sum=vec4(0.);
          for(int i=0;i<${steps};i++){
            vec3 p=o+d*(h+ds*float(i));
            float up=(p.y-${bottom.toFixed(4)})/${tall.toFixed(4)};
            float r=clamp((length(p.xz)-${(radius - reach).toFixed(4)})*${(n / (2 * reach)).toFixed(4)}-.5,0.,${n - 1}.);
            vec2 q=vec2(along(p),(${from}.+${rows}.*(floor(r)+clamp(up,.02,.98)))/${total}.);
            vec4 c=mix(veil(q),veil(q+vec2(0.,floor(r)<${n - 1}.?${(rows / total).toFixed(6)}:0.)),fract(r));
            float a=1.-pow(1.-min(c.a,.97),ds*${(n / (2 * reach)).toFixed(4)});
            sum+=(1.-sum.a)*a*vec4(glaze(c)+lampTint()*thread(up)*.15*ring.y,1.);
          }
          if(sum.a<.004)discard;
          gl_FragColor=vec4(sum.rgb/sum.a*daylight(${far ? '1.' : '0.'},.7),sum.a*.8*smoothstep(.03,.2,ring.y));
        }`,
        { transparent: true, depthWrite: false, depthTest: far, side: far ? T.BackSide : T.FrontSide },
      ),
      (far ? 1 : 4) + kind,
    );
    w.scene.add(mesh);
    w.updates.push(() => (mesh.visible = w.uniforms.ring.value.y > 0.03));
  }
}
