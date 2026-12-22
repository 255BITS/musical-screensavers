import * as T from 'three';
import { uniform } from '../world.js';
import { inner, shell, spots } from './mosaic-bug.js';

const { PI, tan, atan, sqrt, max, round, floor } = Math;
const grid = 4,
  edge = 320,
  frames = grid * grid,
  every = 0.06;

function stones(g) {
  const out = [];
  for (let r = inner - g / 2; r > 0; r -= g) {
    const many = max(1, round((2 * PI * r) / g));
    for (let k = 0; k < many; k++) {
      const a = ((k + 0.5 * (round(r / g) % 2)) / many) * 2 * PI;
      out.push(r * Math.cos(a), r * Math.sin(a), a, (out.length * 0.0171) % 1, (2 * PI * r) / many, g);
    }
  }
  return Float32Array.from(out);
}

// The view sets into stone, one stone at a time, and is then the picture in the first
// spot of a ladybird. It keeps a second of what it saw, so the picture goes on moving.
export function keepsake(w, tiles, quad) {
  const u = w.uniforms,
    target = new T.WebGLRenderTarget(grid * edge, grid * edge, { type: T.HalfFloatType });
  u.kept = uniform(target.texture);
  u.setting = uniform(new T.Vector4());
  u.easel = uniform(Array.from({ length: 4 }, () => new T.Vector4()));
  const mesh = tiles(
    quad(stones(0.0088), 6, [
      ['spot', 4],
      ['size', 2],
    ]),
    /* glsl */ `
    attribute vec4 spot;
    attribute vec2 size;
    uniform sampler2D kept;
    uniform vec4 setting,easel[4]; // setting: how far it is set, bend, picture
    void main(){
      float key=spot.w,r=length(spot.xy)/${inner.toFixed(2)};
      float k=clamp((setting.x*1.3-.95*r-.12*chance(key))/.2,0.,1.);
      vec2 uv=clamp(spot.xy/${(2 * inner).toFixed(2)}+.5,.004,.996);
      float n=floor(setting.z+.5);
      uv=(uv+vec2(mod(n,${grid}.),floor(n/${grid}.)))/${grid}.;
      // Each takes the mean color of the place it covers.
      const float half_=${(0.0022 / (2 * inner * grid)).toFixed(6)};
      paint=vec3(0.);
      for(int i=0;i<4;i++)paint+=texture2D(kept,uv+half_*vec2(i%2==0?1.:-1.,i<2?1.:-1.)).rgb;
      paint*=.25*(.9+.2*chance(key+.2));
      gleam=vec2(0.,(1.-k)*2.2*k);
      vec3 p=vec3(spot.xy,.14*(1.-k)*(1.-k)),n_=vec3(0.,0.,1.),along=vec3(-sin(spot.z),cos(spot.z),0.);
      // Flat before our eyes at first, then it lies down on the shell.
      vec3 at_=easel[0].xyz+easel[1].xyz*p.x+easel[2].xyz*p.y+easel[3].xyz*p.z;
      vec3 up=easel[3].xyz;
      if(setting.y>0.){
        vec3 axes=vec3(${shell.map((x) => x.toFixed(2))});
        vec3 q=(inverse(bug)*vec4(at_,1.)).xyz;
        vec3 down=q/length(q/axes),m=normalize(down/(axes*axes));
        at_=mix(at_,(bug*vec4(down+m*(.066+p.z),1.)).xyz,setting.y);
        up=normalize(mix(up,mat3(bug)*m,setting.y));
      }
      along=easel[1].xyz*along.x+easel[2].xyz*along.y;
      along=normalize(along-up*dot(along,up));
      stoneAt(at_,along,up,size*1.05*k*(2.-k),key);
    }`,
    2,
    {},
    /* glsl */ `
      vec3 eye=normalize(cameraPosition-at),r=reflect(-eye,normalize(flatly));
      vec2 e=1.-abs(st),wide=.5*cut.zw;
      float rim=min(e.x*wide.x,e.y*wide.y),pix=max(length(vec2(dFdx(st.x),dFdy(st.x))),length(vec2(dFdx(st.y),dFdy(st.y))))*wide.x;
      float joint=.09*cut.w,body=mix(.8,smoothstep(joint-pix*.8,joint+pix*.8,rim),smoothstep(.6,.2,pix/cut.w));
      float bevel=(1.-smoothstep(joint,joint*3.5,rim))*(e.x*wide.x<e.y*wide.y?sign(st.x):sign(st.y));
      vec3 c=paint*(1.06+.3*(cut.x-.5)+.28*bevel)+(.012+.5*paint)*pow(sat(dot(r,lamp())),24.)*1.6+paint*gleam.y;
      gl_FragColor=vec4(mix(vec3(.006,.005,.008),c,body),1.);`,
  );
  mesh.visible = false;
  const lens = new T.PerspectiveCamera(60, 1, 0.1, 230),
    X = new T.Vector3(),
    Y = new T.Vector3(),
    Z = new T.Vector3();
  let taken = 0,
    due = 0,
    wanted = false,
    now = 0;
  const corner = (aspect) => sqrt(1 + aspect * aspect);
  w.prepass = (renderer) => {
    if (!wanted) return;
    wanted = false;
    const { scene, camera } = w,
      n = taken++ % frames,
      x = (n % grid) * edge,
      y = floor(n / grid) * edge,
      shown = mesh.visible,
      saved = renderer.getRenderTarget();
    lens.position.copy(camera.position);
    lens.quaternion.copy(camera.quaternion);
    lens.fov = (360 / PI) * atan(tan((camera.fov * PI) / 360) * corner(camera.aspect));
    lens.updateProjectionMatrix();
    lens.updateMatrixWorld();
    mesh.visible = false;
    target.viewport.set(x, y, edge, edge);
    target.scissor.set(x, y, edge, edge);
    target.scissorTest = true;
    try {
      renderer.setRenderTarget(target);
      renderer.render(scene, lens);
    } finally {
      mesh.visible = shown;
      renderer.setRenderTarget(saved);
    }
    u.setting.value.z = n;
  };
  const { dispose } = w;
  w.dispose = () => {
    target.dispose();
    dispose?.call(w);
  };
  return {
    // How close to a spot it fills the screen to its corners.
    near: (aspect) => inner / (tan((21 * PI) / 180) * max(1, 1 / aspect) * corner(aspect)),
    update(tale) {
      const { camera } = w,
        { act, stone, t } = tale,
        frame = u.easel.value,
        flying = act.name === 'fly';
      if (flying && stone > 0 && t >= due) {
        wanted = true;
        due = t + every;
      }
      if (stone <= 0) {
        due = 0;
        now = 0;
      }
      mesh.visible = stone > 0 && (flying || taken > 0);
      u.setting.value.x = stone;
      if (flying) {
        camera.matrixWorld.extractBasis(X, Y, Z);
        const far = inner / (tan((camera.fov * PI) / 360) * corner(camera.aspect));
        frame[0].copy(camera.position).addScaledVector(Z, -far);
        u.setting.value.y = 0;
        now = t;
      } else if (stone > 0) {
        const s = spots[0],
          m = u.bug.value;
        // Upright for those who stand before the ladybird.
        X.fromArray(s.X).transformDirection(m).negate();
        Y.fromArray(s.Y).transformDirection(m).negate();
        Z.fromArray(s.n).transformDirection(m);
        frame[0].set(...s.at, 1).applyMatrix4(m);
        u.setting.value.y = Math.min(1, max(0, (tale.age - 0.4) / 1.6)) ** 2;
        // Back and forth through the second it kept.
        const many = Math.min(frames, taken),
          k = floor((t - now) / every) % max(1, 2 * many - 2);
        u.setting.value.z = (((taken - 1 - (k < many ? k : 2 * many - 2 - k)) % frames) + frames) % frames;
      }
      frame[1].set(X.x, X.y, X.z, 0);
      frame[2].set(Y.x, Y.y, Y.z, 0);
      frame[3].set(Z.x, Z.y, Z.z, 0);
    },
  };
}
