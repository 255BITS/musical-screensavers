import * as T from 'three';
import { mix, smooth } from '../random.js';
import { uniform } from '../world.js';
import { batch } from './stage.js';
import { ground } from './dahlia-tale.js';

// The other dahlias, gone wild before the wall: they stand in tangles, half shut, and
// hang their heads. Once in a while the bird calls them. Then they lift their heads, the
// nearest first, one on every beat, and open: there is an eye in the heart of each. They
// look on until the bird closes its fan.
export const guests = 10;
const each = 104,
  sepals = 8,
  rise = 2.6;
const { sin, PI, min, max, abs, exp, sign } = Math;
// Place, height, size, how far it hangs, how far it is open, and which way it turns.
const wild = [
  [-7.9, 0.75, 0.5, 0.95, 0.5, 0.5],
  [-6.75, -0.55, 0.38, 0.7, 0.62, -0.3],
  [-6.2, -1.85, 0.31, 1.15, 0.4, 0.8],
  [-2.3, -1.2, 0.42, 0.5, 0.7, 0.35],
  [3.9, -1.75, 0.33, 0.85, 0.45, -0.7],
  [5.3, 0.15, 0.47, 0.8, 0.58, 0.45],
  [6.35, -1.0, 0.4, 1.2, 0.36, -0.5],
  [10.7, 1.05, 0.44, 1.05, 0.46, -0.6],
  [11.9, -1.3, 0.36, 0.6, 0.66, 0.3],
  [16.4, -0.35, 0.48, 0.9, 0.52, 0.6],
];
const round = (x) => ((((x + 18.45) % 36.9) + 36.9) % 36.9) - 18.45;

export class Court {
  constructor(w) {
    this.rng = w.rng;
    this.homes = Array.from({ length: guests }, (_, i) => {
      const s = w.sample(i % 3);
      return [
        wild[i][0] + 0.5 * s[0],
        wild[i][1] + 0.25 * s[1],
        -7.3 + 0.35 * s[2],
        wild[i][2] + 0.03 * s[3],
      ];
    });
    this.list = this.homes.map((home, i) => ({ home, go: 0, to: 0, lid: 0, blink: 9, lean: wild[i][5], hang: wild[i][3] }));
    const list = () => uniform(Array.from({ length: guests }, () => new T.Vector4()));
    Object.assign(w.uniforms, { plots: list(), poses: list(), feet: list() });
    this.u = w.uniforms;
    this.waited = 0;
    this.live = false;
    this.place(0, 0);
  }
  step(dt, { on, travel, beat }) {
    const { list } = this,
      across = (g) => round(g.home[0] - travel);
    this.waited += dt;
    this.awake = on ? (this.awake ?? 0) + dt : 0;
    // The nearest wakes first, and the farthest is the last to sleep again.
    if (on !== this.live) this.queue = [...list].sort((a, b) => abs(across(a)) - abs(across(b)));
    this.live = on;
    if (this.queue?.length && this.waited > 0.22 && (beat || this.waited > 0.5)) {
      this.queue.shift().to = +on;
      this.waited = 0;
    }
    // On a beat a blink passes over them, from the middle out.
    if (on && beat && this.awake > 6 && !(this.rest > 0)) {
      this.rest = 2.6;
      for (const g of list) g.blink = -0.09 * abs(across(g));
    }
    this.rest = (this.rest ?? 0) - dt;
    for (const g of list) {
      g.go += max(-dt / rise, min(dt / rise, g.to - g.go));
      g.blink += dt;
      const shut = g.blink > 0 && g.blink < 0.7 ? sin((PI * g.blink) / 0.7) ** 2 : 0;
      g.lid = smooth(0.62, 1, g.go) * (1 - shut);
    }
    this.place(travel, this.u.clock?.value ?? 0);
  }
  place(travel, t) {
    const { plots, poses, feet } = this.u;
    this.list.forEach((g, i) => {
      const [hx, y, z, size] = g.home,
        x = round(hx - travel),
        q = smooth(0, 0.8, g.go),
        // Those behind the bird lean out from behind its fan, or look over it.
        over = 0.9 + 1.7 * exp(-((x / 3.2) ** 2)),
        aside = 0.55 * sign(x) * max(0, 5.6 - abs(x)) * smooth(1.2, 2.6, abs(x)),
        sway = (0.05 + 0.1 * q) * sin((0.9 - 0.3 * q) * t + 1.7 * i);
      plots.value[i].set(
        x + sway + q * (aside + 0.4 * sin(2.3 * i)),
        y + over * q + 0.05 * sin(0.7 * t + i),
        z + 1.7 * q,
        mix(size, 0.4 + 0.25 * (size - 0.4), q),
      );
      // Awake, eyes open, the turn of the face and its nod.
      poses.value[i].set(smooth(0.1, 0.9, g.go), g.lid, mix(g.lean, -0.05 * x, q), mix(-g.hang, 0.12, q));
      feet.value[i].set(x - 0.5 * g.lean + 0.3 * sin(2.3 * i), wild[i][4], (i * 0.618) % 1, 0);
    });
  }
}

export const guestGLSL = /* glsl */ `
uniform vec4 plots[${guests}];   // place and size
uniform vec4 poses[${guests}];   // awake, eyes open, turn, nod
uniform vec4 feet[${guests}];    // where it stands, how far it is open asleep, its tone
// From flower k into the garden.
vec3 settled(vec3 p,int k){
  vec4 o=poses[k];
  p.yz=turn(-o.w)*p.yz;
  p.xz=turn(-o.z)*p.xz;
  return p*plots[k].w+plots[k].xyz;
}
float opened(int k){return mix(feet[k].y,1.,poses[k].x);}
`;

export function company(w, { extras, petals, seen }) {
  batch(
    w,
    new T.PlaneGeometry(1, 1, 8, 6),
    guests * each,
    /* glsl */ `
    int k=gl_InstanceID/${each},j=gl_InstanceID%${each};
    vec4 pose=poses[k];
    float own=float(k),leaf=step(${each - sepals}.,float(j)),awake=pose.x;
    if(leaf<.5){
      float age=min(.93,(float(j)+.5)/${each - sepals}.);
      // The innermost are still a bud.
      float bud=j<26?1.-.035*float(j):0.;
      // Narrow, pointed, and dry at the edges: these have seen no gardener.
      float across=st.y;
      st.y=.5+(st.y-.5)*mix(.72,.66,awake)*(1.-.62*sq(st.x));
      p=petal(st,float(j),mix(age,.12+.012*float(j),bud),own*1.7+.05*swift*(1.-awake),0.,0.,0.,opened(k)*(1.-bud*(1.-awake)),paint);
      st.y=across;
      // The heart gives way: what stood in the middle stands round it.
      float r=length(p.xy),ring=.60*awake;
      p.xy*=max(r,ring+.35*r)/max(r,.01);
      paint=mix(paint,mix(vec3(.075,.028,.022),dye[0],.25+.6*feet[k].z),.55)*mix(.62,.95,awake)*(.55+.6*hash21(vec2(id,2.2)));
      p=settled(p,k);
    }else{
      float a=float(j)*2.4+own,x=st.x,y=st.y*2.-1.;
      float cup=opened(k);
      p=vec3(turn(a)*vec2(2.9*x*mix(.45,1.,cup),y*mix(.9,.6*sin(pi*min(.97,2.2*x-1.2+.06)),smoothstep(.5,.62,x))),-.9+mix(1.1,-.5,cup)*x*x+.2*y*y);
      paint=mix(vec3(.02,.035,.022),vec3(.03,.05,.03),x);wave=0.;edgeLight=-.2;eyespot=vec4(0.);
      p=settled(p,k);
    }
    alpha=leaf;`,
    {
      order: 0,
      code: `${extras}${petals}${guestGLSL}`,
      fragmentCode: seen,
      fragment: 'gl_FragColor=vec4(silk(st,at,paint,1.-.95*alpha)*mix(.9,.6,alpha),1.);',
    },
  );
}

// What is in the heart of a flower: a wet ball under two lids, with a slit in it.
export function eyes(w, { extras, seen }) {
  batch(
    w,
    new T.PlaneGeometry(1, 1, 14, 14),
    guests,
    /* glsl */ `
    int k=gl_InstanceID;
    vec4 pose=poses[k];
    float own=float(k);
    // From a square to a disc, and from that to a dome.
    vec2 q=uv*2.-1.;
    q*=sqrt(1.-.5*q.yx*q.yx);
    p=vec3(q*.80,.36+.34*sqrt(max(0.,1.-.96*dot(q,q))));
    // Until then it is only the dark at the bottom of the flower.
    p=mix(vec3(q*1.7*mix(.25,1.,opened(k)),.12-.52*dot(q,q)),p,smoothstep(.1,.8,pose.x));
    p=settled(p,k);
    paint=vec3(q,pose.y);
    // It looks at us, and now and then at the bird.
    eyespot=vec4(.13*sin(.37*clock+own)-.016*plots[k].x,.05*sin(.51*clock+2.*own),own,smoothstep(.1,.6,pose.x));`,
    {
      order: 1,
      code: `${extras}${guestGLSL}`,
      fragmentCode: seen,
      fragment: /* glsl */ `
      vec2 q=paint.xy;
      float lid=paint.z,hw=max(.012,fwidth(q.y)*.8);
      vec3 n=normalize(cross(dFdx(at),dFdy(at))),eye=normalize(cameraPosition-at);
      if(dot(n,eye)<0.)n=-n;
      float front=sat(dot(n,normalize(vec3(-.4*evening.x,.5,.7))));
      // The lids: raw, furrowed along the slit.
      float brow=.64*(1.-sq(q.x/.95))*mix(.02,1.,lid),gap=brow-abs(q.y);
      float fold_=abs(fract(gap*13.+1.2*noise(q*9.+eyespot.z))-.5)*2.;
      fold_=mix(fold_,.5,smoothstep(.1,.35,fwidth(gap*13.)));
      vec3 c=mix(vec3(.030,.003,.005),dye[0]*.16+vec3(.05,.005,.004),fold_)*(.35+1.3*front);
      c*=(1.-.7*smoothstep(.75,1.,length(q)))*(.12+.88*eyespot.w);
      if(gap>-hw){
        vec2 g=q-eyespot.xy;
        float ball=length(g),around=atan(g.y,g.x);
        vec3 white_=vec3(.045,.012,.010)*(.5+noise(vec2(around*9.,ball*3.)));
        float fibre=.35+.9*noise(vec2(around*8.,ball*5.))*(.6+.6*noise(vec2(around*23.,ball*3.)));
        vec3 iris=mix(vec3(.95,.13,.02),dye[2]*1.25,smoothstep(.45,.12,ball))*fibre*smoothstep(.56,.44,ball);
        vec3 look=mix(white_,iris,smoothstep(.58+hw,.54-hw,ball));
        look*=smoothstep(-hw,hw,abs(g.x)-.115*(1.-sq(g.y/.50)));
        // The upper lid throws its shadow on it, and the moon stands in the wet.
        look*=smoothstep(.0,.20,gap+.10*step(q.y,0.));
        look+=evening.yzw*.55*bell(length(q-vec2(.20*evening.x,.24))*13.);
        c=mix(c,look,smoothstep(-hw,hw,gap));
      }
      gl_FragColor=vec4(c,1.);`,
    },
  );
}

// Stalks from the soil at the foot of the wall, with their leaves.
export function stalks(w, light) {
  const code = `uniform vec4 plots[${guests}],poses[${guests}],feet[${guests}];
    vec3 stemAt(int k,float s){
      vec4 o=plots[k],l=poses[k];
      // The neck comes out of the back of the head, wherever that hangs.
      vec3 back=-vec3(sin(l.z)*cos(l.w),sin(l.w),cos(l.z)*cos(l.w));
      vec3 a=vec3(feet[k].x,${ground.toFixed(2)},-8.15),d=o.xyz+back*o.w*.9;
      float tall=d.y-a.y;
      vec3 b=a+vec3(.5*sin(float(k)*1.9),.75*tall,-.3),c=d+back*(.55+.25*tall)+vec3(0.,.30*tall,0.);
      vec3 q=mix(mix(mix(a,b,s),mix(b,c,s),s),mix(mix(b,c,s),mix(c,d,s),s),s);
      q.x+=.09*sin(s*11.+float(k))*(1.-s);
      return q;
    }`;
  batch(
    w,
    new T.CylinderGeometry(1, 1, 1, 7, 44, true),
    guests,
    /* glsl */ `
    float s=position.y+.5,t=s*14.;
    float thorn=max(0.,1.-abs(fract(t)-.5)*5.)*pow(max(0.,cos(atan(position.z,position.x)-2.4*floor(t))),4.);
    p=stemAt(gl_InstanceID,s);
    p.xz+=position.xz*(mix(.075,.045,s)+.10*thorn);
    paint=mix(vec3(.02,.03,.02),vec3(.07,.04,.045),s);`,
    { order: -1, code, fragmentCode: 'uniform vec4 evening;', fragment: `${light}gl_FragColor=vec4(c,1.);` },
  );
  const many = 9;
  batch(
    w,
    new T.PlaneGeometry(1, 1, 9, 4),
    guests * many,
    /* glsl */ `
    int k=gl_InstanceID/${many};
    float j=float(gl_InstanceID%${many}),x=st.x,y=st.y*2.-1.,s=.08+.085*j;
    float a=2.4*j+float(k)*1.3,size=(1.05-.055*j)*(.75+.5*fract(id*.618));
    vec3 out_=normalize(vec3(cos(a),0.,.62*sin(a)+.45)),side=vec3(-out_.z,0.,out_.x);
    float wide=pow(max(0.,sin(pi*pow(x,.72))),.85)*(.20+.07*abs(sin(x*17.+id)));
    p=stemAt(k,s)+out_*size*x+vec3(0.,size*(.5*x-1.25*x*x*(.6+.7*fract(id*.37))+.04*sin(1.2*swift+id)*x+.3*y*y*wide),0.)+side*size*wide*y;
    paint=mix(vec3(.014,.030,.020),vec3(.055,.055,.03),.6*x+.4*fract(id*.37));
    edge=y;`,
    {
      order: -1,
      code: `${code}varying float edge;`,
      fragmentCode: 'uniform vec4 evening;varying float edge;',
      fragment: `${light}
        float rib=bell(edge*14.)+.4*bell((abs(fract(st.x*6.-abs(edge)*2.)-.5)-.5)*8.);
        gl_FragColor=vec4(c*(.9+.45*rib),1.);`,
    },
  );
}
