import { trace } from './knot.js';

// Cats, large and small. The large one is a single closed line. The small ones
// walk: every limb is a tube along a curve, posed in the vertex shader.
const outline = [
  [-0.4, -0.95],
  [-0.72, -0.98],
  [-1.02, -0.8],
  [-1.1, -0.5],
  [-0.98, -0.24],
  [-0.8, -0.2],
  [-0.78, -0.34],
  [-0.9, -0.44],
  [-0.94, -0.62],
  [-0.8, -0.8],
  [-0.55, -0.74],
  [-0.5, -0.45],
  [-0.4, -0.1],
  [-0.24, 0.16],
  [-0.22, 0.32],
  [-0.3, 0.5],
  [-0.29, 0.68],
  [-0.3, 0.98],
  [-0.09, 0.84],
  [0.07, 0.85],
  [0.28, 1.0],
  [0.29, 0.7],
  [0.31, 0.5],
  [0.22, 0.32],
  [0.04, 0.25],
  [0.12, 0.12],
  [0.24, 0.03],
  [0.42, -0.04],
  [0.58, 0.1],
  [0.68, 0.32],
  [0.84, 0.4],
  [0.9, 0.26],
  [0.8, 0.06],
  [0.62, -0.2],
  [0.4, -0.3],
  [0.32, -0.5],
  [0.34, -0.76],
  [0.46, -0.88],
  [0.42, -0.98],
  [0.22, -0.97],
  [0.17, -0.7],
  [0.1, -0.42],
  [-0.06, -0.3],
  [-0.24, -0.4],
  [-0.28, -0.62],
  [-0.14, -0.78],
  [0.02, -0.86],
  [-0.02, -0.97],
  [-0.2, -0.96],
];
const scale = 2.45,
  lift = -0.42;
const turnBy = ([x, y], [cx, cy], a) => {
  const c = Math.cos(a),
    s = Math.sin(a);
  return [cx + c * (x - cx) - s * (y - cy), cy + s * (x - cx) + c * (y - cy)];
};

// It sits, sways its tail, and bats at a pearl on the beat.
export function catLine(out, omen, punch, u) {
  const t = omen.y;
  const bat = 0.55 * Math.sin(2.4 * t) + 0.75 * punch[0],
    tilt = -0.09 * Math.sin(1.2 * t) - 0.07 * punch[0];
  const pearl = [1.32 + 0.16 * Math.sin(1.3 * t) + 0.1 * punch[0], 0.62 + 0.2 * Math.sin(2.4 * t + 0.6)];
  const neck = [0, 0.27];
  const points = outline.map((p, i) => {
    if (i > 0 && i < 10) {
      const far = Math.sin((Math.PI * i) / 10);
      return turnBy(p, [-0.45, -0.86], far * (0.16 * Math.sin(1.7 * t - 1.4 * far)));
    }
    if (i > 14 && i < 24) return turnBy(p, neck, tilt);
    if (i > 27 && i < 34) {
      const far = Math.sin((Math.PI * (i - 27)) / 7);
      return turnBy(p, [0.42, -0.16], 0.5 * far * (bat - 0.2));
    }
    return p;
  });
  trace(points, out, (x, y) => [scale * x, scale * y + lift, 0.5 * Math.sin(1.3 * x + 0.4) - 0.3 * y]);
  for (let i = 0; i < 2; i++) {
    const [x, y] = turnBy([-0.13 + 0.27 * i, 0.55], neck, tilt);
    u.eyes.value[i].set(scale * x, scale * y + lift, 0.5 * Math.sin(1.3 * x + 0.4) - 0.3 * y + 0.12);
  }
  u.toy.value.set(scale * pearl[0], scale * pearl[1] + lift, 0.35, 0.6 * punch[0]);
}

export const cats = 6,
  joints = 11;
export const catGLSL = {
  code: /* glsl */ `
    uniform float pace;
    vec2 bend(vec2 a,vec2 b,vec2 c,vec2 d,float t){
      float s=1.-t;
      return s*s*s*a+3.*s*s*t*b+3.*s*t*t*c+t*t*t*d;
    }
    // The middle of part k at t, in cat lengths: x forward, y up, z to the side,
    // and how thick it is there.
    vec4 limb(int k,float t,float step_,float who){
      float cap=sqrt(max(0.,1.-pow(abs(2.*t-1.),5.)));
      float sway=.02*sin(tau*2.*step_);
      if(k==0)return vec4(bend(vec2(-.74,.9),vec2(-.4,1.08+sway),vec2(.15,.82),vec2(.6,.96),t),0.,cap*(.235-.045*sin(pi*t)+.03*t));
      if(k==1)return vec4(mix(vec2(.42,.94),vec2(.84,1.3+sway),t),0.,cap*(.2-.05*t));
      if(k==2){
        float r=cap*.205*(1.-.42*smoothstep(.62,.95,t));
        return vec4(.68+.46*t,1.4-.09*t+sway,0.,r);
      }
      if(k<5){
        float s=k==3?1.:-1.;
        return vec4(.82-.04*t,1.5+.27*t+sway,s*(.115+.03*t),.085*(1.-t)+.004);
      }
      if(k==5||k==10){
        // The tail, in two lengths so that it can curl.
        float q=k==5?.5*t:.5+.5*t;
        float wave=.2*sin(1.9*swift+who*2.-3.*q);
        vec2 c=bend(vec2(-.7,.98),vec2(-1.15,.95),vec2(-1.05,1.75),vec2(-1.42,1.95),q);
        return vec4(c+vec2(-.1,.05)*wave*q,wave*q*1.1,.062*(1.-.35*q)*(k==10?sqrt(max(0.,1.-pow(t,9.))):1.));
      }
      int leg=k-6;
      bool front=leg>1;
      float s=(leg&1)==0?1.:-1.;
      float phase=fract(step_+(leg==0?0.:leg==1?.5:leg==2?.25:.75));
      float stand=.62;
      float go=phase<stand?1.-2.*phase/stand:-cos(pi*(phase-stand)/(1.-stand));
      float up=phase<stand?0.:sin(pi*(phase-stand)/(1.-stand));
      vec2 hip=front?vec2(.42,.86):vec2(-.56,.86);
      vec2 foot=vec2(hip.x+(front?.06:-.06)+.34*go,.06+.2*up);
      vec2 a,b;
      if(front){a=vec2(hip.x-.12-.06*up,.6);b=vec2(foot.x+.02-.1*up,.32+.1*up);}
      else{a=vec2(hip.x+.3+.08*up,.56);b=vec2(foot.x-.22,.36+.08*up);}
      vec2 c=bend(hip,a,b,foot,min(1.,t*1.08));
      c.x+=.09*smoothstep(.9,1.,t);
      float thick=mix(front?.13:.19,.052,smoothstep(0.,.62,t))+.02*smoothstep(.82,.95,t);
      return vec4(c,s*mix(.13,.1,t),thick*sqrt(max(0.,1.-pow(t,14.)))*min(1.,.6+4.*t));
    }
  `,
  vertex: /* glsl */ `
    int k=idx%${joints};
    float who=floor(id/${joints}.);
    // Two families, half the line apart: when the seam is shut they walk sole
    // to sole on the two sides of one band.
    float child=mod(who,3.),half_=floor(who/3.);
    float big=child<.5?.44:.26+.02*child;
    float place=fract(.5*half_+.036*child+.012*step(child,.5)+.0417*pace);
    // One line is about 25 units long and a cat steps .95 of its height.
    float step_=fract(pace*1.04/(.95*big)+.31*who);
    vec4 c=along(place,0),e=along(place,1),n=along(place,2),c2=along(place+.004,0);
    vec3 up=normalize(n.xyz),ahead=normalize(c2.xyz-c.xyz);
    vec3 beside=normalize(cross(ahead,up));
    big*=mix(1.,.62,omen.x);
    // On the wire there is no room for four feet abreast.
    float room_=smoothstep(.05,.3,c.w);
    float t=st.y,a=st.x*tau;
    vec4 m=limb(k,t,step_,who),m2=limb(k,min(1.,t+.02),step_,who),m1=limb(k,max(0.,t-.02),step_,who);
    vec3 d=normalize(m2.xyz-m1.xyz+vec3(1e-5,0.,0.));
    vec3 z=normalize(vec3(0.,0.,1.)-d*d.z),b=cross(z,d);
    vec3 r=cos(a)*b+sin(a)*z;
    vec3 q=m.xyz+r*m.w;
    float slope=clamp((m2.w-m1.w)/max(length(m2.xyz-m1.xyz),.01),-3.,3.);
    vec3 nn=normalize(r-d*slope);
    q.z*=mix(.4,1.,room_);
    float deck=mix(e.w,.05,smoothstep(.05,.3,c.w));
    p=c.xyz+up*deck+big*(ahead*q.x+up*q.y+beside*q.z);
    face=ahead*nn.x+up*nn.y+beside*nn.z;
    lie=vec4(q,float(k)+.01);
    open=shelter(p+up*.1,face);
    open.x*=mix(.45,1.,smoothstep(0.,.7,q.y));
    alpha=who;
  `,
  fragment: /* glsl */ `
    vec3 pos=at;
    vec3 v=eyeFor(pos),n=normalize(face);
    float nv=sat(dot(n,v)),key=dot(n,keyWay);
    float child=mod(floor(alpha+.5),3.);
    // Porcelain, with a glaze. One kitten in three is black.
    vec3 base=child>1.5?vec3(.03,.028,.035):child>.5?vec3(.86,.5,.2):vec3(.92,.88,.82);
    int k=int(lie.w);
    vec3 light=vec3(1.,.93,.84)*1.25*sat(key*.8+.2)*open.y+(room(n,.3)*1.6+.1)*open.x;
    vec3 c=base*light+room(reflect(-v,n),.03)*(.05+.7*pow(1.-nv,4.))*open.x;
    c+=vec3(1.,.96,.9)*pow(sat(dot(n,normalize(v+keyWay))),90.)*open.y*.8;
    c+=mix(dye[0],vec3(1.),.4)*pow(1.-nv,3.)*.35;
    if(k==2){
      // Eyes.
      vec2 q=vec2(lie.x-1.02,lie.y-1.4);
      float eye=smoothstep(.055,.04,length(vec2(q.y,abs(lie.z)-.085)))*step(.9,lie.x);
      c=mix(c,mix(vec3(1.,.8,.25),dye[0],.4)*1.6,eye);
      c=mix(c,vec3(.4,.08,.08),smoothstep(.03,.02,length(vec2(lie.y-1.3,lie.z)))*step(1.08,lie.x));
    }
    gl_FragColor=vec4(c,1.);
  `,
};
