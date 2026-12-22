import * as T from 'three';
import { batch, sheet } from './stage.js';
import { uniform } from '../world.js';
import { clamp, mix } from '../random.js';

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
// reptile, then a bird. It is one animal all the way: the same keys are
// the rays of its fins, the sail on its back and the feathers of its wings,
// as the same bones were.
const smooth = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));

// Nine stations from the nose to the tail: x forward, y up, half height, half width.
const bodies = [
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
];

const animal = /* glsl */ `
  uniform vec4 stations[9],creature;
  uniform mat4 stand;
  uniform vec4 omen;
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
    float here=smoothstep(.25,.75,omen.x);
    p=sway(body_);
    alpha=here;
    p=(stand*vec4(p,1.)).xyz;
    face=normalize(mat3(stand)*face);
    if(omen.x<=0.)p=vec3(0.,-999.,0.);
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
    n=normalize(n+along_*(cell_.x-.5)*.5*(1.-smoothstep(.2,.8,fwidth(grid.x))));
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
    vec3 l1=normalize(vec3(-.35,.85,.35));
    vec3 c=skin*(air(n,.4)*1.7+.9*sat(dot(n,l1)*.75+.25)*vec3(1.,.95,.88)+.05);
    c*=1.-.45*rim;
    c+=skin*quill*.25;
    // Fish are wet and turn colour; feathers are matt.
    vec3 film=.5+.5*cos(tau*(vec3(0.,.33,.67)+1.6*nv+.3*lie.x));
    c+=film*(.1+.3*creature.x)*pow(1.-nv,2.);
    c+=air(reflect(-v,n),.05)*(.1+.6*pow(1.-nv,3.))*(1.-.6*creature.z);
    c+=vec3(1.)*pow(sat(dot(n,normalize(v+l1))),70.)*(.7-.5*creature.z);
    c+=mix(dye[0],dye[2],.5)*.35*pow(1.-nv,3.)*(1.+punch.x);
    // Light goes through it where it is thin, and with each beat.
    c+=dye[2]*.14*punch.x*exp(-sq((lie.x-.45)*7.));
    // The mouth.
    float gape=smoothstep(.05,.0,abs(lie.z+.22-.5*lie.x*creature.y))*smoothstep(.2,.17,lie.x)*creature.y;
    c*=1.-.8*gape;
    // The eye.
    float at_=creature.x*.15+creature.y*.2+creature.z*.235;
    vec2 e=vec2((lie.x-at_)*mix(1.,.9,creature.z)*4.2,(lie.z-.28)*lie.w*2.);
    float r=length(e)/mix(mix(.085,.055,creature.y),.055,creature.z);
    vec3 eye=mix(vec3(.004),mix(vec3(1.,.7,.2),dye[2],.3)*1.3,smoothstep(.5,.62,r));
    eye+=vec3(1.4)*smoothstep(.3,.1,length(e/.08-vec2(-.25,.3)));
    c=mix(c,eye,smoothstep(1.05,.92,r));
    c*=1.-.6*bell(5.*(r-1.1));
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
    Key fish,beast,bird;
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
      // Four legs, set wide. Each is two bundles of keys and a foot.
      float back=step(30.,n),k=mod(n,30.),phase=creature.w+(s>0.?0.:pi)+back*pi*.9;
      float swing=sin(phase),lift=max(0.,cos(phase));
      vec3 hip=vec3(mix(.62,-.52,back),-.02,s*.2),knee=hip+vec3(.16*swing-.06,-.14+.1*lift,s*.3),foot=knee+vec3(.1+.16*swing,-.4+.13*lift,s*.05);
      float part=k<12.?0.:k<24.?1.:2.,g=k*tau/6.+floor(k/6.);
      vec3 round_=vec3(cos(g),.3*sin(g),sin(g))*mix(.085,.055,part);
      vec3 from=part<.5?hip:knee,to=part<.5?knee:foot;
      beast.root=from+round_;beast.way=to+round_*.6-from-round_;
      beast.size=vec3(length(beast.way)*1.1,.034,.07);
      beast.top=round_;
      if(part>1.5){beast.root=foot;beast.way=vec3(1.,-.1-.7*lift,s*.2+(k-26.5)*.32);beast.size=vec3(.2,.026,.036);beast.top=vec3(0.,1.,0.);}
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
    vec3 root=creature.x*fish.root+creature.y*beast.root+creature.z*bird.root;
    vec3 way=creature.x*normalize(fish.way)+creature.y*normalize(beast.way)+creature.z*normalize(bird.way);
    vec3 size=creature.x*fish.size+creature.y*beast.size+creature.z*bird.size;
    vec3 top=creature.x*fish.top+creature.y*beast.top+creature.z*bird.top;
    int note=int(mod(n,12.));
    bool dark=note==1||note==3||note==6||note==8||note==10;
    vec3 x=normalize(way),y=normalize(top-x*dot(top,x)),z=cross(x,y);
    // The ebony lies on the ivory and is shorter.
    if(dark){size.x*=mix(.7,1.,creature.z);size.y*=1.6;size.z*=.72;}
    float r=.006;
    vec3 q=position*(vec3(size.x*.5,size.y,size.z*.5)-r)+normal*r;
    q.x+=size.x*.5-.03;
    float far=sat(q.x/size.x);
    q.z*=mix(mix(wide,1.,far),1.,creature.y);
    // Feathers are rounded at the tip.
    q.z*=1.-creature.z*.6*smoothstep(.86,1.,far);
    p=root+x*q.x+y*q.y+z*q.z;
    // Veils ripple and long feathers bend.
    p+=creature.x*y*.13*far*far*sin(creature.w*1.3-4.*far+root.x*3.+n*.09);
    p+=creature.z*vec3(0.,1.,0.)*far*far*size.x*.16*-cos(flap-.5)*step(id,119.5);
    face=x*normal.x+y*normal.y+z*normal.z;
    p=(stand*vec4(sway(p),1.)).xyz;
    face=normalize(mat3(stand)*face);
    // They leave the strand one after the other, in a spiral.
    float lag=.6*fract(id*.61803),here=smoothstep(lag,lag+.4,omen.x),loose=1.-here;
    float g=5.*here+id*.4;
    p+=loose*(vec3(2.2*cos(g),-4.6*loose,1.6*sin(g))+vec3(2.*A.x,A.y,0.));
    float level=beat(note);
    lie=vec4(far,normal.y,level,here);
    hue=vec4(mix(dye[0],dye[2],step(.5,fract(id*.5))),dark?1.:0.);
    // The flight feathers of a crane are black.
    if(creature.z>.5)hue.w=id<120.&&n<28.?smoothstep(.45,.75,n/27.):0.;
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
    c+=hue.rgb*1.1*(1.-lie.w);
    gl_FragColor=vec4(c,1.);
  `,
    },
  );

  const basis = new T.Matrix4(),
    turn = new T.Matrix4(),
    size = new T.Vector3(),
    spot = new T.Vector3(),
    q = new T.Quaternion();
  return {
    place(camera, omen) {
      if (omen.x <= 0) return;
      const t = omen.y;
      // Fish until 5.5 s, reptile until 10, then a bird that flies off.
      const a = smooth((t - 5.2) / 1.7),
        b = smooth((t - 10) / 1.7);
      const form = [1 - a, a * (1 - b), b];
      u.creature.value.set(...form, t * mix(4.4, 3.4, a) + 2.2 * Math.max(0, t - 10) * b);
      for (let i = 0; i < 9; i++)
        u.stations.value[i].set(
          ...[0, 1, 2, 3].map((j) => form.reduce((sum, f, k) => sum + f * bodies[k][i][j], 0)),
        );
      const away = smooth((t - 14.4) / 4);
      spot.set(
        0.35 * Math.sin(0.5 * t) - 0.25 * a * (1 - b) - 4 * away * away,
        0.5 + 0.14 * Math.sin(0.9 * t) - 0.35 * a * (1 - b) + 0.45 * b + 3 * away,
        -8.6 - 9 * away,
      );
      const scale = 2.15 * (1 - 0.1 * a * (1 - b)) * (1 - 0.06 * b);
      q.setFromEuler(
        new T.Euler(
          0.1 + 0.08 * Math.sin(0.6 * t) + 0.62 * b,
          0.3 * Math.sin(0.4 * t - 0.5) * (1 - 0.6 * b) + 0.42 * b + 0.9 * away,
          0.05 * Math.sin(t) + 0.16 * b,
        ),
      );
      basis.compose(spot, q, size.setScalar(scale));
      u.stand.value.multiplyMatrices(turn.copy(camera.matrixWorld), basis);
    },
  };
}
