// A black cat that lives in the church. It has a few bones in space and is seen as their shadow
// before the window. y is up from the floor, f the way it looks, s to its left; sitting, it is
// one unit tall.
import { clamp, mix, smooth, TAU } from '../random.js';
import { walkPose } from './vitrail-walk.js';

const { abs, cos, max, sin, PI } = Math;
export const bones = 30;
// Wrists, hocks and toes come last: sitting, they lie inside the rest and need not be drawn.
export const seated = 22;
// How large it is drawn while it walks, on the glass.
export const walkSize = 0.62;

// The joint between a and b, two bones of these lengths, bent forward (1) or back (-1).
const joint = ([ax, s, ay], [bx, , by], la, lb, way) => {
  const dx = bx - ax,
    dy = by - ay,
    d = Math.hypot(dx, dy),
    along = (d * d + la * la - lb * lb) / (2 * d),
    out = Math.sqrt(max(la * la - along * along, 0) + 0.0004) * way;
  return [ax + (dx * along - dy * out) / d, s, ay + (dy * along + dx * out) / d];
};
const at = (a, b, k) => a.map((x, i) => mix(x, b[i], k));

// step: how far it has walked; sit from 0 to 1; yaw 0 looks to the right, a quarter turn looks
// away from us; look is the turn of the head on its own. walk is the legs and trunk from the gait
// network (vitrail-walk.js); without it, as on paper, they are drawn by rule from step.
export function cat({ step = 0, walk, sit = 0, yaw = 0, look = 0, tail = 0, ears = 0, bob = 0 }) {
  const list = [],
    late = [];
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
  // Walking it prowls: the head low, the shoulders above the back.
  const hip = at([-0.3, 0, 0.455 + rear], [-0.05, 0, 0.2], k),
    mid = at([-0.03, 0, 0.44 + (front + rear) / 2], [0.03, 0, 0.36], k),
    chest = at([0.25, 0, 0.45 + front], [0.08, 0, 0.53], k),
    neck = at([0.4, 0, 0.535 + (front + nod) / 2], [0.09, 0, 0.66], k),
    head = at([0.545, 0, 0.575 + nod], [0.1, 0, 0.77 + 0.02 * bob], k);
  put(hip, mid, mix(0.122, 0.215, k), mix(0.106, 0.178, k));
  put(mid, chest, mix(0.106, 0.178, k), mix(0.138, 0.13, k));
  put(chest, neck, mix(0.134, 0.135, k), mix(0.09, 0.094, k));
  put(neck, head, mix(0.083, 0.094, k), 0.088);
  // The ball of a paw, which hangs while it is in the air.
  const toes = ([f, s, y]) => [f + 0.045 * (1 - k), s, y - (0.006 + 0.35 * max(0, y - 0.03)) * (1 - k)];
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
      down = near
        ? [0.29 + near.knee[0], 0.06 * s, 0.03 + near.knee[1]]
        : [0.24 - 0.12 * cos(a), 0.06 * s, 0.14],
      wrist = at(down, paw, k),
      elbow = at(joint([0.25, 0.06 * s, 0.4 + front], down, 0.17, 0.17, -1), [0.15, 0.07 * s, 0.24], k);
    paw[2] += s > 0 ? settle : 0;
    put(top, elbow, 0.088, mix(0.056, 0.04, k));
    put(elbow, wrist, mix(0.05, 0.036, k), mix(0.034, 0.031, k));
    late.push([wrist, paw, 0.034, 0.031], [paw, toes(paw), 0.036, 0.027]);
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
      heel = far
        ? [-0.32 + far.knee[0], 0.065 * s, 0.03 + far.knee[1]]
        : [-0.42 - 0.2 * cos(b), 0.065 * s, 0.17],
      hock = at(heel, foot, k),
      knee = at(joint([-0.31, 0.06 * s, 0.42 + rear], heel, 0.17, 0.17, 1), [-0.02, 0.17 * s, 0.14], k);
    put(
      at([-0.31, 0.06 * s, 0.42 + rear], [-0.04, 0.11 * s, 0.17], k),
      knee,
      mix(0.12, 0.15, k),
      mix(0.07, 0.12, k)
    );
    put(knee, hock, mix(0.062, 0.09, k), mix(0.035, 0.045, k));
    late.push([hock, foot, 0.035, 0.031], [foot, toes(foot), 0.036, 0.027]);
  }
  // The tail hangs low and turns up at its end when it walks, and lies round it when it sits.
  // Its tip keeps time.
  let last = at([-0.38, 0, 0.5], [-0.2, 0.04, 0.07], k);
  for (let i = 1; i <= 5; i++) {
    const u = i / 5,
      wave = 0.05 * sin(2.4 * u + 0.5 * step) + tail * 0.12 * u * u;
    const up = [
        -0.38 - 0.56 * u + 0.05 * u * u,
        wave,
        0.5 - 0.42 * u + (0.62 + 0.14 * tail) * u ** 3,
      ],
      round = [-0.2 + 0.05 * u, 0.06 + 0.62 * u, 0.055 + 0.1 * u ** 3 + (0.09 + 0.2 * Math.hypot(tail, 0.15)) * u ** 4];
    const next = at(up, round, k);
    put(last, next, mix(0.044, 0.026, (i - 1) / 5), mix(0.044, 0.026, u));
    last = next;
  }
  // The head turns about its own middle.
  const o = turned([head[0], 0, 0], yaw),
    way = yaw + look,
    y = head[2],
    // A grown cat has a small head; near us, where we look into its face, it is larger.
    small = mix(0.88, 1, k),
    skull = (f, s, up) => [f * small, s * small, y + up * small];
  const part = (a, b, ra, rb) => put(a, b, ra * small, rb * small, way, [o[0], o[2]]);
  part(skull(-0.01, 0, 0.012), skull(0.02, 0, 0.01), 0.121, 0.12);
  part(skull(0.03, 0.058, -0.036), skull(0.03, -0.058, -0.036), 0.088, 0.088);
  part(skull(0.09, 0, -0.05), skull(0.155, 0, -0.06), 0.066, 0.042);
  for (const s of [-1, 1]) {
    const flick = 0.02 * ears;
    part(skull(-0.015, 0.076 * s, 0.062), skull(-0.01, (0.142 + flick) * s, 0.236 - 0.4 * flick), 0.062, 0.004);
  }
  for (const [a, b, ra, rb] of late) put(a, b, ra, rb);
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
export function visit(t, from, turn_, beat, stride, wag = beat) {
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
    away,
    pose: cat({
      step: (from < 0 ? 1 : -1) * x * 5.4 * 1.6,
      // By the ground covered from where it came in; a lifted paw comes down as it stops.
      walk: stride && walkPose(stride, (3.6 - abs(x)) / walkSize, 1 - smooth(4.5, 5.2, t)),
      sit,
      yaw,
      // Over its shoulder, until it looks straight at us.
      // While it walks one ear and one eye are on us.
      look: back * (PI - 0.65) * (from < 0 ? -1 : 1) + 0.16 * sin(0.9 * t) * away * (1 - back) + 0.5 * (from < 0 ? -1 : 1) * (1 - away),
      tail: sin(1.7 * t) * 0.6 + wag,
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
// how many of the bones count, and which way the coat lies
uniform float many_;
uniform vec2 lay_;
// the space it takes up, fur and whiskers and all: left, right, top
uniform vec3 room_;
float catAt(vec2 q){
  float d=9.;
  for(int i=0;i<${bones};i++){
    if(float(i)>=many_)break;
    vec2 a=fur_[i].xy,e=fur_[i].zw-a,w=q-a;
    float h=clamp(dot(w,e)/max(dot(e,e),1.e-5),0.,1.);
    float k=length(w-e*h)-mix(girth[i].x,girth[i].y,h);
    float m=max(.035-abs(d-k),0.)/.035;
    d=min(d,k)-m*m*.00875;
  }
  return d;
}
// The same outline, with the roundness of the body in it: xy leans outward, up to 1 at the
// edge. ear is how deep we are in the thin skin of an ear.
float catForm(vec2 q,out vec2 lean,out float ear){
  float d=9.,all_=0.;
  lean=vec2(0.);ear=9.;
  for(int i=0;i<${bones};i++){
    if(float(i)>=many_)break;
    vec2 a=fur_[i].xy,e=fur_[i].zw-a,w=q-a;
    float h=clamp(dot(w,e)/max(dot(e,e),1.e-5),0.,1.);
    vec2 o=w-e*h;
    float r=mix(girth[i].x,girth[i].y,h),l=length(o),k=l-r;
    if(i==${seated - 2}||i==${seated - 1})ear=min(ear,k);
    else{float much=exp(-34.*k);lean+=much*o/max(max(l,r),1.e-4);all_+=much;}
    float m=max(.035-abs(d-k),0.)/.035;
    d=min(d,k)-m*m*.00875;
  }
  lean/=max(all_,1.e-9);
  return d;
}
// Hair that lies along dir_, drawn from the two nearest of sixteen fixed ways, so that it
// turns with the body and never smears. Strands finer than a pixel melt into their mean.
float strands(vec2 q,float way,float p){
  float k=way*16./tau,b=floor(k),f=smoothstep(.2,.8,k-b),sum=0.;
  for(int i=0;i<2;i++){
    float a=(b+float(i))*tau/16.;
    vec2 u=vec2(-q.x*sin(a)+q.y*cos(a),q.x*cos(a)+q.y*sin(a));
    float at=mod(b+float(i),16.)*7.3;
    u.x+=.004*sin(u.y*40.+at);
    float n=.5+(noise(u*vec2(320.,15.)+at)-.5)*.5*sat(1.5-p*300.)+.6*(noise(u*vec2(560.,38.)+at)-.5)*sat(1.5-p*800.)
      +.5*(noise(u*vec2(1500.,70.)+at)-.5)*sat(1.5-p*2100.);
    // From afar only whole locks can be seen.
    if(p>.0012)n+=.6*(noise(u*vec2(105.,9.)+at)-.5)*smoothstep(.0012,.003,p)*sat(1.6-p*75.);
    if(p<.0006)n+=.5*(noise(u*vec2(4200.,130.)+at)-.5)*sat(1.5-p*2600.);
    sum+=(i==0?1.-f:f)*n;
  }
  return sat(sum);
}
// Where the coat ends: hairs that all grow out of the outline, each to its own length and point.
// d is the distance to the skin, long_ the length of the longest; negative inside.
float coat(vec2 q,float way,float d,float long_,float p){
  if(abs(d)>long_*1.2+p*2.)return d;
  float k=way*16./tau,b=floor(k),f=smoothstep(.1,.9,k-b),e=9.;
  for(int i=0;i<2;i++){
    float a=(b+float(i))*tau/16.,at=mod(b+float(i),16.)*7.3,much=sqrt(i==0?1.-f:f);
    float x=-q.x*sin(a)+q.y*cos(a)+.05*long_*sin(d*90.+at);
    // Locks first, then single hairs, which the locks carry with them.
    float c=x*64.+at,lock_=1.-abs(fract(c)*2.-1.),keep=.45+.55*hash21(vec2(floor(c),at));
    float lift=long_*much*.5*keep*lock_;
    for(int j=0;j<3;j++){
      float many=j==0?210.:j==1?430.:900.,foot=many*p;
      c=x*many+at*float(j+2);
      float h=hash21(vec2(floor(c),at+float(j))),point=1.-abs(fract(c)*2.-1.);
      float own=long_*much*(j==0?.55:j==1?.6:.42)*(.2+.8*h*h);
      float seen=smoothstep(.8,.25,foot);
      e=min(e,(d-lift-own*mix(.35,point,seen))/(1.+2.*own*many*seen));
    }
  }
  return e;
}
// Its picture at c, ready to lie over the color behind it: light in rgb, cover in a.
// glow is the light of the window.
vec4 pussy(vec2 c,float px,vec3 glow){
  vec2 q=(c-stand_.xy)/stand_.z;
  if(stand_.w<=0.||q.y<-.1||q.y>room_.z||q.x<room_.x||q.x>room_.y)return vec4(0.);
  float p=px/stand_.z,ear;
  vec2 lean;
  float d=catForm(q,lean,ear);
  // The middle of its face, once that is turned to us.
  vec2 mid=.5*(gleam[0].xy+gleam[1].xy),m=q-mid;
  float face=smoothstep(.35,.95,min(gleam[0].z,gleam[1].z)),wild=0.;
  m.x/=max(.2,abs(gleam[0].x-gleam[1].x)/.124);
  if(face>0.&&abs(m.x)<.3&&abs(m.y+.09)<.13){
    // Whiskers, bent down by their own weight, bright where the window is behind them.
    float side=abs(m.x);
    for(int i=0;i<4;i++){
      float n=float(i),t=(side-.03)/(.215-.02*n+.012*sin(n*5.+sign(m.x)));
      if(t<0.||t>1.)continue;
      float y=-.066-.013*n+t*(.05-.031*n)-t*t*(.035+.008*n)+.004*sin(t*5.+n*2.+sign(m.x));
      float thin=mix(.0009,.00025,t);
      wild=max(wild,smoothstep(thin+p,max(0.,thin-p),abs(m.y-y))*min(1.,thin/p)*smoothstep(0.,.12,t)*(.75-.45*t));
    }
    wild*=face;
  }
  if(d>.05)return vec4((glow*.9+.12)*wild,wild*.8);
  float out_=atan(lean.y,lean.x);
  // On the back and the flanks the coat hangs down, at the edge it stands away.
  float away=dot(lean,lean);
  vec2 lie=normalize(lean*mix(.45,.95,away*away)+lay_+vec2(1.e-4,0.));
  if(face>0.)lie=mix(lie,normalize(m+vec2(1.e-4,.056-1.9*max(0.,length(m)-.06))),face*smoothstep(.2,.11,length(m)));
  float hair=strands(q,atan(lie.y,lie.x),p);
  float tuft=noise(q*vec2(46.,38.)+3.);
  float distant=1.-smoothstep(.7,1.8,stand_.z);
  float fringe=(.007+.014*tuft+.001*distant)*smoothstep(-.02,.2,q.y);
  if(ear<d+.004)fringe*=.35;
  float edge=d-fringe*(2.4*(hair-.42)),cut=edge;
  if(distant<1.){
    cut=mix(coat(q,atan(lie.y,lie.x),d+.002,fringe*1.7,p),edge,distant*distant);
    edge=mix(d-fringe*(.25+.5*hair),edge,distant);
  }
  float in_=smoothstep(p*.8+.0002,-p*.8-.0002,cut)*stand_.w;
  if(in_<=0.)return vec4((glow*.9+.12)*wild,wild*.8);
  // Form: round where the body is round, with the pads of the muzzle and the ridge of the nose.
  vec2 bump=lean;
  if(face>0.){
    vec2 pad=vec2(abs(m.x)-.024,m.y+.082);
    bump+=face*sign(vec2(m.x,1.))*pad*22.*exp(-dot(pad,pad)*1500.);
    bump.x+=face*m.x*34.*exp(-m.x*m.x*2600.)*smoothstep(-.075,-.04,m.y)*smoothstep(.09,.02,m.y);
    // The brow stands over the eyes.
    vec2 brow=vec2(abs(m.x)-.058,m.y-.052-.25*(abs(m.x)-.058));
    bump.y+=face*brow.y*30.*exp(-dot(brow*vec2(.7,1.7),brow*vec2(.7,1.7))*1400.);
  }
  float round_=min(1.,dot(bump,bump));
  vec3 up=vec3(bump,sqrt(1.-round_*.98));up=normalize(up);
  vec2 sun=normalize(vec2(0.,.12)-c+1.e-4);
  // Before the window it comes from all round, away from it from one side.
  float toward=mix(.8,.5+.5*dot(normalize(bump+1.e-4),sun),smoothstep(.35,1.15,length(c)));
  float sheen=.25+1.5*hair*hair;
  // Light from behind runs through the ends of its fur and grazes whatever turns away from us.
  float tips=smoothstep(-.016,.004,edge),graze=pow(round_,8.);
  vec3 body=vec3(.0045,.004,.007)*(.5+hair);
  body+=glow*(1.15*tips*tips*(.25+1.1*hair)*(.03+1.1*toward*toward*toward)*mix(1.,.8,distant)+mix(.16,.22,distant)*graze*sheen*toward*toward);
  // The tall windows give it two cold flanks, the lit floor a warm chin and chest.
  float cold=pow(sat(dot(up,normalize(vec3(.8*sign(up.x),.28,.38)))),2.);
  body+=mix(vec3(.05,.09,.22),dye[1]*.12,.3)*cold*sheen*mix(.1,.17,distant)*smoothstep(-.03,.3,q.y);
  body+=glow*mix(.022,.028,distant)*sat(up.z*.55-up.y*.75)*sheen;
  if(ear<.002){
    // Thin skin: the window shines red through the ears, veins and all.
    float thin=smoothstep(.0,-.014,ear)*smoothstep(-.075,-.03,ear)*smoothstep(mid.y+.06,mid.y+.11,q.y);
    float vein=noise(q*vec2(120.,60.)+2.);
    body+=(glow*.13+vec3(.03,.003,.002))*thin*(.5+.6*vein)*mix(.5,1.,hair)*(.4+.6*face);
  }
  if(face>0.){
    // The nose: damp leather, and the seam under it.
    vec2 n=m-vec2(0.,-.061);
    float nose=max(abs(n.x)-.0125*sat(.62+n.y*60.),abs(n.y)-.0075);
    float on=face*smoothstep(p+.0012,-p-.0012,nose);
    body=mix(body,vec3(.011,.006,.007)+(glow*.05+.012)*smoothstep(-.002,.006,n.y)*smoothstep(.0,.006,abs(n.x)),on);
    float seam=min(abs(n.x)+9.*step(0.,n.y)+9.*step(n.y,-.021),abs(n.y+.019+.45*abs(n.x)+4.*n.x*n.x)+9.*step(.034,abs(n.x)));
    body*=1.-.45*face*smoothstep(.0018+p,.0006,seam);
  }
  for(int i=0;i<2;i++){
    // Slits, until one of them opens for us.
    float wide_=smoothstep(.15,.52,gleam[i].w),open=gleam[i].z*lids_*mix(.78,1.,wide_);
    if(open<=.01)continue;
    vec2 e=(q-gleam[i].xy)/vec2(.04*max(.25,gleam[i].z),.04);
    if(dot(e,e)>6.)continue;
    float side=i==0?-1.:1.,f=p/.04;
    // The slit stands nearly upright, whatever the slant of the lids.
    vec2 up_=turn(.13*side)*e;
    e=turn(mix(.46,.38,wide_)*side)*e;
    // out from the nose; the inner corner runs down into a tear duct.
    float ox=-side*e.x,u=ox/mix(1.26,1.32,wide_);
    float y=e.y+.2*sq(smoothstep(.35,1.25,-ox));
    float bow=pow(max(0.,1.-u*u),mix(.8,.6,wide_));
    float top=open*mix(.56,.61,wide_)*bow*(1.+.14*ox),low=open*mix(.6,.77,wide_)*bow;
    float gap=min(top-y,y+low);
    if(abs(u)>1.)gap=-length(vec2((abs(u)-1.)*3.5,y));
    // Bare black skin round it, wet at the edge, then a ring of short pale hair.
    float skin=smoothstep(-.2-f,-.1,gap);
    body=mix(body,body*2.1+glow*.022*hair,smoothstep(-.62,-.24,gap)*(1.-skin)*open);
    body=mix(body,vec3(.0025),skin*min(1.,open*1.4));
    body+=(glow*.3+.05)*bell((gap+.045)*(30./(1.+f*20.)))*smoothstep(-1.,.5,-y)*smoothstep(1.,.75,abs(u))*.5*open;
    float r=length(e*vec2(1.,.97));
    vec2 way=e/max(r,.001);
    float ray=.55*noise(way*8.+vec2(r*1.1,3.))+.45*mix(.5,noise(way*23.+vec2(2.,r*2.6)),sat(1.4-f*14.));
    // Old gold round the pupil, copper at the rim, and crypts between the fibers.
    float ring=r+.2*(ray-.5);
    vec3 iris=mix(vec3(1.35,.78,.12),vec3(.95,.3,.015),smoothstep(.35,.75,ring));
    iris=mix(iris,vec3(.3,.045,.005),smoothstep(.76,1.,ring));
    iris*=.3+1.25*ray*ray*1.5;
    iris*=1.-.45*bell((ring-.6)*9.);
    iris=mix(iris,vec3(.012,.004,.004),smoothstep(.93,1.08,r));
    vec2 pw=vec2(max(gleam[i].w,.02),mix(.44,.6,wide_));
    float a_=abs(up_.x)/pw.x,b_=up_.y/pw.y,slit=mix(.5*(a_+sqrt(a_*a_+4.*b_*b_)),length(vec2(a_,b_)),wide_);
    iris=mix(vec3(.0015),iris,smoothstep(1.-f,1.08+f*2.,slit));
    // A ball, in the shade of its lid, with the damp light of the room on it.
    iris*=mix(.16,1.,smoothstep(-.02,.42,top-y))*(1.08-.35*r*r);
    vec2 g=e-vec2(-.42,.46);
    iris+=vec3(.75,.8,.95)*.55*smoothstep(.15+f,.09,length(g*vec2(1.5,1.)))*(1.-sat(wide_*2.5));
    iris+=glow*.12*bell((r-.84)*8.)*smoothstep(-.35,-.9,e.y);
    body=mix(body,iris,smoothstep(-f-.01,f+.02,gap));
  }
  body=mix(body,glow*.9+.12,wild*.75);
  return vec4(body*in_,in_)+vec4((glow*.9+.12)*wild,wild*.8)*(1.-in_);
}
`;
