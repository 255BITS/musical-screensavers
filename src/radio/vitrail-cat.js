// A black cat that lives in the church. It has a few bones in space and is seen as their shadow
// before the window. y is up from the floor, f the way it looks, s to its left; sitting, it is
// one unit tall.
import { clamp, mix, smooth, TAU } from '../random.js';
import { walkPose } from './vitrail-walk.js';

const { abs, cos, max, sin, PI } = Math;
export const bones = 22;
// How large it is drawn while it walks, on the glass.
export const walkSize = 0.62;

const at = (a, b, k) => a.map((x, i) => mix(x, b[i], k));

// step: how far it has walked; sit from 0 to 1; yaw 0 looks to the right, a quarter turn looks
// away from us; look is the turn of the head on its own. walk is the legs and trunk from the gait
// network (vitrail-walk.js); without it, as on paper, they are drawn by rule from step.
export function cat({ step = 0, walk, sit = 0, yaw = 0, look = 0, tail = 0, ears = 0, bob = 0 }) {
  const list = [];
  const turned = ([f, s, y], a, o = [0, 0]) => [
    o[0] + f * cos(a) - s * sin(a),
    y,
    o[1] - f * sin(a) - s * cos(a), // depth, toward us
  ];
  const put = (a, b, ra, rb, angle = yaw, o) => {
    const p = turned(a, angle, o),
      q = turned(b, angle, o);
    list.push([p[0], p[1], q[0], q[1], ra, rb]);
  };
  const k = sit,
    sway = 0.012 * sin(2 * step) * (1 - k),
    front = walk ? walk.front : -sway,
    rear = walk ? walk.rear : sway,
    nod = walk ? walk.head : 0.015 * sin(2 * step + 1);
  const hip = at([-0.3, 0, 0.45 + rear], [-0.05, 0, 0.2], k),
    mid = at([-0.02, 0, 0.42 + (front + rear) / 2], [0.03, 0, 0.36], k),
    chest = at([0.27, 0, 0.46 + front], [0.08, 0, 0.53], k),
    neck = at([0.4, 0, 0.6 + (front + nod) / 2], [0.09, 0, 0.66], k),
    head = at([0.5, 0, 0.7 + nod], [0.1, 0, 0.77 + 0.02 * bob], k);
  put(hip, mid, mix(0.135, 0.21, k), mix(0.125, 0.18, k));
  put(mid, chest, mix(0.125, 0.18, k), mix(0.135, 0.135, k));
  put(chest, neck, mix(0.14, 0.15, k), mix(0.1, 0.13, k));
  put(neck, head, mix(0.1, 0.13, k), 0.115);
  for (const s of [-1, 1]) {
    const swing = (phase) => step + phase + (s > 0 ? PI : 0);
    // Front leg: shoulder, elbow or wrist, paw. Sitting down, the paws are lifted into place.
    const a = swing(0.4),
      settle = 0.04 * sin(PI * k),
      near = walk?.legs[s > 0 ? 1 : 3],
      // Back while it is down, forward while it is lifted.
      paw = at(
        near
          ? [0.29 + near.paw[0], 0.055 * s, 0.03 + near.paw[1]]
          : [0.29 - 0.27 * cos(a), 0.055 * s, 0.03 + 0.07 * max(0, sin(a))],
        [0.2, 0.05 * s, 0.03],
        k
      ),
      top = at([0.27, 0.06 * s, 0.42 + front], [0.12, 0.08 * s, 0.45], k),
      elbow = at(
        near ? [0.29 + near.knee[0], 0.06 * s, 0.03 + near.knee[1]] : [0.24 - 0.09 * cos(a), 0.06 * s, 0.24],
        [0.15, 0.07 * s, 0.24],
        k
      );
    paw[2] += s > 0 ? settle : 0;
    put(top, elbow, 0.07, 0.042);
    put(elbow, paw, 0.042, 0.032);
    // Hind leg. Sitting, it is a haunch.
    const b = swing(PI + 0.9),
      far = walk?.legs[s > 0 ? 0 : 2],
      foot = at(
        far
          ? [-0.32 + far.paw[0], 0.06 * s, 0.03 + far.paw[1]]
          : [-0.32 - 0.27 * cos(b), 0.06 * s, 0.03 + 0.06 * max(0, sin(b))],
        [0.12, 0.17 * s, 0.04],
        k
      ),
      hock = at(
        far ? [-0.32 + far.knee[0], 0.065 * s, 0.03 + far.knee[1]] : [-0.42 - 0.2 * cos(b), 0.065 * s, 0.2],
        [-0.02, 0.17 * s, 0.14],
        k
      );
    put(
      at([-0.3, 0.06 * s, 0.4 + rear], [-0.04, 0.11 * s, 0.17], k),
      hock,
      mix(0.1, 0.15, k),
      mix(0.045, 0.12, k)
    );
    put(hock, foot, mix(0.043, 0.09, k), mix(0.032, 0.045, k));
  }
  // The tail is up when it walks, and lies round it when it sits. Its tip keeps time.
  let last = at([-0.41, 0, 0.5], [-0.2, 0.04, 0.07], k);
  for (let i = 1; i <= 5; i++) {
    const u = i / 5,
      wave = 0.05 * sin(2.4 * u + 0.5 * step) + tail * 0.12 * u * u;
    const up = [-0.41 - 0.24 * sin(1.6 * u) + 0.1 * u * u, wave, 0.5 + 0.56 * u ** 1.2],
      round = [-0.2 + 0.05 * u, 0.06 + 0.62 * u, 0.055 + 0.1 * u ** 3 + (0.09 + 0.2 * abs(tail)) * u ** 4];
    const next = at(up, round, k);
    put(last, next, mix(0.05, 0.036, (i - 1) / 5), mix(0.05, 0.036, u));
    last = next;
  }
  // The head turns about its own middle.
  const o = turned([head[0], 0, 0], yaw),
    way = yaw + look,
    y = head[2],
    skull = (f, s, up) => [f, s, y + up];
  const part = (a, b, ra, rb) => put(a, b, ra, rb, way, [o[0], o[2]]);
  part(skull(-0.01, 0, 0.012), skull(0.01, 0, 0.012), 0.137, 0.137);
  part(skull(0.04, 0.058, -0.04), skull(0.04, -0.058, -0.04), 0.1, 0.1);
  part(skull(0.09, 0, -0.045), skull(0.155, 0, -0.055), 0.07, 0.045);
  for (const s of [-1, 1]) {
    const flick = 0.02 * ears;
    part(skull(-0.01, 0.07 * s, 0.085), skull(-0.01, (0.115 + flick) * s, 0.165 - 0.4 * flick), 0.058, 0.022);
  }
  // Where the eyes are, and how squarely they face us.
  const eyes = [1, -1].map((s) => {
    const p = turned(skull(0.12, 0.062 * s, 0.012), way, [o[0], o[2]]),
      n = turned([1, 0.35 * s, 0], way);
    return [p[0], p[1], clamp(1.25 * n[2])];
  });
  return { list, eyes, head: [o[0], y] };
}

// What it does while the window is shown: comes in, sits down with its back to us, listens,
// and then looks round. t in seconds from the start of the show.
export function visit(t, from, turn_, beat, stride) {
  // It sets off gently and slows before it sits.
  const u = clamp((t - 0.6) / 4.6),
    [a, b] = [0.12, 0.3],
    walk =
      (u < a ? (u * u) / (2 * a) : u - a / 2 - (u > 1 - b ? (u - 1 + b) ** 2 / (2 * b) : 0)) /
      (1 - (a + b) / 2),
    sit = smooth(5.0, 6.1, t),
    away = smooth(5.3, 6.6, t),
    back = smooth(turn_, turn_ + 1.1, t);
  const x = from * 3.6 * (1 - walk);
  const facing = from < 0 ? 0 : PI;
  // It turns its shoulders a little too, for it is not an owl.
  const yaw = mix(facing, PI / 2, away) + 0.65 * back * (from < 0 ? -1 : 1);
  return {
    x,
    sit,
    back,
    pose: cat({
      step: (from < 0 ? 1 : -1) * x * 5.4 * 1.6,
      // By the ground covered from where it came in; a lifted paw comes down as it stops.
      walk: stride && walkPose(stride, (3.6 - abs(x)) / walkSize, 1 - smooth(4.5, 5.2, t)),
      sit,
      yaw,
      // Over its shoulder, until it looks straight at us.
      look: back * (PI - 0.65) * (from < 0 ? -1 : 1) + 0.16 * sin(0.9 * t) * away * (1 - back),
      tail: sin(1.7 * t) * 0.6 + beat,
      ears: beat,
      bob: beat,
    }),
  };
}

export const catGLSL = /* glsl */ `
uniform vec4 fur_[${bones}];
uniform vec2 girth[${bones}];
// where it stands on the glass, its size, how much of it is there
uniform vec4 stand_;
// its eyes: place, how squarely, how wide the pupil
uniform vec4 gleam[2];
uniform float lids_;
float catAt(vec2 q){
  float d=9.;
  for(int i=0;i<${bones};i++){
    vec2 a=fur_[i].xy,e=fur_[i].zw-a,w=q-a;
    float h=clamp(dot(w,e)/max(dot(e,e),1.e-5),0.,1.);
    float k=length(w-e*h)-mix(girth[i].x,girth[i].y,h);
    float m=max(.035-abs(d-k),0.)/.035;
    d=min(d,k)-m*m*.00875;
  }
  return d;
}
// Its picture at c, over the color behind it. glow is the light of the window.
vec3 pussy(vec3 col,vec2 c,float px,vec3 glow){
  vec2 q=(c-stand_.xy)/stand_.z;
  if(stand_.w<=0.||q.y<-.1||q.y>1.2||abs(q.x)>.95)return col;
  float p=px/stand_.z,d=catAt(q);
  float hair=.6*noise(q*vec2(150.,64.))+.4*noise(q*vec2(330.,120.)+7.);
  d+=.007*hair;
  float in_=smoothstep(p,-p,d)*stand_.w;
  // Light from behind runs through the ends of its fur.
  float rim=smoothstep(-.02,.001,d)*(.3+.9*hair)*smoothstep(-.05,.45,q.y);
  vec3 body=vec3(.006,.005,.009)+glow*(.85*rim*rim+.03*smoothstep(-.12,-.0,d));
  for(int i=0;i<2;i++){
    // Slits, until one of them opens for us.
    float wide_=smoothstep(.36,.66,gleam[i].w),open=gleam[i].z*lids_*mix(.4,1.,wide_);
    if(open<=.01)continue;
    vec2 e=(q-gleam[i].xy)/vec2(.04*max(.25,gleam[i].z),.04);
    float side=i==0?-1.:1.;
    e=turn(mix(.42,.2,wide_)*side)*e;
    float r=length(e),lid=open*(1.14-.35*e.x*e.x);
    float gap=min(1.-r,lid-abs(e.y)-.02);
    float f=p/.04;
    float a=atan(e.y,e.x),ray=.6*noise(vec2(a*21.,r*3.))+.4*noise(vec2(a*47.,r*5.+4.));
    vec3 iris=mix(vec3(1.5,.75,.08),vec3(.9,.16,.01),smoothstep(.3,.9,r+.16*(ray-.5)))*(.55+.95*ray);
    iris*=1.3-.75*smoothstep(.72,1.,r);
    float slit=length(vec2(e.x/max(gleam[i].w,.02),e.y/mix(.82,.62,gleam[i].w*1.6)));
    iris=mix(vec3(.002),iris,smoothstep(1.-f,1.1+f,slit*1.));
    // The lid throws a little shade.
    iris*=.45+.55*smoothstep(0.,.4,lid-e.y);
    body=mix(body,iris,smoothstep(-f,f+.03,gap));
  }
  return mix(col,body,in_);
}
`;
