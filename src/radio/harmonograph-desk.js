import * as T from 'three';
import { backdrop, batch, sheet } from './stage.js';
import { uniform } from '../world.js';
import { mix, TAU } from '../random.js';

// A desk at night with one lamp on it, and the instrument: an arm with three
// pens that two pendulums swing about.
export const inkGLSL = /* glsl */ `
  uniform vec3 inks[7];
  uniform vec4 penRoom; // where the title is written: from, to, far edge, how much
  // Old ink pales where the title is being written, and comes back after.
  float written(vec3 p){
    return 1.-.93*penRoom.w*smoothstep(penRoom.z-.35,penRoom.z+.15,p.z)*smoothstep(.5,0.,max(penRoom.x-p.x,p.x-penRoom.y))
      *(1.-smoothstep(.03,.3,p.y));
  }
  // The lamp stands to the left in front, the window behind.
  float lampAt(vec3 p){vec2 q=(p.xz-vec2(-.6,.2))*vec2(.105,.15);return 1.3/(1.+2.6*dot(q,q)*dot(q,q)+1.1*dot(q,q));}
  vec3 lamplit(vec3 c,vec3 p){
    return c*(lampAt(p)*vec3(1.05,.93,.76)*(1.+.06*lightLevel.x)+vec3(.05,.07,.13));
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
    vec3 night=mix(vec3(.10,.17,.40),vec3(.018,.035,.13),smoothstep(-.2,.35,q.y));
    vec2 m=q-vec2(.17,-.02);
    night+=vec3(.9,.86,.7)*smoothstep(.034,.030,length(m))*(.8+.25*fbm(m*60.))+vec3(.12,.15,.24)*exp(-14.*length(m));
    float back=-.085+.03*sin(q.x*6.-1.)+.01*sin(q.x*17.);
    night=mix(night,vec3(.055,.09,.23),smoothstep(.003,-.003,q.y-back));
    float hill=-.135+.022*sin(q.x*9.+1.)+.012*sin(q.x*23.);
    night=mix(night,vec3(.24,.32,.55)*(.45+5.*max(0.,q.y+.2))*(.85+.3*fbm(q*vec2(14.,50.))),smoothstep(.003,-.003,q.y-hill));
    for(int i=0;i<3;i++){
      float s=34.+16.*float(i);if(clear<.5)break;vec2 g=q*s+vec2(.5*sin(.4*clock+float(i)),(1.+.3*float(i))*clock*.9);
      vec2 c=floor(g),o=pair(c+17.*float(i))*.6+.2;
      float flake=.05+.09*hash21(c+9.1);night+=vec3(.42,.5,.7)*smoothstep(flake,flake*.3,length(fract(g)-o))*step(.62,hash21(c+3.7))*(1.-.2*float(i));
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
    vec3 book=mix(mix(inks[5],inks[1],step(.6,r)),inks[2],step(.82,r))*(.10+.14*hash21(vec2(n+5.,row)));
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
    fragmentCode: inkGLSL + hash + roomGLSL + 'uniform vec2 night;',
    material: { depthWrite: false },
    fragment: /* glsl */ `
      vec2 q=st,s=vec2(${size.join()});
      // Walnut.
      float ring=fbm(q*vec2(.35,2.2)+vec2(3.,1.));
      float grain=.5+.5*sin(26.*ring+q.y*3.);
      vec3 wood=mix(vec3(.052,.023,.017),vec3(.125,.058,.034),grain*.55+.45*fbm(q*vec2(2.,26.)));
      vec3 v=normalize(cameraPosition-at),r=reflect(-v,vec3(0.,1.,0.));
      vec3 c=lamplit(wood*1.25,at)+room(normalize(r+vec3(.03*(ring-.5),0.,0.)),0.)*(.12+.5*pow(1.-v.y,4.));
      // The sheet with its rough edge, and its shadow.
      float rag=.035*(fbm(q*3.2)-.5)+.02*(noise(q*17.)-.5);
      vec2 e=abs(q)-s,b=abs(q-vec2(.07,-.09))-s;
      float edge=max(e.x,e.y)+rag,px=max(fwidth(edge),.004);
      c*=1.-.6*smoothstep(.16,-.05,length(max(b,0.))+min(0.,max(b.x,b.y)));
      vec4 pulp=fieldAt(neuralA,field1,16,q*.23+3.);
      float fiber=.5*fbm(q*9.)+.3*noise(q*vec2(60.,23.))+.2*noise(q*vec2(27.,80.));
      vec3 paper=vec3(.80,.735,.625)*(.95+.075*fiber+.016*pulp.x);
      // Faint rules, a watermark as from the mill.
      paper*=1.-.03*smoothstep(.05,.0,abs(fract(q.y*2.6)-.5)*.38);
      paper*=1.-.10*smoothstep(.45,0.,-edge);
      // A printed frame, its corners cut out round.
      float inner=max(max(e.x,e.y)+.38,.62-length(abs(q)-s+.38));
      float ruled=smoothstep(px,0.,abs(inner)-.028)+.8*smoothstep(px,0.,abs(inner+.11)-.009);
      ruled+=smoothstep(px,0.,abs(length(abs(q)-s+.56)-.11)-.012)+smoothstep(px,0.,length(abs(q)-s+.56)-.045);
      vec3 ink=inks[0];
      if(night.y>0.){
        float dark=night.y*smoothstep(night.x-.45,night.x+.45,length((q-vec2(0.,.15))*vec2(.8,1.)));
        paper=mix(paper,vec3(.04,.035,.11)*(.8+.4*fiber),dark);
        ink=mix(ink,vec3(.85,.6,.22),dark);
      }
      paper=mix(paper,ink,.62*sat(ruled)*(.8+.3*fiber));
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
      vec3 c=ink*(.14+.55*sat(dot(n,l)))+ink*1.3*rim;
      if(st.x>.45&&st.x<.76)c=vec3(.12,.15,.2)*(.4+rim*2.);
      if(st.x<.42&&st.x>.12&&abs(at.x-(.95*(st.y-1.)+3.6))<.23&&n.z>0.)c=vec3(.72,.65,.52)*(.35+.6*sat(dot(n,l)));
      if(st.x>.79)c=vec3(.10,.045,.025)*(.4+1.5*sat(dot(n,l)));
      c=lamplit(c,at)+vec3(1.,.9,.7)*pow(sat(dot(n,normalize(l+v))),70.)*.7+room(reflect(-v,n),0.)*.3;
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
    float soft=A.w*1.3+.03+.07*mix(A.y,B.y,st.x);
    p=mix(a-d*soft*.5,b+d*soft*.5,st.x)+vec3(-d.z,0.,d.x)*(2.*st.y-1.)*soft;
    if(B.w<0.)p=vec3(0.,-99.,0.);
    alpha=.42*sat(A.w/(soft-A.w)*1.7);
  `,
    {
      order: 5,
      code,
      material: { transparent: true, depthWrite: false },
      fragment: 'gl_FragColor=vec4(.05,.03,.07,alpha*smoothstep(1.,.1,abs(2.*st.y-1.)));',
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
    #define TURNED(v) (A.w*(kind==1?(v<.2?.03+.97*pow((v)/.2,.75):v<.26?1.12:v<.9?1.05-.25*(v-.26):.89*sqrt(max(0.,1.-sq((v-.9)/.1)))):kind==2?sqrt(max(0.,1.-pow(abs(2.*v-1.),3.)))*(1.+.07*step(.44,v)*step(v,.56)):kind==3?(v<.25?1.:v<.4?mix(1.,.45,smoothstep(.25,.4,v)):v<.9?.45:.62):(v<.06||v>.94?1.5*sqrt(max(0.,1.-sq((min(v,1.-v)-.03)/.032))):1.)))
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
      vec3 brass=vec3(1.,.63,.25);
      // Brass shows the lamp, the bright paper below and the dark room.
      vec3 seen=mix(room(r,0.)*1.5,vec3(.5,.44,.34)*lampAt(at),smoothstep(.05,-.35,r.y))+vec3(1.,.85,.6)*(.9*smoothstep(.75,.98,dot(r,l))+.12*to);
      vec3 c=brass*(seen+.05)*(.85+.2*noise(vec2(piece.y*piece.w*40.,3.)));
      if(int(piece.x+.5)==1){
        vec3 ink=inks[int(mod(floor(piece.z+.5),3.))];
        if(piece.y>.26){c=lamplit(ink*(.18+.7*to),at)+seen*.12+vec3(1.,.95,.85)*pow(sat(dot(n,h)),90.);
          if(abs(piece.y-.82)<.012)c=brass*(seen+.1);}
        else if(piece.y<.035)c=lamplit(ink*.5,at);
      }
      gl_FragColor=vec4(c+brass*.35*pow(sat(dot(n,h)),50.),1.);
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
  const long = 4.75;
  // Which side the elbow keeps to, as an angle it swings through over the top.
  const swung = { to: 0, at: 0, speed: 0, time: null };
  // [a, b]: the interval, turned: how far the pen has got.
  // away: how far the third pen has gone off to write, out on a fine wire so as
  // not to lie across what it has written.
  return ([a, b], turned, live, lean, time, away = 0) => {
    i = 0;
    const pens = u.nibs.value;
    // Pens first, so that each has its own ink.
    pens.forEach((p, j) => {
      to.set(p.x + 0.16, p.y + 1.5, p.z - 0.42).add(lean[j]);
      bar(p, to, 0.105, 1);
    });
    hub.set(0, 0, 0);
    pens.forEach((p, j) => hub.addScaledVector(p, (j < 2 ? 1 + away / 2 : 1 - away) / 3));
    hub.x += 0.1;
    hub.y += 1.15;
    hub.z -= 0.62;
    const dx = hub.x - foot.x,
      dz = hub.z - foot.z,
      l = Math.min(2 * long - 0.02, Math.hypot(dx, dz)),
      out = Math.sqrt(long * long - (l * l) / 4);
    // The elbow keeps to the back, away from the picture.
    // As the pens cross the middle it swings over to the other side.
    if (Math.abs(hub.x) > 0.8) swung.to = hub.x > 0 ? 0 : Math.PI;
    if (swung.time === null) {
      swung.at = swung.to = hub.x > 0 ? 0 : Math.PI;
      swung.time = time;
    }
    for (let left = Math.min(0.25, time - swung.time); left > 0; left -= 1 / 60) {
      const dt = Math.min(1 / 60, left);
      swung.speed += (38 * (swung.to - swung.at) - 9 * swung.speed) * dt;
      swung.at += swung.speed * dt;
    }
    swung.time = time;
    const bend = Math.cos(swung.at),
      over = 0.3 * Math.sin(swung.at);
    elbow.set(
      foot.x + dx / 2 - (dz / l) * out * bend,
      hub.y + 0.25 + out * Math.max(0, over),
      foot.z + dz / 2 + (dx / l) * out * bend,
    );
    pens.forEach((p, j) => {
      // The spoke holds the barrel where it has leant to.
      from.set(p.x + 0.09, p.y + 0.95, p.z - 0.25).addScaledVector(lean[j], 0.62);
      bar(hub, from, j < 2 ? 0.022 : mix(0.022, 0.0016, away));
    });
    bar(elbow, hub, 0.045);
    bar(foot, elbow, 0.06);
    from.set(foot.x, 0, foot.z);
    to.set(foot.x, 1.3, foot.z);
    bar(from, to, 0.3, 3);
    from.copy(elbow).setY(elbow.y - 0.12);
    to.copy(elbow).setY(elbow.y + 0.14);
    bar(from, to, 0.12, 2);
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
