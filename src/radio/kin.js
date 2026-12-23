import * as T from 'three';
import { batch, sheet } from './stage.js';
import { uniform } from '../world.js';
import { TAU, clamp, mix } from '../random.js';

// Unit block with one bevel. position = corner signs, normal = outward.
export function block() {
  const g = new T.BoxGeometry(1, 1, 1, 3, 3, 3);
  const { position, normal } = g.attributes;
  const v = new T.Vector3();
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i);
    position.setXYZ(i, Math.sign(v.x), Math.sign(v.y), Math.sign(v.z));
    v.set(...v.toArray().map((x) => (Math.abs(x) > 0.4 ? Math.sign(x) : 0))).normalize();
    normal.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}

// What the keys are for. They leave the strand and become a fish, then a
// reptile, then a bird, and one day somebody who sits down and plays them. It
// is one animal all the way: the same keys are the rays of its fins, the sail
// on its back, the feathers of its wings and its fingers, as the same bones
// were. Between two of them it folds its keys like the scales of a cone.
const { sin, cos, max } = Math;
const smooth = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));

// Nine stations from the nose to the tail: x forward, y up, half height, half width.
export const bodies = [
  // A fish with veils for fins.
  [
    [1.16, -0.03, 0.015, 0.02],
    [1.03, -0.01, 0.12, 0.08],
    [0.8, 0.02, 0.27, 0.16],
    [0.46, 0.05, 0.38, 0.21],
    [0.06, 0.04, 0.37, 0.2],
    [-0.32, 0.01, 0.27, 0.14],
    [-0.62, 0, 0.16, 0.08],
    [-0.84, 0, 0.1, 0.045],
    [-0.94, 0, 0.1, 0.02],
  ],
  // The first of the great reptiles, with a sail on its back.
  [
    [1.62, 0.1, 0.05, 0.05],
    [1.46, 0.14, 0.15, 0.11],
    [1.18, 0.21, 0.21, 0.16],
    [0.94, 0.16, 0.16, 0.14],
    [0.55, 0.08, 0.27, 0.23],
    [-0.02, 0.04, 0.31, 0.27],
    [-0.62, 0.04, 0.22, 0.19],
    [-1.25, -0.06, 0.09, 0.08],
    [-2.15, -0.12, 0.015, 0.015],
  ],
  // A crane.
  [
    [1.78, 0.18, 0.008, 0.01],
    [1.42, 0.2, 0.032, 0.03],
    [1.28, 0.21, 0.075, 0.062],
    [0.98, 0.14, 0.05, 0.045],
    [0.5, 0.05, 0.12, 0.1],
    [0.05, -0.02, 0.21, 0.18],
    [-0.36, 0, 0.14, 0.13],
    [-0.62, 0.03, 0.07, 0.07],
    [-0.76, 0.04, 0.03, 0.04],
  ],
  // An ape in a tailcoat, upright. Its head is made apart.
  [
    [0.14, 1.2, 0.02, 0.02],
    [0.12, 1.14, 0.12, 0.12],
    [0.06, 1.02, 0.14, 0.15],
    [0.02, 0.84, 0.14, 0.17],
    [-0.02, 0.6, 0.21, 0.4],
    [-0.02, 0.2, 0.26, 0.36],
    [-0.04, -0.25, 0.28, 0.36],
    [-0.04, -0.62, 0.24, 0.32],
    [0, -0.82, 0.02, 0.02],
  ],
];
export const names = ['fish', 'beast', 'bird', 'ape'];
// What happens in a visit, and when: each form with the second it begins.
export const visits = {
  // The long way from the water into the air.
  climb: { fish: 0, beast: 8, bird: 15.4, away: 21.4, end: 25.6 },
  // The bird comes back, and is not one for long.
  recital: { bird: 0, ape: 5, end: 22 },
  // All of it in one go.
  whole: { fish: 0, beast: 4.6, bird: 8.8, ape: 12.8, end: 27.4 },
};
const change = 2.4;

// How much it is of each form at a time, and how far a change has come.
export function formAt(visit, t) {
  const comes = names.map((name, i) => [visit[name], i]).filter(([at]) => at !== undefined);
  const n = Math.max(
    0,
    comes.findLastIndex(([at]) => t >= at),
  );
  const [start, now] = comes[n],
    weight = [0, 0, 0, 0];
  const turn = start > 0 && t < start + change ? (t - start) / change : 0;
  const k = turn ? smooth((turn - 0.28) / 0.44) : 1;
  weight[now] = k;
  if (k < 1) weight[comes[n - 1][1]] = 1 - k;
  return { weight, change: turn };
}

// What is asked of the four forms, in the shares they have now.
export const blend = (weight, of) => weight.reduce((sum, f, k) => sum + (f && f * of(k)), 0);

// Two arms and two legs of each of them: shoulder, elbow, hand, with a radius.
// The hands of the ape strike by turns.
export function limbs(form, phase, strike) {
  const out = [];
  for (const back of [0, 1])
    for (const s of [1, -1]) {
      if (form === 'fish') {
        const x = back ? -0.2 : 0.42;
        out.push(
          [x, -0.05, s * 0.05, 0.01],
          [x - 0.05, -0.08, s * 0.06, 0.01],
          [x - 0.1, -0.1, s * 0.06, 0.01],
        );
      } else if (form === 'beast') {
        // It walks: one leg and the one across from it at a time.
        const p = phase + (s > 0 ? 0 : Math.PI) + back * Math.PI * 0.9;
        const swing = 0.17 * sin(p),
          lift = 0.13 * max(0, cos(p));
        const x = back ? -0.52 : 0.6;
        out.push(
          [x, -0.02, s * 0.17, back ? 0.17 : 0.145],
          [x - (back ? -0.08 : 0.1) + 0.5 * swing, -0.16 + 0.5 * lift, s * 0.47, back ? 0.115 : 0.1],
          [x + 0.08 + swing, -0.56 + lift, s * 0.46, 0.062],
        );
      } else if (form === 'bird') {
        const flap = phase * 1.5,
          up = 0.12 + 0.52 * sin(flap),
          late = 0.05 + 0.66 * sin(flap - 0.95);
        if (back)
          out.push(
            [-0.3, -0.08, s * 0.07, 0.05],
            [-0.7, -0.09, s * 0.07, 0.02],
            [-1.22, -0.06, s * 0.06, 0.014],
          );
        else {
          const w = [0.5, 0.1 + 0.72 * sin(up), s * (0.1 + 0.72 * cos(up))];
          out.push([0.3, 0.08, s * 0.1, 0.05], [...w, 0.03]);
          out.push([w[0] - 0.16, w[1] + 0.62 * sin(late), w[2] + s * 0.62 * cos(late), 0.012]);
        }
      } else if (back)
        out.push([0, -0.55, s * 0.2, 0.17], [0.42, -0.52, s * 0.28, 0.13], [0.46, -1.1, s * 0.27, 0.08]);
      else {
        const { env, reach } = strike[s > 0 ? 0 : 1];
        const hand = [1.12, 0.4 - 0.22 * env, s * 0.36 + 0.2 * reach];
        out.push(
          [0, 0.6, s * 0.36, 0.15],
          [0.42, 0.2 - 0.05 * env, s * 0.66 + 0.1 * reach, 0.115],
          [...hand, 0.07],
        );
      }
    }
  return out;
}

// The head of the ape, from round pieces: middle, radii, and what it is.
// 0 fur, 1 bare skin, 2 the white of an eye, 3 black, 4 the tie, 5 a lid.
const head = [
  [[0, 0.06, 0], [0.3, 0.33, 0.31], 0],
  [[0.12, 0.045, 0.095], [0.2, 0.18, 0.15], 1],
  [[0.12, 0.045, -0.095], [0.2, 0.18, 0.15], 1],
  [[0.22, -0.13, 0], [0.19, 0.135, 0.2], 1],
];
for (const s of [-1, 1])
  head.push(
    [[-0.03, 0.06, s * 0.36], [0.05, 0.14, 0.13], 0],
    [[0, 0.055, s * 0.365], [0.035, 0.095, 0.085], 1],
    [[0.265, 0.06, s * 0.1], [0.06, 0.07, 0.062], 2],
    [[0.305, 0.055, s * 0.092], [0.03, 0.04, 0.036], 3],
    [[0.268, 0.06, s * 0.1], [0.064, 0.075, 0.067], 5],
    [[0.402, -0.075, s * 0.035], [0.012, 0.013, 0.017], 3],
    [[0.27, -0.45, s * 0.085], [0.045, 0.062, 0.085], 4],
  );
head.push([[0.392, -0.165, 0], [0.03, 0.013, 0.1], 3], [[0.29, -0.45, 0], [0.045, 0.035, 0.03], 4]);

const animal = /* glsl */ `
  uniform vec4 stations[9],creature;
  uniform mat4 stand;
  uniform vec4 guest; // how much of it is there, the ape, how far a change is, the mouth
  uniform vec4 bones[12];
  // creature: fish, reptile, bird, how fast it moves its limbs.
  vec4 body(float t){
    float k=clamp(t,0.,1.)*8.;
    int i=int(min(k,7.));
    float f=k-float(i);
    vec4 a=stations[max(i-1,0)],b=stations[i],c=stations[i+1],d=stations[min(i+2,8)];
    vec4 q=.5*(2.*b+(c-a)*f+(2.*a-5.*b+4.*c-d)*f*f+(3.*b-a-3.*c+d)*f*f*f);
    q.zw=max(q.zw,vec2(.004));
    return q;
  }
  // Coat, shirt, fur.
  const vec3 COAT=vec3(.018,.016,.024);
  vec3 furOf(){return mix(vec3(.16,.075,.035),dye[1]*.3,.35);}
  vec3 bareOf(){return mix(vec3(.95,.66,.46),dye[2],.12);}
  // The whole animal bends as it swims, walks and flies.
  vec3 sway(vec3 q){
    float back=sat(.55-.5*q.x);
    q.z+=(creature.x*.2+creature.y*.09)*back*back*sin(3.*q.x+creature.w)*1.3;
    q.y+=creature.y*.03*sin(2.*creature.w+q.x)+creature.z*.06*sin(creature.w*1.6-.6);
    return q;
  }
`;

export function kindred(w, airGLSL) {
  const u = w.uniforms;
  u.stations = uniform(Array.from({ length: 9 }, () => new T.Vector4()));
  u.creature = uniform(new T.Vector4(1, 0, 0, 0));
  u.guest = uniform(new T.Vector4());
  u.bones = uniform(Array.from({ length: 12 }, () => new T.Vector4()));
  u.nod = uniform(new T.Matrix4());
  u.parts = uniform(
    head.flatMap(([at, size, kind]) => [new T.Vector4(...at, kind), new T.Vector4(...size, 0)]),
  );
  u.stand = uniform(new T.Matrix4());
  const vary = 'varying vec3 face;varying vec4 lie;varying vec4 hue;';
  const code = animal + airGLSL + vary;

  // Flesh.
  sheet(
    w,
    1,
    150,
    48,
    /* glsl */ `
    float t=st.x,a=st.y*tau;
    vec4 b=body(t),b2=body(t+.008);
    // Rounder ends, a keel on the fish, a flat belly on the others.
    vec2 round_=vec2(cos(a),sin(a));
    vec2 q=vec2(b.w*round_.x,b.z*round_.y);
    vec3 slope=vec3(b2.xy-b.xy,0.);
    vec3 fwd=normalize(slope+vec3(-1e-4,0.,0.)),up=normalize(vec3(-fwd.y,fwd.x,0.))*-1.;
    vec3 body_=vec3(b.xy,0.)+up*q.y+vec3(0.,0.,q.x);
    face=normalize(up*round_.y/max(b.z,.02)+vec3(0.,0.,round_.x)/max(b.w,.02)-fwd*(b2.z-b.z)/max(length(slope),.002)/max(b.z,.05)*.6);
    lie=vec4(t,st.y,q.y/b.z,b.z);
    float here=smoothstep(.25,.75,guest.x);
    p=sway(body_);
    alpha=here;
    p=(stand*vec4(p,1.)).xyz;
    face=normalize(mat3(stand)*face);
    if(guest.x<=0.)p=vec3(0.,-999.,0.);
  `,
    {
      order: 3,
      code,
      fragmentCode: code,
      fragment: /* glsl */ `
    // It grows from the ribs outwards: thin places close last.
    vec4 cloud=fieldAt(neuralA,field1,16,vec2(lie.x*9.,lie.y*6.)+salt);
    if(alpha*1.5<.35+.5*fract(lie.x*13.)+.18*cloud.x+.2*abs(lie.z))discard;
    vec3 v=normalize(cameraPosition-at),n=normalize(face);
    if(dot(n,v)<0.)n=-n;
    float round_=lie.y*tau;
    // Scales, hide and feathers are one tiling, longer and longer.
    vec2 grid=vec2(lie.x*mix(mix(30.,42.,creature.y),20.,creature.z),lie.y*mix(26.,20.,creature.z));
    float row=floor(grid.x);
    vec2 cell_=vec2(fract(grid.x),fract(grid.y+.5*mod(row,2.))-.5);
    float lip=length(vec2(cell_.x*mix(1.,.8,creature.z),cell_.y*1.7));
    float rim=smoothstep(.09,.0,abs(lip-.82))*step(cell_.x,1.);
    float quill=creature.z*smoothstep(.08,.02,abs(cell_.y))*(1.-cell_.x);
    vec3 along_=normalize(mat3(stand)*vec3(1.,0.,0.));
    n=normalize(n+along_*(1.-guest.y)*(cell_.x-.5)*.5*(1.-smoothstep(.2,.8,fwidth(grid.x))));
    float back=sat(.5+.5*lie.z),nv=sat(dot(n,v));
    vec3 skin=mix(mix(dye[2],vec3(1.,.93,.82),.55),mix(dye[0],dye[1],.35),smoothstep(.25,.8,back+.12*cloud.y));
    skin=mix(skin,dye[0]*1.1,.5*smoothstep(.2,.7,cloud.z)*creature.x);
    float stripe=smoothstep(.1,.6,sin(lie.x*46.+2.*cloud.x))*smoothstep(.45,.8,back);
    skin=mix(skin,dye[1]*.5,.75*stripe*creature.y);
    // A crane is white, with a black neck and a red crown.
    vec3 plume=mix(vec3(.95,.9,.82),vec3(.03,.025,.035),smoothstep(.27,.32,lie.x)*smoothstep(.5,.42,lie.x+.1*lie.z));
    plume=mix(plume,vec3(.9,.05,.04),smoothstep(.45,.7,lie.z)*smoothstep(.17,.2,lie.x)*smoothstep(.29,.26,lie.x));
    plume=mix(plume,vec3(.75,.45,.12),smoothstep(.17,.14,lie.x));
    skin=mix(skin,plume,creature.z);
    // A tailcoat over a white shirt.
    float shirt=smoothstep(-.35,-.5,lie.z+.9*smoothstep(.45,.75,lie.x));
    skin=mix(skin,mix(COAT,vec3(.95,.92,.86),shirt),guest.y);
    float plain=1.-guest.y;
    vec3 l1=normalize(vec3(-.35,.85,.35));
    vec3 c=skin*(air(n,.4)*1.7+.9*sat(dot(n,l1)*.75+.25)*vec3(1.,.95,.88)+.05);
    c*=1.-.45*rim*plain;
    c+=skin*quill*.25*plain;
    // Fish are wet and turn colour; feathers are matt.
    vec3 film=.5+.5*cos(tau*(vec3(0.,.33,.67)+1.6*nv+.3*lie.x));
    c+=film*(.1*plain+.3*creature.x)*pow(1.-nv,2.);
    c+=air(reflect(-v,n),.05)*(.1+.6*pow(1.-nv,3.))*(1.-.6*creature.z);
    c+=vec3(1.)*pow(sat(dot(n,normalize(v+l1))),70.)*(.7-.5*creature.z);
    c+=mix(dye[0],dye[2],.5)*.35*pow(1.-nv,3.)*(1.+punch.x);
    // Light goes through it where it is thin, and with each beat.
    c+=dye[2]*.14*punch.x*exp(-sq((lie.x-.45)*7.));
    // The mouth.
    float gape=smoothstep(.05,.0,abs(lie.z+.22-.5*lie.x*creature.y))*smoothstep(.2,.17,lie.x)*creature.y;
    c*=1.-.8*gape;
    if(guest.y<.5){
    // The eye.
    float at_=creature.x*.15+creature.y*.2+creature.z*.235;
    vec2 e=vec2((lie.x-at_)*mix(1.,.9,creature.z)*4.2,(lie.z-.28)*lie.w*2.);
    float r=length(e)/mix(mix(.085,.055,creature.y),.055,creature.z);
    vec3 eye=mix(vec3(.004),mix(vec3(1.,.7,.2),dye[2],.3)*1.3,smoothstep(.5,.62,r));
    eye+=vec3(1.4)*smoothstep(.3,.1,length(e/.08-vec2(-.25,.3)));
    c=mix(c,eye,smoothstep(1.05,.92,r));
    c*=1.-.6*bell(5.*(r-1.1));
    }
    gl_FragColor=vec4(c,1.);
  `,
    },
  );

  // Arms and legs. They are there in all of them, if only as a trace.
  sheet(
    w,
    4,
    28,
    18,
    /* glsl */ `
    int i=int(id)*3;
    vec4 a=bones[i],b=bones[i+1],c=bones[i+2];
    float t=st.x*1.04,k=min(t,1.);
    // A curve through all three.
    vec3 m=2.*b.xyz-.5*(a.xyz+c.xyz);
    vec3 mid=mix(mix(a.xyz,m,k),mix(m,c.xyz,k),k),way=normalize(mix(m-a.xyz,c.xyz-m,k)+vec3(1e-4));
    float r=k<.5?mix(a.w,b.w,k*2.):mix(b.w,c.w,k*2.-1.);
    // Calf and forearm, and the round palm of the ape.
    r*=1.+.22*bell((k-.24)*6.)+.16*bell((k-.66)*8.);
    r=mix(r,.082,guest.y*step(id,1.5)*smoothstep(.88,.93,k));
    r*=sqrt(max(0.,1.-sq(max(0.,t-.97)/.07)));
    vec3 x=normalize(cross(way,vec3(.31,.2,.93))),y=cross(way,x);
    float g=st.y*tau;
    face=cos(g)*x+sin(g)*y;
    p=sway(mid+face*r);
    face=normalize(mat3(stand)*face);
    p=(stand*vec4(p,1.)).xyz;
    lie=vec4(t,st.y,step(1.5,id),0.);
    if(guest.x<=.3||creature.x>.98)p=vec3(0.,-999.,0.);
  `,
    {
      order: 3,
      code,
      fragmentCode: code,
      fragment: /* glsl */ `
    if(guest.x*1.5<.5+.5*lie.x)discard;
    vec3 v=normalize(cameraPosition-at),n=normalize(face);
    if(dot(n,v)<0.)n=-n;
    float nv=sat(dot(n,v));
    vec3 hide=mix(mix(dye[2],vec3(1.,.93,.82),.45),mix(dye[0],dye[1],.4),smoothstep(-.5,.7,n.y));
    vec2 cell_=fract(vec2(lie.x*13.,lie.y*11.+.5*mod(floor(lie.x*13.),2.)))-.5;
    hide*=1.-.35*smoothstep(.36,.5,length(cell_))*creature.y;
    vec3 leg=mix(vec3(.93,.88,.8),vec3(.08,.06,.07),lie.z*smoothstep(.2,.4,lie.x));
    vec3 sleeve=mix(COAT,vec3(.95,.92,.86),smoothstep(.78,.79,lie.x)*(1.-lie.z));
    sleeve=mix(sleeve,bareOf(),smoothstep(.86,.87,lie.x)*(1.-lie.z));
    vec3 skin=hide*(creature.x+creature.y)+leg*creature.z+sleeve*guest.y;
    vec3 l1=normalize(vec3(-.35,.85,.35));
    vec3 c=skin*(air(n,.4)*1.7+.9*sat(dot(n,l1)*.75+.25)*vec3(1.,.95,.88)+.05);
    c+=air(reflect(-v,n),.05)*(.05+.5*pow(1.-nv,3.));
    c+=mix(dye[0],dye[2],.5)*.3*pow(1.-nv,3.)*(1.+punch.x);
    c+=pow(sat(dot(n,normalize(v+l1))),60.)*.35*(1.-creature.z);
    gl_FragColor=vec4(c,1.);
  `,
    },
  );
  batch(
    w,
    new T.SphereGeometry(1, 28, 20),
    head.length,
    /* glsl */ `
    int i=int(id)*2;
    vec4 a=parts[i],b=parts[i+1];
    float kind=a.w,up=smoothstep(.35,.95,guest.y);
    vec3 r=b.xyz,c=a.xyz;
    if(id>float(${head.length - 2})-.5&&kind>2.5&&kind<3.5)r.y+=.05*guest.w;
    // The lids close from above.
    vec3 q=position;
    if(kind>4.5)q.y=mix(1.,q.y,nod[3].w);
    if(kind>3.5&&kind<4.5){
      // A bow is thin in the middle, and it does not nod.
      r.y*=.55+.6*abs(q.z*sign(c.z)+1.)*.5;
      p=vec3(.14,1.16,0.)+c+q*r;
    }else p=vec3(.14,1.16,0.)+mat3(nod)*(c+q*r);
    p=mix(vec3(.05,1.,0.),p,up);
    face=normalize(mat3(stand)*mat3(nod)*(normal/r));
    p=(stand*vec4(p,1.)).xyz;
    lie=vec4(position,kind);
    if(guest.y<.02||guest.x<.3||(kind>4.5&&nod[3].w<.04))p=vec3(0.,-999.,0.);
  `,
    {
      order: 3,
      code: 'uniform mat4 nod;uniform vec4 parts[' + 2 * head.length + '];' + code,
      fragmentCode: code,
      fragment: /* glsl */ `
    if(guest.x*1.4<.5+.4*fract(lie.y*7.))discard;
    vec3 v=normalize(cameraPosition-at),n=normalize(face);
    if(dot(n,v)<0.)n=-n;
    float nv=sat(dot(n,v)),kind=lie.w;
    vec3 fur=furOf()*(.8+.4*noise(vec2(atan(lie.z,lie.x)*26.,lie.y*5.)));
    vec3 skin=kind<.5?fur:kind<1.5?bareOf():kind<2.5?vec3(1.):kind<3.5?vec3(.01):kind<4.5?mix(dye[0],vec3(1.),.1):bareOf()*.86;
    vec3 l1=normalize(vec3(-.35,.85,.35));
    vec3 c=skin*(air(n,.4)*1.7+.95*sat(dot(n,l1)*.7+.3)*vec3(1.,.95,.88)+.07);
    c+=air(reflect(-v,n),.05)*(.05+.5*pow(1.-nv,3.));
    c+=mix(dye[0],dye[2],.5)*(kind<.5?.5:.2)*pow(1.-nv,3.)*(1.+punch.x);
    c+=pow(sat(dot(n,normalize(v+l1))),kind>1.5?90.:24.)*(kind>1.5&&kind<3.5?1.4:.12);
    gl_FragColor=vec4(c,1.);
  `,
    },
  );

  // Keys. 0..119 the limbs, sixty to a side, 120..149 the tail, 150..185 the
  // back. A key keeps its place in the scale, so every fin, sail and wing is a
  // stretch of keyboard.
  batch(
    w,
    block(),
    186,
    /* glsl */ `
    Key fish,beast,bird,ape,shut;
    float s=id<60.?1.:-1.,flap=creature.w*1.5,n,wide=.4;
    if(id<120.){
      n=mod(id,60.);
      // Two veils at the breast, and two below the belly.
      float j=n<34.?n/33.:(n-34.)/25.,upper=step(n,33.5);
      float a=mix(mix(.75,1.75,j),mix(-.45,1.05,j),upper)+.16*sin(creature.w*.9+j);
      fish.root=mix(vec3(-.12-.36*j,-.3+.16*j,s*.05),vec3(.5-.1*j,-.1-.07*j,s*.17),upper);
      fish.way=vec3(-cos(a),-sin(a),s*mix(.16,.62,upper));
      fish.size=vec3(mix(.72-.3*j,.5+.42*sin(pi*(.2+.7*j)),upper),.012,mix(.042,.04,upper));
      fish.top=vec3(.2,.3,s);
      // Five toes on each foot, and the rest are the other half of the sail.
      float back=step(30.,n),k=mod(n,30.),toe=step(k,4.5);
      vec4 foot=bones[int(back*2.+(s>0.?0.:1.))*3+2];
      float lift=sat((foot.y+.56)*7.),j2=(k-5.+25.*back)/49.;
      vec4 b2=body(mix(.4,.79,j2));
      beast.root=vec3(b2.x,b2.y+b2.z*.8,s*.012);beast.way=vec3(mix(.42,-.42,j2),1.,0.);
      beast.size=vec3(.22+.78*pow(sin(pi*mix(.06,.94,j2)),.8),.014,.06);beast.top=vec3(0.,0.,1.);
      if(toe>.5){beast.root=foot.xyz+vec3(0.,-.02,(k-2.)*.022);beast.way=vec3(1.,-.12-.7*lift,(k-2.)*.3);beast.size=vec3(.25,.036,.05);beast.top=vec3(0.,1.,0.);}
      if(toe>.5&&back<.5){
        // Fingers, each with an ear for its own voice.
        float tap=beat(int(mod(k*2.+(s>0.?0.:5.),12.)));
        ape.root=foot.xyz+vec3(.02,0.,(k-2.)*.034);ape.way=vec3(1.,-.25-.7*tap,(k-2.)*.2);
        ape.size=vec3(k<.5||k>3.5?.2:.25,.04,.042);ape.top=vec3(0.,1.,0.);
      }
      // Wings: an arm with a wrist. Long feathers from its edge, two rows of
      // shorter ones over their roots.
      float row=n<28.?0.:n<46.?1.:2.,arm=row<.5?n/27.:row<1.5?(n-28.)/17.:(n-46.)/13.;
      float up=.12+.52*sin(flap),late=.05+.66*sin(flap-.95);
      vec3 shoulder=vec3(.3,.1,s*.1),wrist=shoulder+vec3(.2,.72*sin(up),s*.72*cos(up)),tip=wrist+vec3(-.16,.62*sin(late),s*.62*cos(late));
      bird.root=arm<.55?mix(shoulder,wrist,arm/.55):mix(wrist,tip,(arm-.55)/.45);
      float spread=smoothstep(.45,1.,arm);
      vec3 out_=normalize(tip-wrist);
      bird.way=normalize(mix(vec3(-1.,-.04,s*.06),out_+vec3(-.32,0.,0.),spread*.93));
      bird.size=vec3(row<.5?.74+.52*sin(pi*(.12+.66*arm)):row<1.5?.46+.2*arm:.24+.08*arm,.01,row<.5?mix(.084,.12,spread):.09);
      bird.root+=vec3(row*.03,.012+.016*row,0.);
      bird.top=vec3(0.,1.,0.)-s*vec3(0.,0.,1.)*mix(tan(up),tan(late),smoothstep(.4,.7,arm));
    }else if(id<150.){
      n=id-120.;
      float j=n/29.*2.-1.;
      // A great fan; the ridge of a tail; the spread tail of a bird.
      fish.root=vec3(-.88,.1*j,0.);fish.way=vec3(-1.,1.75*j,0.);fish.size=vec3(1.2-.26*j*j,.012,.108);fish.top=vec3(0.,0.,1.);
      float t=mix(.7,.985,n/29.);
      vec4 b=body(t);
      beast.root=vec3(b.x,b.y+b.z*.7,0.);beast.way=vec3(-.75,1.,0.);beast.size=vec3(.26*(1.1-t)*2.6,.018,.045);beast.top=vec3(0.,0.,1.);
      bird.root=vec3(-.6,.03+.004*mod(n,2.),.035*j);bird.way=vec3(-1.,.02+.08*sin(flap+1.),.42*j);bird.size=vec3(.66-.14*abs(j),.01,.06);bird.top=vec3(0.,1.,0.);
      wide=.25;
    }else{
      n=id-150.;
      float j=n/35.;
      vec4 b=body(mix(.24,.74,j));
      fish.root=vec3(b.x,b.y+b.z*.85,0.);fish.way=vec3(-.35-.75*j,1.,0.);fish.size=vec3(.36+.38*sin(pi*(.1+.75*j)),.012,.056);fish.top=vec3(0.,0.,1.);
      vec4 c=body(mix(.4,.79,j));
      beast.root=vec3(c.x,c.y+c.z*.8,0.);beast.way=vec3(mix(.42,-.42,j),1.,0.);beast.size=vec3(.26+.86*pow(sin(pi*mix(.06,.94,j)),.8),.016,.078);beast.top=vec3(0.,0.,1.);
      // Laid flat along the back.
      float side=mod(n,3.)-1.;
      bird.root=vec3(b.x+.1,b.y+b.z*.93,side*b.w*.6);bird.way=vec3(-1.,-.1,side*.12);bird.size=vec3(.3,.01,.07);bird.top=vec3(0.,1.,side*.7);
    }
    int note=int(mod(n,12.));
    bool finger=id<60.?n<4.5:id<120.&&n<4.5;
    if(!finger){
      // Behind the ape it is a fan as wide as a stage, and every key in it sings.
      float order=id<120.?(n<30.?n-5.:n-10.)+(s>0.?0.:50.)+.0:id-20.;
      if(id<120.&&n>=30.&&n<34.5)order=162.+(n-30.)*.8+(s>0.?0.:.4);
      float ring=mod(order,2.),u2=(order+.5)/166.,g=(u2-.5)*3.9;
      note=guest.y>.5?int(mod(floor(order*.5),12.)):note;
      ape.way=vec3(-.16-.1*ring,cos(g),sin(g));
      ape.root=vec3(-.32-.05*ring,.42,0.)+vec3(0.,cos(g),sin(g))*.5;
      ape.size=vec3((ring>.5?1.02:.74)+.34*beat(note)+.05*sin(3.*g+creature.w),.016,.105-.02*ring);
      ape.top=vec3(1.,0.,0.);
    }
    // Folded: every key flat on the body, pointing to the tail.
    float ft=.2+.66*fract(id*.61803),fa=2.8*(fract(id*.7548777)*2.-1.);
    vec4 fb=body(ft),fc=body(ft+.04);
    vec3 fw=normalize(vec3(fc.xy-fb.xy,0.)+vec3(-1e-4,0.,0.)),fu=vec3(fw.y,-fw.x,0.);
    vec3 fo=fu*cos(fa)+vec3(0.,0.,sin(fa));
    shut.root=vec3(fb.xy,0.)+fu*cos(fa)*(fb.z*1.03+.01)+vec3(0.,0.,sin(fa)*(fb.w*1.03+.01));
    shut.way=fw+fo*(.2+.1*mod(id,2.));shut.size=vec3(.46,.022,.12);shut.top=fo;
    float late_=.16*ft,fold=smoothstep(late_,late_+.3,guest.z)*(1.-smoothstep(.6+late_,.84+late_,guest.z));
    vec3 root=creature.x*fish.root+creature.y*beast.root+creature.z*bird.root+guest.y*ape.root;
    vec3 way=creature.x*normalize(fish.way)+creature.y*normalize(beast.way)+creature.z*normalize(bird.way)+guest.y*normalize(ape.way);
    vec3 size=creature.x*fish.size+creature.y*beast.size+creature.z*bird.size+guest.y*ape.size;
    vec3 top=creature.x*fish.top+creature.y*beast.top+creature.z*bird.top+guest.y*ape.top;
    root=mix(root,shut.root,fold);way=mix(way,normalize(shut.way),fold);size=mix(size,shut.size,fold);top=mix(top,shut.top,fold);
    bool dark=note==1||note==3||note==6||note==8||note==10;
    vec3 x=normalize(way),y=normalize(top-x*dot(top,x)),z=cross(x,y);
    // The ebony lies on the ivory and is shorter.
    if(finger&&guest.y>.5)dark=false;
    if(dark){size.x*=mix(.7,1.,max(creature.z,fold));size.y*=1.6;size.z*=.72;}
    float lag=.6*id/186.,here=smoothstep(lag,lag+.4,guest.x);
    size*=mix(.25,1.,here);
    float r=.006*here;
    vec3 q=position*(vec3(size.x*.5,size.y,size.z*.5)-r)+normal*r;
    q.x+=size.x*.5-.03;
    float far=sat(q.x/size.x);
    q.z*=mix(mix(mix(wide,1.,far),1.,creature.y),mix(.32,1.,far),finger?0.:guest.y);
    // Feathers are rounded at the tip.
    q.z*=1.-creature.z*.6*smoothstep(.86,1.,far);
    p=root+x*q.x+y*q.y+z*q.z;
    // Veils ripple and long feathers bend.
    p+=creature.x*y*.13*far*far*sin(creature.w*1.3-4.*far+root.x*3.+n*.09);
    p+=creature.z*vec3(0.,1.,0.)*far*far*size.x*.16*-cos(flap-.5)*step(id,119.5);
    face=x*normal.x+y*normal.y+z*normal.z;
    p=(stand*vec4(sway(p),1.)).xyz;
    face=normalize(mat3(stand)*face);
    // Neighbors stay together, so a ribbon of them winds up out of the strand.
    float g=4.*here+id*.034,loose=1.-here;
    p+=loose*vec3(2.2*cos(g),-3.4*loose,1.6*sin(g));
    float level=beat(note);
    lie=vec4(far,normal.y,level,here);
    hue=vec4(mix(dye[0],dye[2],step(.5,fract(id*.5))),dark?1.:0.);
    // The flight feathers of a crane are black.
    if(creature.z>.5&&fold<.5)hue.w=id<120.&&n<28.?smoothstep(.45,.75,n/27.):0.;
    if(here<=0.)p=vec3(0.,-999.,0.);
  `,
    {
      order: 4,
      code: 'struct Key{vec3 root,way,size,top;};' + code,
      fragmentCode: code,
      fragment: /* glsl */ `
    vec3 v=normalize(cameraPosition-at),n=normalize(face);
    if(dot(n,v)<0.)n=-n;
    vec3 l1=normalize(vec3(-.45,.72,.53));
    float nv=sat(dot(n,v));
    vec3 base=mix(vec3(.95,.89,.78),vec3(.014,.012,.018),hue.w);
    vec3 c=base*(air(n,.6)*1.4+vec3(1.,.95,.87)*.75*sat(dot(n,l1))+.07);
    c*=.55+.45*smoothstep(.0,.35,lie.x);
    // The veils of the fish are dyed, and light shines through them.
    vec3 tint=mix(dye[2],dye[0],smoothstep(.1,1.,lie.x));
    c=mix(c,c*.35+tint*(.16+.4*lie.x),creature.x*(.62-.3*hue.w));
    c+=air(reflect(-v,n),.03)*(.05+.6*pow(1.-nv,4.));
    c+=pow(sat(dot(n,normalize(v+l1))),80.)*.4;
    c+=mix(hue.rgb,vec3(1.),.2)*(sq(lie.z)*.9*mix(exp(-3.*lie.x),1.,.3)+.02);
    c+=hue.w*mix(hue.rgb,vec3(1.),.4)*.16*pow(1.-nv,2.);
    c+=guest.y*hue.rgb*.5*sq(lie.z)*lie.x;
    c+=hue.rgb*1.1*(1.-lie.w);
    gl_FragColor=vec4(c,1.);
  `,
    },
  );

  const basis = new T.Matrix4(),
    size = new T.Vector3(),
    spot = new T.Vector3(),
    seat = new T.Vector3(),
    euler = new T.Euler(),
    q = new T.Quaternion(),
    q2 = new T.Quaternion();
  const strike = [
    { env: 0, reach: 0, goal: 0 },
    { env: 0, reach: 0, goal: 0 },
  ];
  let shutEyes = 0,
    visit = null,
    last = 0,
    time = 0,
    phase = 0,
    before = 0,
    beat = 0,
    bed = 0,
    wait = 0,
    hot = 0;
  const kin = {
    // How much of one is there, and how much of that is the ape.
    here: 0,
    ape: 0,
    get busy() {
      return visit !== null;
    },
    begin(name) {
      visit = visits[name];
      time = last = 0;
    },
    step(dt, punch, pace) {
      last = time;
      before = phase;
      if (!visit) return;
      time += dt;
      const { weight } = formAt(visit, time);
      phase += dt * pace * (4.4 * weight[0] + 3.4 * weight[1] + 4.6 * weight[2] + 2 * weight[3]);
      if (time > visit.end) {
        visit = null;
        this.here = this.ape = 0;
        return;
      }
      this.here = smooth(time / 2.4) * smooth((visit.end - time) / 2.4);
      this.ape = weight[3];
      // One hand, then the other, on the beat.
      const hit = max(0, punch[0] - bed);
      bed += (punch[0] - bed) * -Math.expm1(-dt * 3.4);
      wait += dt;
      if ((hit > 0.12 && wait > 0.2) || wait > 0.62) {
        wait = 0;
        beat++;
        const hand = strike[beat % 2];
        hand.env = 1;
        hand.goal = sin(beat * 2.4);
      }
      for (const hand of strike) {
        hand.env *= Math.exp(-dt * 5);
        hand.reach += (hand.goal - hand.reach) * -Math.expm1(-dt * 9);
      }
      hot += (hit - hot) * -Math.expm1(-dt * 8);
    },
    place(camera, fraction, across, keys, gone = 0) {
      if (!visit) {
        u.guest.value.set(0, 0, 0, 0);
        return;
      }
      const t = mix(last, time, fraction),
        go = mix(before, phase, fraction);
      const { weight, change: turn } = formAt(visit, t);
      const [, beast, bird, ape] = weight;
      u.creature.value.set(weight[0], beast, bird, go);
      u.guest.value.set(this.here * (1 - gone), ape, turn, hot);
      for (let i = 0; i < 9; i++)
        u.stations.value[i].set(...[0, 1, 2, 3].map((j) => blend(weight, (k) => bodies[k][i][j])));
      const joints = weight.map((f, k) => (f > 0 ? limbs(names[k], go, strike) : null));
      // The limbs are tucked in with the keys.
      const tuck = smooth(turn / 0.35) * smooth((1 - turn) / 0.35);
      const near = [1, 1 - 0.5 * tuck, 1 - 0.75 * tuck, 1 - 0.45 * tuck];
      u.bones.value.forEach((bone, i) =>
        bone.set(...near.map((n, j) => n * blend(weight, (k) => joints[k][i][j]))),
      );
      const away = visit.away ? smooth((t - visit.away) / 4) : 0;
      const come = visit.bird === 0 ? 1 - smooth(t / 3.4) : 0;
      spot.set(
        0.35 * sin(0.5 * t) - 0.25 * beast - 4 * away * away + 3.4 * come,
        0.5 + 0.14 * sin(0.9 * t) - 0.35 * beast + 0.45 * bird + 6.5 * away * away + 2 * come,
        -8.6 - 9 * away - 5 * come,
      );
      // A fish lies in the current, a crane shows us both its wings.
      euler.set(
        0.1 + 0.08 * sin(0.6 * t) * (1 - beast) + 0.62 * bird,
        0.3 * sin(0.4 * t - 0.5) * (1 - 0.6 * bird) + 0.42 * bird + 0.9 * away + 0.24 * beast,
        0.05 * sin(t) * (1 - beast) + 0.16 * bird,
      );
      camera.localToWorld(spot);
      q.setFromEuler(euler).premultiply(camera.quaternion);
      // The ape sits behind the strand and looks at us over the keys.
      if (ape > 0) {
        const down = smooth((turn || 1) / 0.9);
        q2.setFromEuler(euler.set(0, -Math.PI / 2 + across, 0));
        q.slerp(q2, down);
        spot.lerp(seat.set(keys[0], keys[1] + 0.08, keys[2] - 2.75), down);
        spot.y += 2.6 * sin(Math.PI * down) ** 2;
      }
      basis.compose(spot, q, size.setScalar(mix(2.15 * (1 - 0.1 * beast) * (1 - 0.06 * bird), 2.2, ape)));
      u.stand.value.copy(basis);
      const eyes = (go * 0.11) % 1 < 0.42 ? 0 : 1;
      euler.set(0.1 * sin(0.9 * go), 0.34 * sin(0.43 * go), -0.1 - 0.2 * hot - 0.12 * eyes);
      u.nod.value.makeRotationFromEuler(euler);
      // The shut eyes ride along in the unused corner.
      shutEyes += (eyes - shutEyes) * 0.2;
      u.nod.value.elements[15] = shutEyes;
    },
  };
  return kin;
}
