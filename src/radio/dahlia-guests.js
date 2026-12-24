import * as T from 'three';
import { mix, smooth } from '../random.js';
import { uniform } from '../world.js';
import { batch } from './stage.js';
import { bird, ground } from './dahlia-tale.js';

// The other dahlias, on their stalks before the hedge. Once in a while they let go,
// one on every beat: each opens its fan, glides down and is a peacock too. They
// stroll, shut and open their trains, and in the end the whole court bows.
export const guests = 10;
const each = 96,
  sepals = 8,
  rods = 12;
const { sin, PI, min, max, abs, exp } = Math;
// Where they come down: across, away, size, which way they look, whether they fold
// their train. The ones marked high sit on a ball of the hedge. A null stays a
// flower: seen from the front, a bird there would stand inside its neighbor.
// Three a side: a walker near us, a fan well behind it and toward the middle,
// and a white one on the hedge. A walker keeps its train folded while it sits:
// opened, its fan would take in the bird behind.
const court = [
  null,
  null,
  [-7, -9.3, 0.42, 0.3, 0, true],
  [-6.2, 1.5, 0.46, 1.3, 1],
  [-6.9, -5.8, 0.52, 0.2, 0],
  [7, -5.6, 0.54, -0.25, 0],
  [6.3, 1.2, 0.48, -1.25, 1],
  [7, -9.3, 0.42, -0.3, 0, true],
  null,
  null,
];

export class Court {
  // ballTop(k) is where the clipped ball k ends: across, up.
  constructor(w, ballTop) {
    this.rng = w.rng;
    this.balls = Array.from({ length: 6 }, (_, k) => ballTop(k));
    this.homes = Array.from({ length: guests }, (_, i) => {
      const s = w.sample(i % 3);
      return [
        (i - 4.5) * 3.69 + 0.7 * s[0],
        [0.75, -0.75, 0.15, -1.25, 1.05][i % 5] + 0.25 * s[1],
        -7.5 + 0.3 * s[2],
        0.4 + 0.06 * s[3],
      ];
    });
    this.list = this.homes.map((home) => ({
      home,
      go: 0,
      to: 0,
      fold: 0,
      folds: 0,
      bow: 0,
      due: 9,
      seat: null,
    }));
    const list = () => uniform(Array.from({ length: guests }, () => new T.Vector4()));
    Object.assign(w.uniforms, { plots: list(), poses: list(), roots: list() });
    this.u = w.uniforms;
    this.waited = this.turn = 0;
    this.live = false;
    this.place(0, 0);
  }
  step(dt, { age, over, travel, beat, hit }) {
    const { list } = this,
      wrap = (x) => ((((x - travel + 18.45) % 36.9) + 36.9) % 36.9) - 18.45;
    this.waited += dt;
    const on = age >= 0 && age < over;
    if (on && !this.live) {
      // From left to right each has the place that is nearest.
      const order = [...list].sort((a, b) => wrap(a.home[0]) - wrap(b.home[0]));
      order.forEach((g, i) => {
        g.seat = court[i];
        if (g.seat?.[5]) {
          const near = (b) => abs(wrap(b[0]) - court[i][0]),
            ball = this.balls.reduce((a, b) => (near(b) < near(a) ? b : a));
          g.seat = [wrap(ball[0]), ...court[i].slice(1, 5), ball[1]];
        }
        g.folds = court[i]?.[4] ?? 0;
      });
      const seated = order.filter((g) => g.seat);
      this.fans = seated.filter((g) => !g.folds);
      this.queue = seated.sort((a, b) => abs(wrap(a.home[0])) - abs(wrap(b.home[0])));
      this.turn = 0;
    }
    this.live = on;
    if (on) {
      const next = this.waited > 0.28 && (beat || this.waited > 0.62);
      if (next && this.queue.length) {
        this.queue.shift().to = 1;
        this.waited = 0;
      } else if (next && beat && age > 8 && age < over - 5) {
        // Now one, now another shuts its fan or opens it.
        const g = this.fans[(3 * this.turn++) % this.fans.length];
        g.folds = 1 - g.folds;
        this.waited = 0;
      }
      if (age > over - 4.5) for (const g of this.fans) g.folds = 0;
      if (beat && age > 5)
        for (const g of list)
          if (g.seat) g.due = (age > over - 4.5 ? 0.09 : 0.03 + 0.5 * this.rng()) * abs(g.seat[0]);
    } else for (const g of list) g.to = 0;
    for (const g of list) {
      g.go += max(-dt / 1.9, min(dt / 2.1, g.to - g.go));
      const folded = g.go > 0.96 ? g.folds : 0;
      g.fold += (folded - g.fold) * min(1, dt * 2.6);
      g.due -= dt;
      if (g.due < 0) {
        g.bow = max(g.bow, 0.5 + 0.5 * hit);
        g.due = 99;
      }
      g.bow *= exp(-2.4 * dt);
    }
    this.place(travel, this.u.clock?.value ?? 0);
  }
  place(travel, t) {
    const { plots, poses, roots } = this.u;
    this.list.forEach((g, i) => {
      const [hx, y, z, size] = g.home,
        x = ((((hx - travel + 18.45) % 36.9) + 36.9) % 36.9) - 18.45,
        q = smooth(0, 1, g.go),
        [sx, sz, large, face, , high] = g.seat ?? [x, z, size, 0, 0];
      const floor = high || ground;
      const awake = smooth(0, 0.45, g.go);
      const sway = 0.05 * sin(0.9 * t + 1.7 * i) * (1 - awake);
      plots.value[i].set(
        mix(x + sway, sx, q),
        mix(y, floor - ground * large, q) + 1.3 * sin(PI * q) * (1 - 0.4 * q),
        mix(z, sz, q),
        mix(size, large, q),
      );
      poses.value[i].set(awake, g.fold, face * smooth(0.5, 1, g.go) * mix(0.55, 1, g.fold), g.bow);
      roots.value[i].set(x + sway + 0.25 * sin(9 * g.go) * exp(-3 * g.go) * (g.go > 0), y, z, size);
    });
  }
}

const dyedGLSL = /* glsl */ `
// No two are colored alike, and one in five is white.
vec3 dyed(vec3 c,float k){
  k=mod(floor(k+.5),5.);
  float l=dot(c,vec3(.35,.45,.2));
  if(k==2.)return mix(vec3(l),vec3(1.,.93,.84)*min(1.1,1.35*pow(l,.5)),.95);
  if(k==0.)return mix(c,c.bgr,.75);
  if(k==3.)return mix(c,c.grb*vec3(.4,.72,.85),.8);
  return c;
}
`;
// What the shaders have to know about them.
export const guestGLSL = /* glsl */ `
uniform vec4 plots[${guests}];   // place and size
uniform vec4 poses[${guests}];   // awake, fold, turn, bow
uniform vec4 roots[${guests}];   // the top of the stalk, and the size of the flower
const vec4 rest[8]=vec4[8](${bird.map((p) => `vec4(${p.map((x) => x.toFixed(3)).join()})`).join()});
float gazeOf(int k){return .8*sin(.7*clock+float(k)*2.1)*(1.-.5*poses[k].w);}
// The line of rump, breast, neck and head of guest k.
vec4 kin(float s,int k,out vec3 way){
  float q=clamp(s,0.,.9999)*5.;
  int i=int(q);
  float t=q-float(i),bow=poses[k].w;
  vec4 a=rest[i],b=rest[i+1],c=rest[i+2],d=rest[i+3];
  way=normalize((.5*(c-a+2.*t*(2.*a-5.*b+4.*c-d)+3.*t*t*(3.*(b-c)+d-a))).xyz+vec3(0.,0.,1e-4));
  vec4 p=b+.5*t*(c-a+t*(2.*a-5.*b+4.*c-d+t*(3.*(b-c)+d-a)));
  float up=smoothstep(.4,1.,s);
  p.x+=.24*up*sin(gazeOf(k))+.05*sin(1.1*clock+float(k)+4.*s)*up;
  p.y-=.62*bow*up*up;
  p.z+=.55*bow*up;
  p.w=max(p.w,.01);
  return p;
}
// From the body of guest k into the garden.
vec3 settled(vec3 p,int k){
  float a=poses[k].z,c=cos(a),s=sin(a);
  p=vec3(p.x*c+p.z*s,p.y,p.z*c-p.x*s);
  return p*plots[k].w+plots[k].xyz;
}
// The bird grows out of the heart of its flower.
vec3 grownUp(vec3 p,int k){
  float g=smoothstep(.35,1.,poses[k].x);
  return mix(vec3(0.,-.3,.5),p,g);
}
vec3 headOf(vec3 p,int k){
  vec3 way,at=mix(rest[6].xyz,rest[7].xyz,.25)+vec3(0.,.03,0.);
  float bow=poses[k].w,look=gazeOf(k);
  at+=vec3(.24*sin(look),-.62*bow,.55*bow);
  p.yz=turn(.5*bow)*p.yz;
  p.xz=turn(-look)*p.xz;
  return settled(grownUp(p*1.12+at,k),k);
}
`;

export function company(w, { extras, petals, seen }) {
  const code = `${extras}${petals}${guestGLSL}varying float who,shown;`;
  // The colors of a guest, for the fragment shaders.
  seen += `varying float who,shown;${dyedGLSL}`;
  const sheetOf = (x, y) => new T.PlaneGeometry(1, 1, x, y);
  // Petals that turn to feathers. The sepals stay on the stalk.
  batch(
    w,
    sheetOf(7, 4),
    guests * each,
    /* glsl */ `
    int k=gl_InstanceID/${each},j=gl_InstanceID%${each};
    vec4 o=plots[k],pose=poses[k];
    float own=float(k),leaf=step(${each - sepals}.,float(j)),awake=pose.x;
    vec3 one=dye[int(mod(own,3.))],two=dye[int(mod(own+1.,3.))];
    if(leaf<.5){
      float age=min(.93,(float(j)+.5)/${each - sepals}.);
      // The innermost are still a bud.
      float bud=j<26?(1.-awake)*(1.-.035*float(j)):0.;
      p=petal(st,float(j),mix(age,.12+.012*float(j),bud),own*1.7+.05*swift*(1.-awake),awake,pose.y,awake,1.-bud,paint);
      paint=mix(paint,mix(one,two,age),.6);
      who=own;shown=awake;
      eyespot.y=awake;
      p=settled(p,k);
      near_=1.;
    }else{
      float a=float(j)*2.4+own,x=st.x,y=st.y*2.-1.;
      p=vec3(turn(a)*vec2(3.1*x,y*mix(1.05,.75*sin(pi*min(.97,2.2*x-1.2+.06)),smoothstep(.5,.62,x))),-.9-.5*x*x+.2*y*y);
      // An empty calyx shuts.
      p.xy*=1.-.55*awake;
      p.z+=1.5*x*awake;
      paint=mix(vec3(.05,.12,.05),vec3(.03,.15,.07),x);wave=0.;edgeLight=-.2;eyespot=vec2(0.);
      p=p*roots[k].w+roots[k].xyz;
      near_=1.;
    }
    alpha=leaf;`,
    {
      order: 0,
      code,
      fragmentCode: seen,
      fragment: `vec3 c=silk(st,at,paint,1.-.95*alpha)*mix(.86,.72,alpha);
        gl_FragColor=vec4(mix(c,dyed(c,who),shown*(1.-alpha))*near_,1.);`,
    },
  );
  // Bodies.
  batch(
    w,
    new T.CylinderGeometry(1, 1, 1, 16, 44, true),
    guests,
    /* glsl */ `
    int k=gl_InstanceID;
    float s=clamp(position.y+.5,0.,1.);
    vec3 way;
    vec4 c=kin(s,k,way);
    vec3 side=normalize(vec3(1.,0.,0.)-way*way.x),up=cross(side,way);
    p=c.xyz+(position.x*side+position.z*up)*c.w*1.06;
    p=settled(grownUp(p,k),k);
    paint=mix(vec3(0.,.3,.34),vec3(.015,.17,.62),smoothstep(.35,.75,s));
    st=vec2(atan(position.z,position.x)*2.6,s*34.);
    who=float(k);shown=poses[k].x;
    alpha=1.;
    if(poses[k].x<.3)p=vec3(0.,0.,-90.);`,
    {
      order: 1,
      code,
      fragmentCode: seen,
      fragment: /* glsl */ `
      vec3 n=normalize(cross(dFdx(at),dFdy(at))),eye=normalize(cameraPosition-at);if(dot(n,eye)<0.)n=-n;
      float thin=1.-sat(dot(n,eye));
      vec2 g=st;g.x+=.5*mod(floor(g.y),2.);
      vec2 f=fract(g)-.5;
      float plume=mix(.8,smoothstep(.62,.2,length(f*vec2(1.,.8)-vec2(0.,.12))),1.-smoothstep(.3,.8,fwidth(g.y)));
      vec3 c=paint*(.22+.8*sat(dot(n,normalize(vec3(.6,.5,.5)))))*(.55+.7*plume);
      c+=mix(vec3(0.,.4,.42),vec3(.3,.1,.7),thin)*thin*thin*.45+vec3(1.,.6,.3)*.22*pow(thin,3.);
      gl_FragColor=vec4(dyed(c,who)*.6*alpha,1.);`,
    },
  );
  // Feathers on breast, back and neck, and on the flanks the wings.
  const scales = [];
  for (let k = 0; k < 30; k++) {
    const s = 0.05 + 0.93 * (k / 30) ** 0.85,
      many = Math.round(mix(8, 13, sin(PI * min(1, 0.12 + 0.95 * s))));
    for (let j = 0; j < many; j++) scales.push(s, ((j + 0.5 * (k % 2)) / many) * 2 * PI, many, 0);
  }
  for (const side of [-1, 1])
    for (let row = 0; row < 3; row++)
      for (let j = 0; j < 7; j++)
        scales.push(0.5 - 0.09 * row - 0.018 * j, side * (0.95 + 0.18 * j) + PI / 2, row, side * (j + 1));
  const down = sheetOf(3, 2),
    n = scales.length / 4;
  // Every guest wears the same coat, so it is a texture of one row.
  const coat = new T.DataTexture(new Float32Array(scales), n, 1, T.RGBAFormat, T.FloatType);
  coat.needsUpdate = true;
  w.uniforms.coat = uniform(coat);
  const { dispose } = w;
  w.dispose = () => {
    coat.dispose();
    dispose?.call(w);
  };
  batch(
    w,
    down,
    guests * n,
    /* glsl */ `
    int k=gl_InstanceID/${n};
    vec4 scale=texelFetch(coat,ivec2(gl_InstanceID%${n},0),0);
    vec3 way;
    float s=scale.x,x=st.x,y=st.y*2.-1.,wing=step(.5,abs(scale.w));
    vec4 c=kin(s,k,way);
    vec3 side=normalize(vec3(1.,0.,0.)-way*way.x),up=cross(side,way);
    vec3 n=cos(scale.y)*side+sin(scale.y)*up*(up.y<0.?-1.:1.),b=normalize(cross(way,n));
    float width=wing>.5?.24:c.w*tau/max(1.,scale.z)*.95,tall=wing>.5?.74+.2*scale.z:.13+.4*c.w;
    // Before an open fan the wings are kept close.
    if(wing>.5){width*=.4+.6*poses[k].y;tall*=.5+.5*poses[k].y;}
    vec3 d=normalize(-way+n*(wing>.5?.05:.2+.2*poses[k].w));
    float span=(x<.3?.75:x<.6?1.:x<.9?.72:.0)*width;
    p=c.xyz+n*(c.w+wing*(.06+.02*(3.-scale.z)))+d*tall*x+b*span*y-n*sq(span*y)*.42/max(.08,c.w);
    p=settled(grownUp(p,k),k);
    float r=hash21(vec2(float(gl_InstanceID%${n}),float(k)));
    vec3 neck=mix(vec3(.012,.17,.66)*(.85+.5*r),mix(vec3(0.,.3,.27),vec3(.3,.2,.03),.35*r),smoothstep(.6,.2,s));
    paint=wing>.5?mix(dye[2]*.42,dye[0]*.3,mod(scale.z+abs(scale.w),2.)):neck;
    who=float(k);shown=poses[k].x;
    alpha=1.;
    if(poses[k].x<.4)p=vec3(0.,0.,-90.);`,
    {
      order: 1,
      code: `${code}uniform highp sampler2D coat;`,
      fragmentCode: seen,
      fragment: /* glsl */ `
      vec3 n=normalize(cross(dFdx(at),dFdy(at))),eye=normalize(cameraPosition-at);if(dot(n,eye)<0.)n=-n;
      float thin=1.-sat(dot(n,eye)),x=st.x,y=abs(st.y*2.-1.);
      float rim=smoothstep(.6,.95,x+.25*y*y),root=smoothstep(.0,.5,x);
      vec3 gloss=mix(vec3(0.,.42,.46),vec3(.26,.09,.75),sat(1.4*thin));
      float key=.32+.8*sat(dot(n,normalize(vec3(.6,.55,.5))));
      vec3 c=mix(paint*(.35+1.1*root),gloss*.8,rim*.45)*key*(1.-.3*bell(y*9.));
      c+=vec3(1.,.62,.3)*pow(thin,3.)*.25;
      gl_FragColor=vec4(dyed(c,who)*alpha,1.);`,
    },
  );
  // Legs. In the air they hang, on the lawn they stand.
  batch(
    w,
    new T.CylinderGeometry(1, 1, 1, 7, 1, true),
    guests * rods,
    /* glsl */ `
    int k=gl_InstanceID/${rods},j=gl_InstanceID%${rods},part_=j%6;
    float side=j<6?-1.:1.,late=side*.12;
    vec3 hip=vec3(.34*side,-1.62,-.12),knee=vec3(.36*side,-2.16,-.36+late),foot=vec3(.33*side,${(ground + 0.07).toFixed(2)},.02+late),a,b;
    float r,q=position.y+.5;
    if(part_==0){a=hip;b=knee;r=mix(.27,.075,q);}
    else if(part_==1){a=knee;b=foot;r=mix(.052,.04,q);}
    else{
      float w_=(float(part_)-3.)*.55;
      a=foot;
      b=part_==5?foot+vec3(0.,-.04,-.18):foot+vec3(.34*sin(w_),-.04,.36*cos(w_));
      r=mix(.036,.024,q);
    }
    vec3 d=normalize(b-a+vec3(1e-4,0.,0.)),e=normalize(cross(d,vec3(.9,.1,.3))),f=cross(e,d);
    p=mix(a,b,q)+(position.x*e+position.z*f)*r;
    p=settled(grownUp(p,k),k);
    paint=part_==0?vec3(.01,.07,.2):vec3(.5,.36,.24);
    alpha=1.;
    if(poses[k].x<.5)p=vec3(0.,0.,-90.);`,
    {
      order: 1,
      code,
      fragmentCode: seen,
      fragment: `vec3 n=normalize(cross(dFdx(at),dFdy(at)));if(dot(n,cameraPosition-at)<0.)n=-n;
       gl_FragColor=vec4(paint*(.2+.7*sat(dot(n,normalize(vec3(.6,.5,.5)))))*alpha,1.);`,
    },
  );
}

// Stalks from the bed at the foot of the hedge, with their leaves.
export function stalks(w, light) {
  const code = `uniform vec4 roots[${guests}];
    vec3 stemAt(int k,float s){
      vec4 o=roots[k];
      vec3 foot=vec3(o.x+.35*sin(float(k)*2.3),${ground.toFixed(2)},-8.15),head=o.xyz+vec3(0.,-.1,-.42);
      vec3 q=mix(foot,head,s);
      q.z-=.3*sin(pi*s);
      q.x+=.14*sin(pi*s)*cos(float(k)*1.9);
      return q;
    }`;
  batch(
    w,
    new T.CylinderGeometry(1, 1, 1, 7, 14, true),
    guests,
    /* glsl */ `
    float s=position.y+.5;
    p=stemAt(gl_InstanceID,s);
    p.xz+=position.xz*mix(.075,.05,s);
    paint=mix(vec3(.03,.1,.035),vec3(.13,.25,.08),s);`,
    { order: -1, code, fragment: `${light}gl_FragColor=vec4(c,1.);` },
  );
  const many = 9;
  batch(
    w,
    new T.PlaneGeometry(1, 1, 7, 4),
    guests * many,
    /* glsl */ `
    int k=gl_InstanceID/${many};
    float j=float(gl_InstanceID%${many}),x=st.x,y=st.y*2.-1.,s=.08+.095*j;
    float a=2.4*j+float(k)*1.3,size=(1.05-.055*j)*(.85+.3*fract(id*.618));
    vec3 out_=normalize(vec3(cos(a),0.,.62*sin(a)+.45)),side=vec3(-out_.z,0.,out_.x);
    float wide=pow(max(0.,sin(pi*pow(x,.72))),.85)*(.25+.012*sin(x*50.));
    p=stemAt(k,s)+out_*size*x+vec3(0.,size*(.6*x-.85*x*x+.04*sin(1.2*swift+id)*x+.3*y*y*wide),0.)+side*size*wide*y;
    paint=mix(vec3(.025,.1,.04),vec3(.1,.23,.07),.6*x+.4*fract(id*.37));
    edge=y;`,
    {
      order: -1,
      code: `${code}varying float edge;`,
      fragmentCode: 'varying float edge;',
      fragment: `${light}
        float rib=bell(edge*14.)+.4*bell((abs(fract(st.x*6.-abs(edge)*2.)-.5)-.5)*8.);
        gl_FragColor=vec4(c*(.9+.45*rib),1.);`,
    },
  );
}
