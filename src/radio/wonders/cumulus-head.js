import * as T from 'three';
import { noCull, shader, uniform } from '../../world.js';
import { assemble, cut, egg, join, rod, sculpt } from '../sculpt.js';

// The head of the giant: a long nose, leaves of ears out to the sides. It is a
// solid only for the light. What it leaves on the pictures of the clouds is
// vapor, thick where one looks into it and thin along the rim and in the ears.
const { abs, hypot, max, min, sin, PI } = Math;
export const eyeAt = [0.078, 0.034, 0.079];

function leaf(x, y, z) {
  const s = (z - 0.07) / 0.225,
    k = max(0, min(1, s)),
    wide = 0.012 + 0.05 * sin(PI * (0.1 + 0.9 * k) ** 0.8),
    mid = 0.052 - 0.012 * k - 0.05 * k * k,
    a = (y - mid) / wide,
    // Its edges curl forward, like a hand that listens.
    b = (x + 0.04 + 0.03 * k - 0.016 * min(1.4, a * a) * (1 - 0.6 * k)) / 0.017,
    q = hypot(a, b),
    l = hypot(a / wide, b / 0.017);
  // Never more than the true distance, or the sculptor would step over it.
  return max(l < 1e-5 ? -0.009 : (0.55 * q * (q - 1)) / l, z - 0.296, 0.035 - z);
}
function form(x, y, side) {
  const z = abs(side);
  let d = egg(x, y, z, 0, 0, 0, 0.118, 0.1, 0.09);
  d = join(d, rod(x, y, z, [0.05, -0.018, 0], [0.25, -0.118, 0], 0.076, 0.047), 0.05);
  // The bridge of the nose is arched. The jaw is a line of its own.
  d = join(d, rod(x, y, z, [0.07, 0.03, 0], [0.235, -0.066, 0], 0.046, 0.034), 0.035);
  d = join(d, rod(x, y, z, [0.02, -0.066, 0.02], [0.215, -0.15, 0.008], 0.05, 0.028), 0.03);
  d = join(d, egg(x, y, z, 0.03, -0.045, 0.052, 0.07, 0.055, 0.04), 0.03);
  d = join(d, egg(x, y, z, 0.274, -0.112, 0.008, 0.032, 0.036, 0.04), 0.02);
  d = join(d, egg(x, y, z, 0.05, 0.056, 0.066, 0.045, 0.02, 0.022), 0.022);
  d = cut(d, egg(x, y, z, 0.086, 0.034, 0.099, 0.032, 0.022, 0.022), 0.016);
  d = cut(d, egg(x, y, z, 0.303, -0.1, 0.024, 0.018, 0.009, 0.01), 0.01);
  d = cut(d, rod(x, y, z, [0.31, -0.146, 0], [0.225, -0.13, 0.05], 0.004), 0.01);
  return join(d, leaf(x, y, z), 0.022);
}

const vertex = /* glsl */ `
  in vec4 coat;
  uniform float flap,made;
  uniform vec3 seatAt;      // the middle of the giant and its size
  varying vec3 at,face,flank;
  varying vec2 near;
  varying float leaf;
  void main(){
    at=position;
    flank=normal;
    leaf=coat.x;
    vec3 p=position;
    // The ears unfold last.
    float k=smoothstep(.3,1.,made),out_=max(0.,abs(p.z)-.075);
    p.z-=sign(p.z)*out_*(1.-k);
    p.y=mix(p.y,mix(.045,p.y,k),min(1.,out_*30.));
    p.y+=flap*leaf*leaf;
    vec4 q=modelMatrix*vec4(p,1.);
    near=vec2(q.z+8.,(q.z-seatAt.y)/seatAt.z);
    vec4 eye=viewMatrix*q;
    face=normalMatrix*normal;
    gl_Position=projectionMatrix*eye;
  }
`;
const fragment = /* glsl */ `
  layout(location=1) out highp vec4 bulk;
  uniform sampler2D crumpled;
  uniform float made,open,clock;
  varying vec3 at,face,flank;
  varying vec2 near;
  varying float leaf;
  // The crumpled cloud from three sides, so that it is nowhere drawn out.
  vec3 billow(vec3 p,vec3 k){
    return texture(crumpled,p.zy).rgb*k.x+texture(crumpled,p.xz).rgb*k.y+texture(crumpled,p.xy).rgb*k.z;
  }
  void main(){
    vec3 n=normalize(face),q=vec3(at.xy,abs(at.z));
    vec3 flow=vec3(.004,.002,.003)*clock,k=flank*flank;
    k/=k.x+k.y+k.z;
    vec3 c=billow(at*1.5+flow,k),f=billow(at*3.9+.37-flow,k);
    float skin=clamp((c.r-.6)*.8+(f.g-.6)*.35,-.45,.4)*mix(1.,.3,leaf);
    // An ear is thin: light it as one soft leaf, not by every fold.
    float up=max(0.,mix(n.z,.62*step(0.,n.z),.5*leaf));
    n=normalize(mix(n,vec3(0.,.45,.8),.6*leaf));
    float thick=mix(3.4,1.7,smoothstep(.0,.35,leaf))*pow(up,1.05)*(1.+1.2*skin);
    // It condenses out of the wisps.
    thick*=smoothstep(0.,.45,made);
    // Behind the cheeks it goes over into wool.
    thick*=max(smoothstep(-.1,.035,q.x+.25*max(0.,q.y)),smoothstep(.02,.2,leaf));
    if(thick<=.002)discard;
    vec3 way=normalize(n+vec3(((c.gb-.55)*.7+(f.rg-.55)*.35)*mix(1.,.3,leaf),0.));
    vec2 e=(q.xy-vec2(${eyeAt[0]},${eyeAt[1]}))*mat2(.92,-.38,.38,.92)/vec2(.0205,.0165*open+.0015);
    float eye=smoothstep(1.25,.8,length(e))*step(.03,q.z);
    float lash=smoothstep(.0045,.0015,abs(length((q.xy-vec2(${eyeAt[0]}-.001,${eyeAt[1]}-.004))/vec2(1.,.86))-.0245))*smoothstep(.0,.012,q.y-${eyeAt[1]}+.004)*step(.03,q.z);
    float hole=smoothstep(1.2,.6,length((q-vec3(.3,-.1,.024))/vec3(.02,.0085,.012)));
    float t=clamp((.31-q.x)/.12,0.,1.);
    float mouth=smoothstep(.0045,.0015,abs(q.y+mix(.146,.132,t)-.02*t*t))*smoothstep(.2,.235,q.x);
    float cleft=smoothstep(.0035,.001,q.z)*smoothstep(.285,.295,q.x)*step(q.y,-.108)*step(-.146,q.y);
    float ink=max(max(eye,.55*lash),max(.75*hole,.42*max(mouth,cleft)));
    float dark=.3*smoothstep(.14,.3,q.x)+.12*smoothstep(.055,.02,length((q-vec3(.08,.03,.085))*vec3(1.,1.3,1.)))+.08*smoothstep(.1,.5,leaf)*step(0.,n.z);
    ink*=smoothstep(.5,1.,made);
    dark=mix(dark,2.,ink);
    float weight=thick*(1.+9.*ink)*exp(5.*near.y+.5*near.x+2.2);
    gl_FragColor=vec4(way.xy*weight,weight*dark,weight);
    bulk=vec4(thick,0.,weight*near.x,weight*(.5+skin));
  }
`;

export function* head(w) {
  const solid = yield* sculpt(form, [-0.16, -0.21, -0.32], [0.335, 0.16, 0.32], 0.0072);
  yield;
  const geometry = assemble([solid], (x, y, z) => [max(0, min(1, (abs(z) - 0.09) / 0.2)), 0, 0, 0]);
  const own = {
    ...w.uniforms,
    made: uniform(0),
    open: uniform(1),
    flap: uniform(0),
    seatAt: uniform(new T.Vector3(0, -11, 4)),
  };
  const mesh = noCull(
    geometry,
    shader(own, vertex, fragment, {
      depthTest: false,
      depthWrite: false,
      transparent: true,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneFactor,
    }),
  );
  mesh.matrixAutoUpdate = false;
  const [o, x, y, z] = Array.from({ length: 4 }, () => new T.Vector3());
  // crown(x, y, z) is where a place on the head is in the world.
  mesh.wear = (flock, t, open) => {
    const { giant } = flock;
    own.made.value = giant.made;
    own.open.value = open;
    own.flap.value = 0.022 * Math.sin(1.7 * t) + 0.05 * giant.perk;
    own.seatAt.value.set(0, giant.at[2], giant.size);
    mesh.visible = giant.made > 0;
    o.fromArray(flock.crown(0, 0, 0));
    x.fromArray(flock.crown(1, 0, 0)).sub(o);
    y.fromArray(flock.crown(0, 1, 0)).sub(o);
    z.fromArray(flock.crown(0, 0, 1)).sub(o);
    o.z += 0.32 * giant.size;
    mesh.matrix.makeBasis(x, y, z).setPosition(o);
    mesh.matrixWorld.copy(mesh.matrix);
  };
  return mesh;
}
