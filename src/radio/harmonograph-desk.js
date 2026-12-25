import * as T from 'three';
import { backdrop, batch, sheet } from './stage.js';
import { uniform } from '../world.js';
import { clamp, mix, TAU } from '../random.js';

// A desk at night with one lamp on it, and the instrument: an arm with three
// pens that two pendulums swing about.
export const inkGLSL = /* glsl */ `
  uniform vec3 inks[7];
  uniform vec2 dusk; // the lamp turned down: how far its light still reaches, how much
  uniform vec4 penRoom; // where the title is written: from, to, far edge, how much
  // Old ink pales where the title is being written, and comes back after.
  float written(vec3 p){
    return 1.-.93*penRoom.w*smoothstep(penRoom.z-.35,penRoom.z+.15,p.z)*smoothstep(.5,0.,max(penRoom.x-p.x,p.x-penRoom.y))
      *(1.-smoothstep(.03,.3,p.y));
  }
  // The lamp stands to the left in front, the window behind.
  float unlit(vec3 p){return dusk.y*smoothstep(dusk.x-.6,dusk.x+1.5,length((p.xz-vec2(0.,.15))*vec2(.8,1.)));}
  // What is inked on the sheet sinks into its dark where the lamp has left it.
  float seen(vec3 p){return 1.-.72*unlit(p);}
  float lampAt(vec3 p){
    vec2 q=(p.xz-vec2(-.6,.2))*vec2(.125,.175);
    float low=unlit(p);
    return 1.16/(1.+2.6*dot(q,q)*dot(q,q)+1.1*dot(q,q))*(1.-.955*low);
  }
  uniform vec4 fire; // a burning line on the sheet: x, z, how much, how far
  vec3 lamplit(vec3 c,vec3 p){
    vec2 to=p.xz-fire.xy;
    return c*(vec3(1.,.40,.13)*.30*fire.z/sq(1.+dot(to,to)/sq(1.25*fire.w))+lampAt(p)*vec3(1.10,.90,.66)*(1.+.06*lightLevel.x)+vec3(.030,.040,.075));
  }
`;
// The hills outside, in the direction of view.
export const hill = (x) => -0.135 + 0.022 * Math.sin(9 * x + 1) + 0.012 * Math.sin(23 * x);
export const windowGLSL = /* glsl */ `
  float pane(vec2 q){
    float side=abs(q.x+.04);
    return smoothstep(.37,.366,side)*smoothstep(-.215,-.211,q.y)*smoothstep(.006,.009,min(min(side,abs(side-.185)),abs(q.y-.06)));
  }
  vec3 moonlit(vec3 c){return c*vec3(.55,.72,1.25)*.75+vec3(.02,.035,.09);}
`;
const roomGLSL = /* glsl */ `
  // What is behind the desk: a window on a winter night between two bookcases.
  vec3 room(vec3 d,float clear){
    float far=max(.05,-d.z);vec2 q=d.xy/far;
    vec3 wall=vec3(.020,.017,.032)*(1.+.8*exp(-3.*abs(q.y+.1)));
    if(d.z>-.05)return wall;
    float side=abs(q.x+.04);
    float glass=smoothstep(.37,.362,side)*step(-.215,q.y);
    vec3 night=mix(vec3(.060,.10,.17),vec3(.006,.012,.035),smoothstep(-.2,.30,q.y));
    if(clear>.5)night+=vec3(.05,.07,.10)*smoothstep(.45,.8,fbm(q*vec2(5.,13.)+vec2(.02*clock,0.)))*smoothstep(-.15,.1,q.y);
    vec2 m=q-vec2(.17,-.02);
    night+=vec3(.9,.86,.7)*smoothstep(.034,.030,length(m))*(.8+.25*fbm(m*60.))+vec3(.13,.15,.19)*exp(-11.*length(m));
    float back=-.085+.03*sin(q.x*6.-1.)+.01*sin(q.x*17.);
    // Spires of a town with nobody up.
    float lot=floor(q.x*46.),in_=fract(q.x*46.)-.5,high=hash21(vec2(lot,4.));
    back+=high*high*.035+step(.72,high)*max(0.,.055-.13*abs(in_)*(1.+high));
    night=mix(night,vec3(.012,.018,.036),smoothstep(.002,-.002,q.y-back));
    float hill=-.135+.022*sin(q.x*9.+1.)+.012*sin(q.x*23.);
    night=mix(night,vec3(.085,.11,.17)*(.45+5.*max(0.,q.y+.2))*(.85+.3*fbm(q*vec2(14.,50.))),smoothstep(.003,-.003,q.y-hill));
    for(int i=0;i<3;i++){
      float s=34.+16.*float(i);if(clear<.5)break;vec2 g=q*s+vec2(.5*sin(.4*clock+float(i)),(1.+.3*float(i))*clock*.9);
      vec2 c=floor(g),o=pair(c+17.*float(i))*.6+.2;
      float flake=.035+.055*hash21(c+9.1);night+=vec3(.20,.24,.31)*smoothstep(flake,flake*.3,length(fract(g)-o))*step(.62,hash21(c+3.7))*(1.-.2*float(i));
    }
    // Bars of the window.
    float bar=min(abs(side-.0),abs(side-.185));
    bar=min(bar,abs(q.y-.06));
    night=mix(vec3(.03,.026,.04),night,smoothstep(.006,.009,bar));
    vec3 c=wall;
    // Backs of books, each its own height, color and gilding.
    float shelf=(q.y+.6)*7.2,row=floor(shelf),h=fract(shelf);
    float x=q.x*34.+row*3.7,n=floor(x),e=fract(x);
    float r=hash21(vec2(n,row)),tall=.62+.25*hash21(vec2(n,row+9.));
    vec3 book=mix(mix(vec3(.16,.08,.045),inks[1]*.7,step(.62,r)),inks[2]*.7,step(.84,r))*(.16+.20*hash21(vec2(n+5.,row)));
    book+=vec3(.16,.09,.03)*smoothstep(.05,.0,abs(h-.2*tall-.1))+vec3(.1,.055,.02)*smoothstep(.03,.0,abs(h-.75*tall));
    book*=smoothstep(0.,.18,e)*smoothstep(1.,.75,e)*step(h,tall)*step(.05,h);
    float lit=.35+.9*exp(-7.*max(0.,side-.42));
    c=mix(c,book*lit+vec3(.012,.008,.01),smoothstep(.43,.436,side));
    float frame=smoothstep(.43,.425,side)*(1.-glass);
    c=mix(c,vec3(.03,.022,.028),frame);
    return mix(c,night,glass);
  }
`;
const hash = /* glsl */ `vec2 pair(vec2 p){return vec2(hash21(p),hash21(p+31.7));}`;
// Half the size of the sheet of paper.
const size = [6.75, 3.95];

export function desk(w) {
  backdrop(w, inkGLSL + hash + roomGLSL + 'vec3 sky(vec3 d,vec2 xy){return room(d,1.);}');
  sheet(w, 1, 1, 1, 'p=vec3((st.x-.5)*44.,0.,mix(-6.6,11.,st.y));st=p.xz;', {
    order: 0,
    fragmentCode: inkGLSL + hash + roomGLSL,
    material: { depthWrite: false },
    fragment: /* glsl */ `
      vec2 q=st,s=vec2(${size.join()});
      // The sheet with its rough edge, and its shadow.
      float rag=.035*(fbm(q*3.2)-.5)+.02*(noise(q*17.)-.5);
      vec2 e=abs(q)-s,b=abs(q-vec2(.07,-.09))-s;
      float edge=max(e.x,e.y)+rag,px=max(fwidth(edge),.004);
      vec3 c=vec3(0.);
      // Under the sheet nobody sees the wood.
      if(edge>-px){
        // Walnut.
        float ring=fbm(q*vec2(.35,2.2)+vec2(3.,1.));
        float grain=.5+.5*sin(26.*ring+q.y*3.);
        vec3 wood=mix(vec3(.052,.023,.017),vec3(.125,.058,.034),grain*.55+.45*fbm(q*vec2(2.,26.)));
        vec3 v=normalize(cameraPosition-at),r=reflect(-v,vec3(0.,1.,0.));
        c=lamplit(wood*1.25,at)+room(normalize(r+vec3(.03*(ring-.5),0.,0.)),0.)*(.12+.5*pow(1.-v.y,4.));
        c*=1.-.6*smoothstep(.16,-.05,length(max(b,0.))+min(0.,max(b.x,b.y)));
      }
      vec4 pulp=fieldAt(neuralA,field1,16,q*.23+3.);
      float fiber=.5*fbm(q*9.)+.3*noise(q*vec2(60.,23.))+.2*noise(q*vec2(27.,80.));
      // Old vellum: yellowed, browned from the edge, foxed, stained by a cup and
      // by water, with the grain of the hide in it.
      float stain=fbm(q*.42+9.),age=smoothstep(1.7,-.05,-edge+1.1*(stain-.5));
      vec3 paper=mix(vec3(.60,.47,.295),vec3(.42,.30,.165),smoothstep(.3,.7,stain));
      paper*=(.90+.15*fiber+.03*pulp.x);
      paper=mix(paper,vec3(.21,.125,.062),.72*age*age);
      paper*=1.-.20*smoothstep(.62,.95,fbm(q*2.3+20.))-.22*smoothstep(.80,.92,noise(q*7.))*smoothstep(.5,.7,stain)-.16*smoothstep(.02,.0,abs(stain-.52))*smoothstep(.3,.7,fiber);
      float cup=abs(length(q-vec2(4.35,-2.0))-.62);
      paper*=1.-.26*smoothstep(.05,.0,cup)*smoothstep(.3,.6,noise(q*2.+3.));
      // A ruled frame, divided like the limb of an astrolabe.
      float inner=max(max(e.x,e.y)+.38,.62-length(abs(q)-s+.38));
      float ruled=smoothstep(px,0.,abs(inner)-.012)+.8*smoothstep(px,0.,abs(inner+.17)-.006);
      ruled+=smoothstep(px,0.,abs(length(abs(q)-s+.56)-.11)-.008)+smoothstep(px,0.,length(abs(q)-s+.56)-.035);
      float run_=(e.x>e.y?q.y:q.x)*8.,tick=abs(fract(run_)-.5),tw=fwidth(run_);
      float five=step(abs(mod(floor(run_)+.5,5.)-2.5),.6);
      ruled+=.75*smoothstep(tw,0.,tick-.05)*step(inner,0.)*step(-.085-.085*five,inner)*(1.-smoothstep(.5,1.1,tw));
      // Construction lines, scratched in and never inked: the great circles.
      float R=length(q-vec2(0.,.15)),fine=.6*smoothstep(px,0.,abs(R-2.95)-.005)+.6*smoothstep(px,0.,abs(R-3.12)-.004);
      float way=atan(q.y-.15,q.x)*(72./6.28318),aw=max(fwidth(way),.001);
      fine+=.6*smoothstep(aw,0.,abs(fract(way)-.5)-.03)*step(2.95,R)*step(R,3.12)*step(aw,.6);
      fine+=.3*(smoothstep(px,0.,abs(q.x)-.004)+smoothstep(px,0.,abs(q.y-.15)-.004)+smoothstep(px,0.,abs(abs(q.x)-(q.y-.15)*.577)-.004));
      fine+=.5*smoothstep(px,0.,abs(length(q-vec2(0.,1.35))-1.75)-.004);
      paper*=1.-.17*sat(fine)*step(inner,-.17);
      paper=mix(paper,vec3(.075,.038,.014),.86*sat(ruled)*(.75+.4*fiber));
      c=mix(c,lamplit(paper,at),smoothstep(px,-px,edge));
      gl_FragColor=vec4(c,1.);
    `,
  });
  // Three bottles, a color each.
  const bottle = new T.CylinderGeometry(1, 1, 1, 40, 30, true);
  const at = `vec3 stood(float k){return vec3(.95*(k-1.)+3.6,0.,-4.95-.22*abs(k-1.));}`;
  sheet(w, 3, 1, 1, 'vec3 o=stood(id);p=o+vec3((st.x-.5)*2.6+.5,.004,(st.y-.5)*2.6-.55);st=(st-.5)*2.6;', {
    order: 1,
    code: at,
    material: { transparent: true, depthWrite: false },
    fragment: `vec2 a=vec2(st.x*.77+st.y*-.64,st.x*.64+st.y*.77);gl_FragColor=vec4(.02,.01,.03,.62*exp(-3.2*a.x*a.x*2.4-1.1*a.y*a.y));`,
  });
  batch(
    w,
    bottle,
    3,
    /* glsl */ `
    float v=uv.y,r;
    r=v<.62?.36-.03*sq(v/.62):v<.74?mix(.33,.15,smoothstep(.62,.72,v)):v<.8?.15:v<.98?.2:.2*(1.-smoothstep(.98,1.,v));
    if(v<.03)r*=smoothstep(-.01,.03,v);
    float a=uv.x*tau;
    normal_=normalize(vec3(cos(a),v>.62&&v<.74?1.1:v>.97?3.:0.,sin(a)));
    p=stood(id)+vec3(cos(a)*r,v*.98,sin(a)*r);
    st=vec2(v,id);
  `,
    {
      order: 4,
      code: at + 'varying vec3 normal_;',
      fragmentCode: inkGLSL + hash + roomGLSL + 'varying vec3 normal_;',
      fragment: /* glsl */ `
      vec3 n=normalize(normal_),v=normalize(cameraPosition-at),l=normalize(vec3(-.42,1.,.5));
      vec3 ink=inks[int(st.y+.5)];
      float rim=pow(1.-sat(dot(n,v)),2.);
      vec3 c=ink*(.10+.4*sat(dot(n,l)))+ink*1.1*rim;
      if(st.x>.45&&st.x<.76)c=vec3(.12,.15,.2)*(.4+rim*2.);
      if(st.x<.42&&st.x>.12&&abs(at.x-(.95*(st.y-1.)+3.6))<.23&&n.z>0.)c=vec3(.42,.33,.20)*(.35+.6*sat(dot(n,l)));
      if(st.x>.79)c=vec3(.10,.045,.025)*(.4+1.5*sat(dot(n,l)));
      c=lamplit(c,at)+vec3(1.,.9,.7)*pow(sat(dot(n,normalize(l+v))),70.)*.6*min(1.,lampAt(at))+room(reflect(-v,n),0.)*.3;
      gl_FragColor=vec4(c,1.);
    `,
    },
  );
}

const bars = 18;
// Brass rods, pens and weights, all of them turned pieces between two points.
export function machine(w) {
  const u = w.uniforms;
  const vectors = () => uniform(Array.from({ length: bars }, () => new T.Vector4()));
  u.barA = vectors();
  u.barB = vectors();
  const code = 'uniform vec4 barA[' + bars + '],barB[' + bars + '];varying vec4 piece;varying vec3 normal_;';
  sheet(
    w,
    bars,
    12,
    1,
    /* glsl */ `
    vec4 A=barA[idx],B=barB[idx];
    vec3 a=vec3(A.x+.42*A.y,.008,A.z-.5*A.y),b=vec3(B.x+.42*B.y,.008,B.z-.5*B.y),d=b-a;
    float l=length(d);d/=max(l,1e-4);
    // The higher the rod, the softer its shadow; past its ends it dies away round.
    vec2 soft=A.w*1.3+.03+.07*vec2(A.y,B.y);
    float most=max(soft.x,soft.y);
    p=mix(a-d*most,b+d*most,st.x)+vec3(-d.z,0.,d.x)*(2.*st.y-1.)*most;
    if(B.w<0.)p=vec3(0.,-99.,0.);
    lie=vec4(mix(-most,l+most,st.x),(2.*st.y-1.)*most,l,0.);
    wide=vec3(soft,A.w);
  `,
    {
      order: 5,
      code: code + 'varying vec4 lie;varying vec3 wide;',
      fragmentCode: 'varying vec4 lie;varying vec3 wide;',
      material: { transparent: true, depthWrite: false },
      fragment: /* glsl */ `
        float soft=mix(wide.x,wide.y,sat(lie.x/max(lie.z,1e-4)));
        float away=length(vec2(max(0.,max(-lie.x,lie.x-lie.z)),lie.y));
        float dark=.55*sat(wide.z/max(soft-wide.z,.01)*1.7)*smoothstep(soft,soft*.08,away);
        gl_FragColor=vec4(.02,.012,.01,dark);`,
    },
  );
  batch(
    w,
    new T.CylinderGeometry(1, 1, 1, 28, 60, true),
    bars,
    /* glsl */ `
    vec4 A=barA[idx],B=barB[idx];
    int kind=int(B.w);
    float v=uv.y,a=uv.x*tau;
    #define TURNED(v) (A.w*(kind==1?(v<.15?.05+.72*pow(v/.15,.8):v<.17?.62:v<.29?1.1:v<.31?1.3:v<.94?.95-.62*smoothstep(.36,.94,v):.33*sqrt(max(0.,1.-sq((v-.94)/.06)))):kind==2?sqrt(max(0.,1.-pow(abs(2.*v-1.),3.)))*(1.+.07*step(.44,v)*step(v,.56)):kind==3?(v<.25?1.:v<.4?mix(1.,.45,smoothstep(.25,.4,v)):v<.9?.45:.62):(v<.06||v>.94?1.5*sqrt(max(0.,1.-sq((min(v,1.-v)-.03)/.032))):1.)))
    float r=TURNED(v),dr=(TURNED(min(1.,v+.004))-TURNED(max(0.,v-.004)))/.008;
    vec3 d=B.xyz-A.xyz;float l=max(length(d),1e-4);d/=l;
    vec3 x=normalize(cross(d,abs(d.y)>.9?vec3(1.,0.,0.):vec3(0.,1.,0.))),y=cross(d,x);
    vec3 n=x*cos(a)+y*sin(a);
    p=A.xyz+d*l*v+n*r;
    normal_=normalize(n-d*dr/l);
    piece=vec4(float(kind),v,id,l);
    if(B.w<0.)p=vec3(0.,-99.,0.);
  `,
    {
      order: 30,
      code,
      fragmentCode: inkGLSL + hash + roomGLSL + 'varying vec4 piece;varying vec3 normal_;',
      fragment: /* glsl */ `
      vec3 n=normalize(normal_),v=normalize(cameraPosition-at);
      if(dot(n,v)<0.)n=-n;
      vec3 l=normalize(vec3(-.42,1.,.5)-at*.05),r=reflect(-v,n),h=normalize(l+v);
      float to=sat(dot(n,l));
      vec3 brass=vec3(.86,.50,.18);
      // Brass shows the lamp, the bright paper below and the dark room.
      vec3 seen=mix(room(r,0.)*1.5,vec3(.5,.44,.34)*lampAt(at),smoothstep(.05,-.35,r.y))+vec3(1.,.85,.6)*(.9*smoothstep(.75,.98,dot(r,l))+.12*to)*min(1.,lampAt(at));
      vec3 c=brass*(seen+.05)*(.85+.2*noise(vec2(piece.y*piece.w*40.,3.)));
      if(int(piece.x+.5)==1){
        vec3 ink=inks[int(mod(floor(piece.z+.5),3.))];
        // An ebony holder, a brass ferrule and a steel nib, black at the point.
        if(piece.y>.31){
          c=lamplit(vec3(.022,.014,.012)*(1.+2.*noise(vec2(piece.y*9.,at.x*30.))),at)+seen*.10+vec3(1.,.9,.75)*.7*pow(sat(dot(n,h)),60.)*min(1.,lampAt(at));
          if(abs(piece.y-.36)<.008)c=lamplit(ink*1.4,at);
          gl_FragColor=vec4(c,1.);return;
        }
        if(piece.y<.17){
          vec3 steel=vec3(.52,.54,.58)*(seen*1.1+.06);
          // Blued toward the shank, and hollow under the bend.
          steel*=mix(1.,.45,smoothstep(.10,.165,piece.y));
          c=mix(lamplit(ink*.5,at),steel,smoothstep(.045,.075,piece.y));
          c*=1.-.93*smoothstep(.132,.14,piece.y);
          gl_FragColor=vec4(c+vec3(.9)*.4*pow(sat(dot(n,h)),60.)*step(.06,piece.y)*step(piece.y,.13)*min(1.,lampAt(at)),1.);return;
        }
      }
      gl_FragColor=vec4(c+brass*.35*pow(sat(dot(n,h)),50.)*min(1.,lampAt(at)),1.);
    `,
    },
  );
  const A = u.barA.value,
    B = u.barB.value;
  const from = new T.Vector3(),
    to = new T.Vector3(),
    hub = new T.Vector3(),
    foot = new T.Vector3(0, 1.15, -4.85),
    elbow = new T.Vector3();
  let i = 0;
  const bar = (a, b, r, kind = 0) => {
    A[i].set(a.x, a.y, a.z, r);
    B[i++].set(b.x, b.y, b.z, kind);
  };
  const long = 4.5;
  // Where the head rides. It has weight: it follows the middle of its pens, which
  // slide on their spokes, and goes no faster than a hand would push it.
  const swung = { to: 0, at: 0, speed: 0, time: null },
    head = { at: new T.Vector3(), speed: new T.Vector3(), time: null },
    pull = new T.Vector3();
  // [a, b]: the interval, turned: how far the pen has got.
  // away: how far the third pen has gone off to write, out on a fine wire so as
  // not to lie across what it has written.
  return ([a, b], turned, live, lean, time, away = 0) => {
    i = 0;
    const pens = u.nibs.value;
    // Pens first, so that each has its own ink.
    pens.forEach((p, j) => {
      to.set(p.x + 0.2, p.y + 1.85, p.z - 0.55).add(lean[j]);
      bar(p, to, 0.062, 1);
    });
    hub.set(0, 0, 0);
    pens.forEach((p, j) => hub.addScaledVector(p, (j < 2 ? 1 + away / 2 : 1 - away) / 3));
    hub.x += 0.1;
    hub.y += 1.15;
    hub.z -= 0.62;
    if (head.time === null) {
      head.at.copy(hub);
      head.time = time;
    }
    for (let left = clamp(time - head.time, 0, 0.25); left > 0; left -= 1 / 120) {
      const dt = Math.min(1 / 120, left);
      pull.subVectors(hub, head.at).multiplyScalar(90).addScaledVector(head.speed, -19);
      head.speed.addScaledVector(pull, dt).clampLength(0, 16);
      head.at.addScaledVector(head.speed, dt);
    }
    head.time = time;
    hub.copy(head.at);
    // Two rods of one length, the elbow out over the back of the desk. When the
    // head has crossed the middle the elbow swings over to its other side.
    const span = pull.subVectors(hub, foot),
      l = Math.min(2 * long - 0.02, span.length()),
      out = Math.sqrt(long * long - (l * l) / 4);
    span.normalize();
    if (Math.abs(hub.x) > 1.1) swung.to = hub.x > 0 ? 0 : Math.PI;
    if (swung.time === null) {
      swung.at = swung.to = hub.x > 0 ? 0 : Math.PI;
      swung.time = time;
    }
    for (let left = clamp(time - swung.time, 0, 0.25); left > 0; left -= 1 / 120) {
      const dt = Math.min(1 / 120, left);
      swung.speed += (16 * (swung.to - swung.at) - 7.5 * swung.speed) * dt;
      swung.at += swung.speed * dt;
    }
    swung.time = time;
    from.set(-span.z, 0, span.x).multiplyScalar(-Math.cos(swung.at));
    from.y = 0.32 + Math.max(0, Math.sin(swung.at));
    from.addScaledVector(span, -from.dot(span)).normalize();
    elbow.copy(foot).addScaledVector(span, l / 2).addScaledVector(from, out);
    pens.forEach((p, j) => {
      // The spoke holds the barrel where it has leant to.
      from.set(p.x + 0.1, p.y + 0.93, p.z - 0.275).addScaledVector(lean[j], 0.5);
      bar(hub, from, j < 2 ? 0.022 : mix(0.022, 0.0016, away));
    });
    bar(elbow, hub, 0.045);
    bar(foot, elbow, 0.06);
    from.set(foot.x, 0, foot.z);
    to.set(foot.x, 1.3, foot.z);
    bar(from, to, 0.3, 3);
    from.copy(elbow).setY(elbow.y - 0.12);
    to.copy(elbow).setY(elbow.y + 0.14);
    bar(from, to, 0.1, 2);
    from.copy(hub).setY(hub.y - 0.1);
    to.copy(hub).setY(hub.y + 0.12);
    bar(from, to, 0.13, 2);
    // Two pendulums stand behind, and swing the two numbers.
    [a, b].forEach((n, j) => {
      const x = j ? 1.5 : -1.5,
        swing = 0.3 * live * Math.sin(TAU * turned * n);
      from.set(x, 0, -5.4);
      to.set(x, 0.5, -5.4);
      bar(from, to, 0.24, 3);
      from.set(x, 0.42, -5.4);
      to.set(x + 3.1 * Math.sin(swing), 0.42 + 3.1 * Math.cos(swing), -5.4);
      bar(from, to, 0.032);
      const k = mix(0.55, 0.85, n / 6);
      from.set(x + 3.1 * (k - 0.07) * Math.sin(swing), 0.42 + 3.1 * (k - 0.07) * Math.cos(swing), -5.4);
      to.set(x + 3.1 * (k + 0.07) * Math.sin(swing), 0.42 + 3.1 * (k + 0.07) * Math.cos(swing), -5.4);
      bar(from, to, 0.24, 2);
    });
    for (; i < bars; i++) B[i].w = -1;
  };
}
