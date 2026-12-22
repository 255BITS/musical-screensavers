import * as T from 'three';
import { uniform } from '../world.js';
import { clamp, mix } from '../random.js';
import { batch, sheet } from './stage.js';
import { landGLSL } from './terrain-land.js';

// Head and hand are solids. Every corner of a mesh is moved in to the surface of
// a distance function, and the same function gives each pixel its normal, so
// they can blink, speak and grasp, and cost no more than their outline.
const solidsGLSL = /* glsl */ `
float ball(vec3 p,vec3 c,vec3 r){p=(p-c)/r;float k=length(p);return (k-1.)*min(r.x,min(r.y,r.z))*mix(1.,k,.35);}
float rod(vec3 p,vec3 a,vec3 b,float r0,float r1){
  vec3 d=b-a;p-=a;
  float h=clamp(dot(p,d)/dot(d,d),0.,1.);
  return length(p-d*h)-mix(r0,r1,h);
}
float join(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float carve(float a,float b,float k){return -join(-a,-b,k);}
`;

// The face looks along z, the crown is up, half its height is 1.
export const headSize = 6.3;
const headGLSL = /* glsl */ `
${landGLSL}
${solidsGLSL}
uniform mat3 headTurn;
uniform vec4 mood;   // left eye, right eye, smile, open mouth
uniform vec4 gaze;   // where the eyes look, how round the cheeks are, 0
uniform vec3 skin,locks;
vec3 fromHead(vec3 q){return headAt+headTurn*(q*${headSize.toFixed(2)});}
float hair(vec3 p,vec3 s){
  // A full head of it behind the ears, and a lock before them.
  float d=ball(p,vec3(0.,.06,-.36),vec3(.86,.84,.66));
  return join(d,rod(s,vec3(.68,.42,.22),vec3(.75,.0,.2),.11,.02),.08);
}
float face(vec3 p,vec3 s){
  float d=ball(p,vec3(0.,.2,-.1),vec3(.8,.82,.86));
  d=join(d,ball(p,vec3(0.,-.2,.16),vec3(.7,.64,.68)),.3);
  d=join(d,ball(s,vec3(.37,-.27,.44),vec3(.3,.27,.3+.03*gaze.z)),.2);
  d=join(d,ball(p,vec3(0.,-.69-.05*mood.w,.46),vec3(.2,.14,.2)),.22);
  // Sockets, and the lids that lie in them.
  d=carve(d,-ball(s,vec3(.29,.08,.92),vec3(.2,.13,.13)),.2);
  d=join(d,ball(s,vec3(.29,.02,.62),vec3(.2,.17,.185)),.04);
  float nose=rod(p,vec3(0.,.12,.77),vec3(0.,-.1,.9),.05,.075);
  nose=join(nose,ball(p,vec3(0.,-.12,.94),vec3(.115,.095,.12)),.08);
  nose=join(nose,ball(s,vec3(.075,-.155,.84),vec3(.055,.05,.07)),.05);
  d=join(d,nose,.09);
  float up=.035*mood.z;
  float lip=rod(s,vec3(0.,-.405,.835),vec3(.15+.04*mood.z,-.4+up,.75),.034,.012);
  lip=join(lip,rod(s,vec3(0.,-.465-.09*mood.w,.825),vec3(.11+.03*mood.z,-.435+up-.05*mood.w,.765),.044,.016),.02);
  d=join(d,lip,.05);
  d=carve(d,-ball(p,vec3(0.,-.435-.045*mood.w,.88),vec3(.03+.09*mood.w,.004+.075*mood.w,.16)),.03);
  d=join(d,rod(p,vec3(0.,-.5,-.1),vec3(-0.,-1.5,-.34),.4,.44),.12);
  float ear=ball(s,vec3(.8,-.05,-.04),vec3(.075,.2,.14));
  ear=carve(ear,-ball(s,vec3(.89,-.04,-.01),vec3(.06,.13,.085)),.04);
  return join(d,ear,.05);
}
float head(vec3 p){vec3 s=vec3(abs(p.x),p.yz);return join(face(p,s),hair(p,s),.02);}
`;

function headMesh() {
  const g = new T.SphereGeometry(1, 150, 120);
  // Its poles are the ears, and the rows are closest across the face.
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getY(i), p.getX(i), p.getZ(i));
  return g;
}

export function sleeper(w) {
  const u = w.uniforms;
  Object.assign(u, {
    headTurn: uniform(new T.Matrix3()),
    mood: uniform(new T.Vector4()),
    gaze: uniform(new T.Vector4()),
  });
  const shading = /* glsl */ `
  vec3 warmSkin(vec3 base,vec3 p,vec3 n,float open){
    // Light goes a little way into skin and comes out red.
    vec3 k=normalize(KEY);
    float d=dot(n,k),day=1.-night;
    vec3 wrap=smoothstep(vec3(-.42,-.3,-.25),vec3(1.),vec3(d));
    vec3 v=normalize(cameraPosition*vec3(hand,1.,1.)-p);
    vec3 l=moonlight*wrap*.86*(.03+.97*day)+(mist*.5+skyHigh)*open*(.5+.3*n.y+.2*n.z)*(.42+.58*day);
    float rim=pow(1.-sat(dot(n,v)),3.)*sat(.5-n.z+.4*n.y);
    l+=moonlight*rim*(.35+.45*day);
    return base*l;
  }`;
  batch(
    w,
    headMesh(),
    1,
    /* glsl */ `
    vec3 way=normalize(position);
    float r=1.32;
    for(int i=0;i<20;i++)r-=head(way*r)*.85;
    q0=way*r;
    own=fromHead(q0);
    p=own;p.x*=hand;
  `,
    {
      code: headGLSL + 'varying vec3 q0,own;',
      fragmentCode: headGLSL + shading + 'varying vec3 q0,own;',
      fragment: /* glsl */ `
    vec3 q=q0,s=vec3(abs(q.x),q.yz);
    const vec2 e=vec2(1.,-1.);
    const float h=.006;
    vec3 n=normalize(e.xyy*head(q+h*e.xyy)+e.yyx*head(q+h*e.yyx)+e.yxy*head(q+h*e.yxy)+e.xxx*head(q+h*e.xxx));
    float open=sat(.35+3.2*head(q+n*.2))*sat(.5+7.*head(q+n*.07));
    float px=length(fwidth(q.xy))*.6;
    vec3 c;
    float strands=hair(q,s)-face(q,s);
    if(strands<0.){
      vec2 g=vec2(atan(q.x,q.z)*22.+4.*q.y,q.y*2.);
      float lock_=noise(g*vec2(1.7,1.));
      n=normalize(n+vec3(lock_-.5,0.,0.)*.7);
      vec3 m=normalize(headTurn*n);
      c=warmSkin(locks*(.55+.8*lock_),own,m,open);
      vec3 v=normalize(cameraPosition*vec3(hand,1.,1.)-own);
      c+=moonlight*locks*1.3*pow(sat(dot(m,normalize(v+normalize(KEY)))),14.)*lock_*(1.-.9*night);
    }else{
      vec3 m=normalize(headTurn*n);
      vec3 base=skin;
      // Blood in the cheeks, the nose, the ears and round the lids.
      float blush=.5*bell(length((s.xy-vec2(.42,-.24))*vec2(1.,1.25))*4.2)+.35*bell(length(q-vec3(0.,-.13,.95))*7.)+.5*smoothstep(.74,.84,s.x)+.25*bell(length((s.xy-vec2(.29,-.02))*vec2(1.,1.6))*5.);
      base=mix(base,base*vec3(1.15,.52,.5),blush*step(-.3,q.z));
      // Freckles.
      vec2 cell=floor(q.xy*24.),dot_=fract(q.xy*24.)-.5;
      float fr=hash21(cell+3.);
      base*=1.-.32*step(.68,fr)*smoothstep(.2,.1,length(dot_-.5*(vec2(fr*7.-floor(fr*7.),fr*11.-floor(fr*11.))-.5)))*bell((q.y+.12)*5.)*smoothstep(.62,.4,s.x)*step(.4,q.z);
      float front=step(.3,q.z);
      // Lips, darker where they meet.
      float corner=.2+.05*mood.z,up=.035*mood.z*sq(s.x/.15);
      float lips=smoothstep(.1,.035,length((s.xy-vec2(.0,-.432+up-.04*mood.w))*vec2(.5,1.)))*smoothstep(corner,.09,s.x)*front;
      base=mix(base,base*vec3(.98,.4,.42),lips*.75);
      c=warmSkin(base,own,m,open);
      float gap=smoothstep(px,-px,abs(s.y+.432-up*1.2+.045*mood.w)-.006-.075*mood.w*sqrt(sat(1.-sq(s.x/.12))))*smoothstep(corner,corner-.05,s.x)*front;
      c=mix(c,vec3(.09,.012,.02),gap*.85);
      // Eyes: a line with lashes when shut.
      vec2 k=vec2(s.x-.29,q.y-.02);
      float lid=q.x<0.?mood.x:mood.y;
      float in_=smoothstep(.185,.17,abs(k.x))*front;
      float low=-.07+1.5*k.x*k.x,high=mix(low,.125-3.3*k.x*k.x,lid);
      vec3 ink=mix(vec3(.03,.012,.02),locks*.12,.5);
      if(lid>.02){
        vec2 look=clamp(gaze.xy,vec2(-.075,-.045),vec2(.075,.05));
        look.x*=q.x<0.?-1.:1.;
        vec2 i=vec2(k.x,k.y-.015)-look;
        float l=length(i);
        vec3 white=vec3(.93,.9,.9)*(.35+.65*smoothstep(high+.01,high-.07,k.y))*(.72-.45*night);
        vec3 iris=mix(dye[0]*.5+.03,dye[0]*1.2+.1,smoothstep(.04,.088,l)*sat(.6-6.*i.y))*(.75+.4*sin(atan(i.y,i.x)*26.)*.4);
        iris*=smoothstep(.1,.082,l)*.9+.1;
        vec3 ball_=mix(white,iris,smoothstep(px,-px,l-.093));
        ball_=mix(ball_,vec3(.006),smoothstep(px,-px,l-.045));
        ball_*=.55+.45*smoothstep(0.,.05,high-k.y);
        ball_+=vec3(1.5)*smoothstep(px,-px,length(i-vec2(-.032,.04)*vec2(q.x<0.?-1.:1.,1.))-.02)+.5*smoothstep(px,-px,length(i-vec2(.035,-.035)*vec2(q.x<0.?-1.:1.,1.))-.01);
        c=mix(c,ball_,smoothstep(px,-px,max(k.y-high,low-k.y))*in_);
        c=mix(c,c*vec3(.75,.45,.42),smoothstep(.012+px,.0,abs(k.y-low))*in_*.7);
        // The fold above the open eye.
        c*=1.-.3*smoothstep(.014,0.,abs(k.y-high-.05*lid))*in_*lid;
      }
      float thick=.013*(1.-sq(k.x/.19)*.7);
      float line=smoothstep(px,-px,abs(k.y-high)-thick)*in_;
      // Lashes point down on a shut lid and up on an open one.
      float to=lid>.5?1.:-1.,reach=(k.y-high)*to;
      float comb=abs(fract((k.x-reach*.9*k.x/.12)*24.+.5)-.5)/24.;
      float lash=smoothstep(px,-px,comb-.0085*(1.-reach/.075))*step(0.,reach)*smoothstep(.075+px,.07,reach)*step(.02,abs(k.x)+.02)*smoothstep(.2,.17,abs(k.x));
      c=mix(c,ink,max(line,lash*mix(1.,.8,lid))*front);
      // Brows.
      vec2 b=vec2(s.x-.3,q.y-.24-.05*max(mood.x,mood.y)+.02);
      float arch=b.y+1.1*b.x*b.x;
      float brow=smoothstep(px,-px,abs(arch)-.022*(1.-sq(b.x/.19)*.7)-.006*sin(b.x*160.+b.y*90.))*step(abs(b.x),.19)*front;
      c=mix(c,mix(c,locks*.4,.8),brow);
    }
    c+=skin*lamp(own)*.6;
    gl_FragColor=vec4(hazy(c,own),1.);
  `,
    },
  );
  cap(w);
  pillow(w);
}

// A nightcap that hangs over the pillow, with a bobble at its end.
function cap(w) {
  const curve = /* glsl */ `
  ${headGLSL}
  // The middle of the cap from the brim to the tip, and its width.
  uniform vec3 tip[4];
  vec4 cone(float v){
    float a=1.-v;
    vec3 c=a*a*a*tip[0]+3.*a*a*v*tip[1]+3.*a*v*v*tip[2]+v*v*v*tip[3];
    float r=.93*sqrt(1.-sq(min(1.,v/.98)))*(1.-.62*smoothstep(.0,.75,v));
    return vec4(c,r*(1.+.03*sin(v*19.)));
  }
  vec3 wall(float a,float v){
    vec4 c=cone(v);
    vec3 d=cone(min(1.,v+.01)).xyz-cone(max(0.,v-.01)).xyz;
    d=normalize(d);
    vec3 x=normalize(vec3(1.,0.,0.)-d*d.x),y=cross(d,x);
    return c.xyz+(x*cos(a)*1.0+y*sin(a)*.98)*c.w*(1.+.035*sin(5.*a+9.*v)*smoothstep(0.,.3,v));
  }`;
  const uniforms = w.uniforms;
  uniforms.tip = uniform([
    new T.Vector3(0, 0.44, -0.06),
    new T.Vector3(0.02, 1.35, -0.1),
    new T.Vector3(0.35, 1.75, -0.35),
    new T.Vector3(1.15, 1.35, -0.2),
  ]);
  sheet(
    w,
    1,
    90,
    90,
    /* glsl */ `
    float a=st.x*tau,v=st.y;
    vec3 q=wall(a,v),da=wall(a+.03,v)-q,dv=wall(a,min(1.,v+.01))-wall(a,max(0.,v-.01));
    vec3 n=normalize(cross(da,dv));
    vec4 mid=cone(v);
    if(dot(n,q-mid.xyz)<0.)n=-n;
    facing=headTurn*n;own=fromHead(q);where=vec2(a,v);
    p=own;p.x*=hand;
  `,
    {
      code: curve + 'varying vec3 own,facing;varying vec2 where;',
      fragmentCode: curve + 'varying vec3 own,facing;varying vec2 where;',
      fragment: /* glsl */ `
    vec3 n=normalize(facing);
    float v=where.y,px=fwidth(v);
    // Knitted: two colors in rings, a row of small hearts between.
    float ring=fract(v*7.+.5);
    vec3 c=mix(patches[1],patches[5]*.95,smoothstep(-px*7.,px*7.,abs(ring-.5)-.25));
    vec2 k=vec2(where.x*36./tau*1.5,v*88.);
    float knit=abs(fract(k.x+.5*abs(fract(k.y)-.5))-.5)*2.,near=1.-smoothstep(.15,.6,max(fwidth(k.x),fwidth(k.y)));
    c*=1.-.3*knit*knit*near;
    float open=.55+.45*n.y*.5+.25;
    gl_FragColor=vec4(hazy(lit(c,own,n,open,.95),own),1.);
  `,
    },
  );
  // Brim and bobble, of curly wool.
  const wool = {
    code: curve + 'varying vec3 own,facing;varying vec2 where;',
    fragmentCode: curve + 'varying vec3 own,facing;varying vec2 where;',
    fragment: /* glsl */ `
    vec3 n=normalize(facing);
    float f=noise(where*1.)*.6+noise(where*2.3+7.)*.4;
    n=normalize(n+.55*vec3(f-.5,noise(where*1.4+3.)-.5,0.));
    vec3 c=patches[5]*(.62+.6*f);
    gl_FragColor=vec4(hazy(lit(c,own,n,.8+.3*n.y,1.),own),1.);
  `,
  };
  sheet(
    w,
    1,
    160,
    22,
    /* glsl */ `
    float a=st.x*tau,b=st.y*tau;
    vec3 out1=vec3(cos(a),0.,sin(a));
    float fluff=.135+.03*noise(vec2(a*9.,b*2.))+.012*sin(a*31.+3.*sin(b));
    vec3 mid=vec3(0.,.47,-.07)+vec3(out1.x*.86,-.1*out1.z,out1.z*.93);
    vec3 n=out1*cos(b)+vec3(0.,1.,0.)*sin(b);
    own=fromHead(mid+n*fluff);facing=headTurn*n;where=vec2(a*26.,b*5.);
    p=own;p.x*=hand;
  `,
    wool,
  );
  sheet(
    w,
    1,
    48,
    32,
    /* glsl */ `
    float a=st.x*tau,b=st.y*pi;
    vec3 n=vec3(cos(a)*sin(b),cos(b),sin(a)*sin(b));
    own=fromHead(tip[3])+n*1.75*(.93+.16*noise(vec2(a*8.,b*8.))+.05*punch.x);
    facing=n;where=vec2(a*9.,b*9.);
    p=own;p.x*=hand;
  `,
    wool,
  );
}

function pillow(w) {
  // A bag: flat at the rim, full in the middle, with four ears.
  const form = /* glsl */ `
  vec3 bag(vec2 g,float side_){
    vec2 e=abs(g);
    float full=pow(max(0.,(1.-sq(sq(e.x)))*(1.-sq(sq(e.y)))),.42);
    vec2 q=g*(1.-.13*(1.-e.yx*e.yx));
    vec3 v=vec3(q.x*9.4,side_*full*(2.9+.25*fieldAt(neuralA,field1,16,g*2.3+4.).x),q.y*8.6);
    // His head presses it in.
    vec3 c=v;
    float a=.2;c.xy=mat2(cos(a),sin(a),-sin(a),cos(a))*c.xy;
    c+=vec3(17.6,2.9,-2.2);
    vec3 d=c-headAt;float l=length(d);
    float r=5.6;
    if(l<r+1.6&&side_>0.)c=headAt+d/l*mix(r+.0,l,smoothstep(r-2.5,r+1.6,l));
    return c;
  }`;
  sheet(
    w,
    2,
    110,
    90,
    /* glsl */ `
    float s=id<.5?1.:-1.;
    vec2 g=2.*st-1.;
    g=g*(1.5-.5*g*g);
    vec3 a=bag(g,s),dx=bag(g+vec2(.015,0.),s)-a,dz=bag(g+vec2(0.,.015),s)-a;
    own=a;facing=normalize(cross(dz,dx))*s;
    if(facing.y*s<0.)facing=-facing;
    where=vec3(g,s);
    p=own;p.x*=hand;
  `,
    {
      code: landGLSL + form + 'varying vec3 own,facing,where;',
      fragmentCode: landGLSL + 'varying vec3 own,facing,where;',
      fragment: /* glsl */ `
    vec3 n=normalize(facing);
    vec2 g=where.xy;
    vec4 fold=fieldAt(neuralA,field1,16,g*4.2),deep=fieldAt(neuralB,field2,8,g*2.1);
    float rim=1.-max(abs(g.x),abs(g.y));
    n=normalize(n+vec3(fold.x,0.,fold.y)*.2+vec3(deep.z,0.,deep.x)*.14);
    float px=fwidth(rim);
    vec3 c=vec3(.72,.73,.9)*(.75+.25*smoothstep(0.,.12,rim));
    c=mix(c,patches[2],smoothstep(px,-px,rim-.006));
    c=mix(c,patches[2],.75*smoothstep(px,-px,abs(rim-.085)-.004)*step(.3,fract((abs(g.x)>abs(g.y)?g.y:g.x)*26.)));
    float open=under(own,n)*(.6+.4*sat(n.y+.5));
    gl_FragColor=vec4(hazy(lit(c,own,n,open,mix(.3,1.,under(own,normalize(KEY)))),own),1.);
  `,
    },
  );
}

// What he breathes out: letters, as everybody knows.
export function snore(w) {
  const mesh = sheet(
    w,
    4,
    1,
    1,
    /* glsl */ `
    float age=fract(.15*clock+id*.25);
    vec3 from=fromHead(vec3(0.,-.42,1.05));
    own=from+mix(vec3(-.6,1.,1.2),vec3(-3.4,3.4,-1.),rolled)+vec3(-3.2*age+1.1*sin(5.*age+id),9.5*age,2.*age);
    float size=(.55+1.5*age)*(1.+.12*punch.x);
    vec2 q=turn(.2+.25*sin(4.*age+2.*id))*((st-.5)*2.4*size);
    p=own+vec3(q,0.);p.x*=hand;
    if(hand<0.)st.x=1.-st.x;
    st=(st-.5)*2.4;
    // The letters read the right way round on either side.
    paint=mix(patches[5],patches[2],age);
    alpha=smoothstep(.5,.9,snoring)*smoothstep(0.,.12,age)*smoothstep(1.,.65,age);
  `,
    {
      order: 6,
      code: headGLSL + 'uniform float snoring;varying vec3 own;',
      fragmentCode: landGLSL,
      material: { transparent: true, depthWrite: false },
      fragment: /* glsl */ `
      vec2 q=abs(st)-vec2(.55,.6);
      float k=clamp(dot(st+vec2(.55,.6),vec2(1.1,1.2))/2.65,0.,1.);
      float slash=length(st+vec2(.55,.6)-k*vec2(1.1,1.2));
      float bars=length(vec2(max(q.x,0.),abs(st.y)-.6)),d=min(bars,slash),f=fwidth(d);
      float ink=smoothstep(f,-f,d-.17);
      float dash=step(.3,fract((st.x+st.y)*4.))*smoothstep(f,-f,d-.02);
      vec3 c=paint*(1.15-.5*smoothstep(.08,.17,d))*(1.-.8*night)*moonlight*.75;
      gl_FragColor=vec4(mix(c,c*.45,dash),ink*alpha);
    `,
    },
  );
  w.uniforms.snoring = uniform(1);
  w.updates.push(() => (mesh.visible = w.uniforms.snoring.value > 0.5));
}

// The hand. Its frame: fingers along y, the palm looks along z, the thumb is at
// +x. Each finger is a chain of three bones.
const roots = [
  [0.2, 0.5, 0.42, 0.075],
  [0.07, 0.54, 0.46, 0.078],
  [-0.06, 0.52, 0.43, 0.075],
  [-0.185, 0.46, 0.34, 0.066],
];
const relaxed = [0.25, 0.35, 0.45, 0.55],
  curled = [0.72, 0.95, 1.1, 1.2];
export class Hand {
  constructor() {
    this.bones = Array.from({ length: 20 }, () => new T.Vector4());
    this.pinch = 0;
    this.pose(0);
  }
  pose(pinch) {
    roots.forEach(([x, y, length, r], i) => {
      let angle = mix(relaxed[i], curled[i], pinch) * 0.75,
        py = y,
        pz = 0.02;
      for (let j = 0; j < 4; j++) {
        this.bones[4 * i + j].set(x + 0.02 * j * (i - 1.2) * (pinch - 1), py, pz, r * (1 - 0.09 * j));
        const step = length * [0.44, 0.31, 0.25, 0][j];
        py += step * Math.cos(angle);
        pz += step * Math.sin(angle);
        angle += mix(relaxed[i], curled[i], pinch) * (j ? 0.55 : 0.75);
      }
    });
    // The thumb comes across to meet the first finger.
    const k = pinch;
    [
      [0.17, 0.12, 0.04, 0.105],
      [mix(0.36, 0.33, k), 0.27, mix(0.1, 0.17, k), 0.092],
      [mix(0.5, 0.36, k), mix(0.43, 0.42, k), mix(0.15, 0.28, k), 0.085],
      [mix(0.58, 0.28, k), mix(0.57, 0.55, k), mix(0.17, 0.37, k), 0.072],
    ].forEach((v, j) => this.bones[16 + j].set(...v));
  }
  // Where thumb and finger meet.
  tip(out) {
    const a = this.bones[3],
      b = this.bones[19];
    return out.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  }
}
export const handSize = 6.4;

export function arm(w, hand) {
  Object.assign(w.uniforms, {
    bones: uniform(hand.bones),
    handTurn: uniform(new T.Matrix3()),
    handAt: uniform(new T.Vector3()),
    sleeve: uniform([new T.Vector3(), new T.Vector3(), new T.Vector3()]),
  });
  const code = /* glsl */ `
  ${landGLSL}
  ${solidsGLSL}
  uniform vec4 bones[20];
  uniform mat3 handTurn;
  uniform vec3 handAt,skin,sleeve[3];
  float paw(vec3 p){
    float d=ball(p,vec3(.01,.3,0.),vec3(.27,.31,.12));
    d=join(d,rod(p,vec3(0.,-.1,0.),vec3(.0,.12,0.),.13,.16),.12);
    d=join(d,ball(p,vec3(.17,.2,.06),vec3(.11,.17,.1)),.1);
    float f=1e3;
    for(int i=0;i<5;i++){
      float k=1e3;
      for(int j=0;j<3;j++){vec4 a=bones[4*i+j],b=bones[4*i+j+1];k=join(k,rod(p,a.xyz,b.xyz,a.w,b.w),.03);}
      f=min(f,k);
    }
    return join(d,f,.07);
  }
  vec3 pull(vec3 p){
    const vec2 e=vec2(1.,-1.);const float h=.004;
    return normalize(e.xyy*paw(p+h*e.xyy)+e.yyx*paw(p+h*e.yyx)+e.yxy*paw(p+h*e.yxy)+e.xxx*paw(p+h*e.xxx));
  }`;
  const vary = 'varying vec3 q0,own;varying vec2 nail;';
  const flesh = sheet(
    w,
    6,
    28,
    34,
    /* glsl */ `
    float a=st.x*tau;
    vec3 q;
    int f=int(id);
    if(f==5){
      float b=st.y*pi;
      q=vec3(.01,.22,0.)+vec3(.31*cos(a)*sin(b),-.44*cos(b),.17*sin(a)*sin(b));
    }else{
      // Round the finger, and closed over its tip.
      float t=min(3.,st.y*3.6),over=max(0.,st.y*3.6-3.)/.6;
      int j=min(2,int(t));
      vec4 A0=bones[4*f+j],B0=bones[4*f+j+1];
      vec4 m=mix(A0,B0,t-float(j));
      vec3 d=normalize(B0.xyz-A0.xyz),x=normalize(cross(d,vec3(.1,.2,1.))),y=cross(x,d);
      q=m.xyz+m.w*(cos(over*1.57)*(x*cos(a)+y*sin(a))+sin(over*1.57)*d);
    }
    for(int i=0;i<3;i++)q-=pull(q)*paw(q);
    q0=q;own=handAt+handTurn*(q*${handSize.toFixed(2)});
    p=own;p.x*=hand;
  `,
    {
      code: code + 'varying vec3 q0,own;',
      fragmentCode: code + 'varying vec3 q0,own;',
      fragment: /* glsl */ `
    vec3 g=pull(q0),n=normalize(handTurn*g);
    vec3 base=skin;
    // Nails and knuckles.
    for(int i=0;i<5;i++){
      vec4 a=bones[4*i+2],b=bones[4*i+3];
      vec3 d=normalize(b.xyz-a.xyz);
      vec3 rel=q0-b.xyz-d*b.w*.1;
      vec3 outward=normalize(cross(d,vec3(i==4?0.:1.,i==4?.4:0.,i==4?1.:0.)));
      if(i<4)outward=vec3(0.,-d.z,d.y)*-1.;
      float up=dot(rel,outward),along=dot(rel,d),side_=length(rel-outward*up-d*along);
      float nail=smoothstep(.05,.044,length(vec2(side_,along*.8)))*step(b.w*.35,up);
      base=mix(base,base*vec3(1.12,.8,.78)+.06,nail);
      base=mix(base,base*vec3(1.1,.62,.58),.5*bell(length(q0-b.xyz)*11.));
      base*=1.-.12*bell(length(q0-bones[4*i+1].xyz)*17.);
    }
    vec3 k=normalize(KEY);
    float day=1.-night;
    vec3 wrap=smoothstep(vec3(-.55,-.28,-.2),vec3(1.),vec3(dot(n,k)));
    vec3 v=normalize(cameraPosition*vec3(hand,1.,1.)-own);
    float open=sat(.3+4.5*paw(q0+g*.15));
    float rim=pow(1.-sat(dot(n,v)),3.);
    vec3 l=moonlight*wrap*.86*(.05+.95*day)+(mist*.5+skyHigh)*open*(.6+.4*n.y)*(.25+.75*day)+moonlight*rim*.5*(.2+.8*day);
    vec3 c=base*l+base*lamp(own);
    gl_FragColor=vec4(hazy(c,own),1.);
  `,
    },
  );
  const cloth = sheet(
    w,
    1,
    40,
    70,
    /* glsl */ `
    float v=st.y,a=st.x*tau,b=1.-v;
    vec3 c=b*b*sleeve[0]+2.*b*v*sleeve[1]+v*v*sleeve[2];
    vec3 d=normalize(2.*b*(sleeve[1]-sleeve[0])+2.*v*(sleeve[2]-sleeve[1])+1e-4);
    vec3 x=normalize(cross(d,vec3(.13,.2,1.))),y=cross(x,d);
    // Wide at the wrist, with folds at the elbow, turned in at the end.
    float r=mix(2.1,1.55,v)+.38*smoothstep(.86,.9,v)+.13*sin(v*38.+2.*sin(a))*bell((v-.5)*2.4);
    r*=(1.-.45*smoothstep(.985,1.,v))*smoothstep(-.02,.03,v);
    vec3 n=x*cos(a)+y*sin(a);
    own=c+n*r;facing=normalize(n-d*.3*cos(v*38.)*bell((v-.5)*2.4));where=vec2(a,v*length(sleeve[2]-sleeve[0]));
    alpha=v;
    p=own;p.x*=hand;
  `,
    {
      code: code + 'varying vec3 own,facing;varying vec2 where;',
      fragmentCode: code + 'varying vec3 own,facing;varying vec2 where;',
      fragment: /* glsl */ `
    float x=fract(where.x/tau*10.),px=fwidth(where.x)*10./tau;
    vec3 c=mix(patches[5],patches[1],smoothstep(-px,px,.17-abs(x-.5)));
    if(alpha>.87)c=patches[1]*(1.-.4*smoothstep(.02,.0,abs(alpha-.885)));
    gl_FragColor=vec4(hazy(lit(c,own,normalize(facing),.85,1.),own),1.);
  `,
    },
  );
  return [flesh, cloth];
}

// Which way the head points. turn 0: on his back, 1: toward us.
const x = new T.Vector3(),
  y = new T.Vector3(),
  z = new T.Vector3();
export function headPose(matrix, turned, nod) {
  const lean = 0.42 + 0.12 * turned + nod;
  y.set(Math.cos(lean), Math.sin(lean), 0);
  x.set(-y.y, y.x, 0);
  const a = mix(1.22, 0.1, clamp(turned));
  z.set(0, 0, Math.cos(a)).addScaledVector(x, Math.sin(a));
  x.crossVectors(y, z);
  return matrix.set(x.x, y.x, z.x, x.y, y.y, z.y, x.z, y.z, z.z);
}
