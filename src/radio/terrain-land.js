import * as T from 'three';
import { uniform } from '../world.js';
import { clamp, mix, smooth, TAU } from '../random.js';
import { batch, sheet } from './stage.js';

// The country is a quilt, and somebody sleeps under it. Its hills are limbs:
// [x, z] of both ends, the height there, and how wide the cloth falls. The
// camera looks along -z, the feet are to the left. He lies on his back, or on
// his side with the knees drawn up.
const back = [
  [-27, 1.5, -16, 1.5, 3.4, 3.8, 5, 5],
  [-29, 1.5, -28, 1.5, 5.6, 5.6, 4.8, 4.8],
  [-6, -1.5, -14, -1.5, 4.8, 8.8, 6, 6.2],
  [-14, -1.5, -21, -1.5, 8.8, 3, 6, 4.4],
  [-16, 1.5, -5, 1.5, 3.8, 4.8, 5, 5.5],
  [-5, 0, 1, 0, 5, 5.6, 7, 7.5],
  [1, 0, 7, 0, 5.8, 6.4, 7.5, 7],
  [8, 5, -1, 5.5, 4.2, 3.2, 3.4, 3],
];
const side = [
  [-15, 9, -26, 6, 5, 3.4, 4.6, 4],
  [-27, 6, -28.5, 8, 3.6, 3.6, 3.2, 3.2],
  [-5, -0.5, -15, 9, 9.6, 5.4, 6.5, 5],
  [-17, 4, -27, 2, 3.4, 3, 4, 4],
  [-6, 0, -17, 3, 6, 3.6, 5.5, 4.5],
  [-5, -0.5, 1, -0.5, 9.8, 6.2, 6.8, 6.4],
  [1, -0.5, 7.5, 0, 6.2, 9.4, 6.4, 6.6],
  [7, 1, 2, 7.5, 8, 3.4, 4.4, 3.2],
];
// The road is a ribbon that is sewn on. It is laid anew when he turns over.
const roads = [
  [
    -5, 47, 1, 39, -6, 31, 3, 23, 13.5, 13.5, 8.6, 6, 3, 0, -4, 1, -10, 3.5, -19, 1, -27.5, 8, -29, 19, -19,
    27, -17, 39,
  ],
  [
    -2, 46, -9, 40, -2, 33, 7, 26, 12.5, 13.5, 6.5, 8.5, 5.5, 0, -3, -0.5, -7, 4, -14, 10, -22, 12, -31, 20,
    -24, 30, -12, 36,
  ],
];
export const stops = { start: 0, face: 4.35, hip: 7, feet: 10.6, end: 14 };
export const turns = 14;
const fine = 512;

export class Land {
  constructor(rng, design) {
    this.folds = [TAU * rng(), TAU * rng(), TAU * rng(), 0.85 + 0.2 * design[6]];
    this.a = new Float32Array(32);
    this.h = new Float32Array(32);
    this.rolled = this.breath = 0;
    this.heave = [0, 0];
    this.ripples = new Float32Array(4).fill(99);
    this.next = 0;
    const wander = Array.from({ length: 28 }, () => 2.6 * (rng() - 0.5));
    // x, z and the way along each of the two roads.
    this.roads = roads.map((points, k) => {
      const p = points.map((x, i) => x + (i > 7 && i < 16 ? 0 : wander[(i + 5 * k) % 28]));
      const out = new Float32Array(fine * 4);
      const at = (i, j) => p[2 * ((i + turns) % turns) + j];
      let way = 0;
      for (let n = 0; n < fine; n++) {
        const u = (n / fine) * turns,
          i = Math.floor(u),
          f = u - i;
        for (let j = 0; j < 2; j++) {
          const [a, b, c, d] = [at(i - 1, j), at(i, j), at(i + 1, j), at(i + 2, j)];
          out[4 * n + j] =
            b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));
        }
        if (n) way += Math.hypot(out[4 * n] - out[4 * n - 4], out[4 * n + 1] - out[4 * n - 3]);
        out[4 * n + 2] = way;
      }
      // A whole number of stitches goes round.
      const last = way + Math.hypot(out[0] - out[4 * fine - 4], out[1] - out[4 * fine - 3]);
      for (let n = 0; n < fine; n++) out[4 * n + 2] *= (2 * Math.round(last / 2)) / last;
      out.length_ = 2 * Math.round(last / 2);
      return out;
    });
    this.pose();
  }
  pose() {
    const q = this.rolled;
    for (let i = 0; i < 8; i++)
      for (let j = 0; j < 4; j++) {
        this.a[4 * i + j] = mix(back[i][j], side[i][j], q);
        this.h[4 * i + j] = mix(back[i][4 + j], side[i][4 + j], q);
      }
    this.h[20] += 0.5 * this.breath;
    this.h[21] += this.breath;
    this.h[24] += this.breath;
    this.h[25] += 0.6 * this.breath;
  }
  height(x, z) {
    const { a, h, folds, heave, ripples } = this;
    let sum = 0;
    for (let i = 0; i < 32; i += 4) {
      const dx = a[i + 2] - a[i],
        dz = a[i + 3] - a[i + 1];
      const u = clamp(((x - a[i]) * dx + (z - a[i + 1]) * dz) / (dx * dx + dz * dz));
      const d = Math.hypot(x - a[i] - u * dx, z - a[i + 1] - u * dz) / mix(h[i + 2], h[i + 3], u);
      if (d < 1) sum += (mix(h[i], h[i + 1], u) * (0.5 + 0.5 * Math.cos(Math.PI * d))) ** 4;
    }
    let y = sum ** 0.25;
    const far = smooth(9, 26, Math.abs(z)),
      cloth = 1 - smooth(8, 14, x) * (1 - far);
    y +=
      folds[3] *
      (0.3 + 1.1 * far) *
      (0.25 + 0.75 * cloth) *
      (0.8 +
        Math.sin(0.21 * x + 0.12 * z + folds[0]) * Math.cos(0.19 * z - 0.08 * x + folds[1]) +
        0.35 * Math.sin(0.39 * x - 0.33 * z + folds[2]));
    const d = Math.abs(z);
    y += heave[0] * Math.sin(0.42 * d - heave[1]) * Math.exp(-0.045 * d) * smooth(34, 20, Math.abs(x));
    const r = Math.hypot(x - 3, z);
    for (let i = 0; i < 4; i++) {
      const e = (r - 17 * ripples[i]) / 2.6;
      if (Math.abs(e) < 3) y += 0.36 * Math.exp(-e * e - 0.5 * ripples[i]);
    }
    return y;
  }
  // A knock from his heart that runs out through the cloth.
  knock() {
    this.ripples[this.next++ % 4] = 0.12;
  }
  // The road at turn u: [x, z, height above the cloth].
  road(u, out) {
    const [a, b] = this.roads;
    const n = (u / turns - Math.floor(u / turns)) * fine,
      i = Math.floor(n) % fine,
      j = (i + 1) % fine,
      f = n - Math.floor(n);
    const q = laid(this.rolled, u / turns);
    const get = (k) => mix(mix(a[4 * i + k], a[4 * j + k], f), mix(b[4 * i + k], b[4 * j + k], f), q);
    out[0] = get(0);
    out[1] = get(1);
    out[2] = flight(q);
    return out;
  }
}
// The ribbon does not go down everywhere at once.
const laid = (q, u) => smooth(0, 1, 1.5 * q - 0.25 + 0.25 * Math.cos(3 * TAU * u) * Math.sin(Math.PI * q));
const flight = (q) => 5.2 * Math.sin(Math.PI * q) ** 2;

export const landGLSL = /* glsl */ `
uniform vec4 limbs[8],tall[8];
uniform vec4 folds,ripples,drive;   // drive: car x, z and where it points
uniform vec2 heave;
uniform float rolled,hand,night,lift1;
uniform highp sampler2D roads;
uniform vec3 patches[6],skyHigh,mist,moonlight,moonAt,headAt;
const vec3 KEY=vec3(-.52,.72,.46);
float hill(vec2 p){
  float sum=0.;
  for(int i=0;i<8;i++){
    vec4 a=limbs[i],h=tall[i];
    vec2 d=a.zw-a.xy;
    float u=sat(dot(p-a.xy,d)/dot(d,d));
    float r=min(1.,length(p-a.xy-u*d)/mix(h.z,h.w,u));
    sum+=sq(sq(mix(h.x,h.y,u)*(.5+.5*cos(pi*r))));
  }
  float y=sqrt(sqrt(sum));
  float far=smoothstep(9.,26.,abs(p.y)),cloth=1.-smoothstep(8.,14.,p.x)*(1.-far);
  y+=folds.w*(.3+1.1*far)*(.25+.75*cloth)*(.8+sin(.21*p.x+.12*p.y+folds.x)*cos(.19*p.y-.08*p.x+folds.y)+.35*sin(.39*p.x-.33*p.y+folds.z));
  float d=abs(p.y);
  y+=heave.x*sin(.42*d-heave.y)*exp(-.045*d)*smoothstep(34.,20.,abs(p.x));
  vec4 e=(length(p-vec2(3.,0.))-17.*ripples)/2.6;
  return y+.36*dot(exp(-e*e-.5*ripples),vec4(1.));
}
vec3 slope(vec2 p,float y){
  const float e=.3;
  return normalize(vec3(y-hill(p+vec2(e,0.)),e,y-hill(p+vec2(0.,e))));
}
// Where the quilt ends and the sheet begins.
float hem(vec2 p){return p.x-9.2-.0125*p.y*p.y-.3*sin(.6*p.y);}
// How much of the light his head takes away.
float under(vec3 p,vec3 n){
  vec3 d=headAt-p;
  float r2=dot(d,d);
  return 1.-.8*sat(.35+dot(n,d)/sqrt(r2))*min(1.,38./r2);
}
vec3 lamp(vec3 p){
  // The headlights: a warm fan on the ground before the car.
  vec2 q=p.xz-drive.xy;
  float ahead=dot(q,drive.zw),off=abs(dot(q,vec2(-drive.w,drive.z)));
  float beam=smoothstep(.4,2.,ahead)*exp(-.16*max(0.,ahead))*bell(off/(.55+.24*max(0.,ahead)));
  float red=bell((ahead+1.5)*.7)*bell(off*.9);
  return (vec3(1.,.74,.4)*beam*2.4+vec3(1.,.08,.05)*red*(.25+.6*punch.x))*exp(-lift1)*(.6+1.2*night);
}
// Light on cloth. open: how much of the sky it sees, sun: how much of the lamp.
vec3 lit(vec3 base,vec3 p,vec3 n,float open,float sun){
  float day=1.-night;
  float key=sat(dot(n,normalize(KEY))*.8+.2)*sun;
  vec3 v=normalize(cameraPosition*vec3(hand,1.,1.)-p);
  vec3 l=moonlight*key*.8*(.03+.97*day);
  l+=mix(skyHigh*2.+mist*.2,mist*.42,.5+.5*n.z)*open*(.35+.65*n.y)*(.2+.8*day);
  // The moon stands behind him and draws a rim round everything.
  float rim=pow(1.-sat(dot(n,v)),3.)*sat(.4-n.z+.4*n.y);
  l+=moonlight*rim*.7*open*(.12+.88*day);
  return base*l+base*lamp(p);
}
vec3 hazy(vec3 c,vec3 p){
  float d=distance(p,cameraPosition*vec3(hand,1.,1.));
  float low=exp(-.3*max(0.,p.y))*smoothstep(25.,75.,d)*.5;
  float f=1.-exp(-sq(d*.0125));
  return mix(c,mist*(.1+.9*(1.-night))*.42,sat(f+low*(1.-f)));
}
// Soft shadow of the hills, for a corner of a mesh.
float shadow(vec3 p){
  vec3 l=normalize(KEY);
  float s=1.;
  for(int i=1;i<7;i++){
    float t=.7*float(i)*(1.+.28*float(i));
    vec3 q=p+l*t;
    s=min(s,.5+(q.y-hill(q.xz))/(.34*t+.25));
  }
  return smoothstep(0.,1.,s);
}
float openness(vec3 p){
  float around=hill(p.xz+vec2(2.6,0.))+hill(p.xz-vec2(2.6,0.))+hill(p.xz+vec2(0.,2.6))+hill(p.xz-vec2(0.,2.6));
  return clamp(1.-.16*(around*.25-p.y+.2)*1.3,.35,1.15);
}
`;

export function landUniforms(w, land) {
  const map = new T.DataTexture(new Float32Array(fine * 8), fine, 2, T.RGBAFormat, T.FloatType);
  land.roads.forEach((road, i) => map.image.data.set(road, 4 * fine * i));
  map.needsUpdate = true;
  const u = w.uniforms;
  Object.assign(u, {
    limbs: uniform(land.a),
    tall: uniform(land.h),
    folds: uniform(land.folds),
    ripples: uniform(land.ripples),
    heave: uniform(land.heave),
    drive: uniform(new T.Vector4(0, 0, 0, 1)),
    lift1: uniform(0),
    rolled: uniform(0),
    hand: uniform(1),
    night: uniform(0),
    roads: uniform(map),
    moonAt: uniform(new T.Vector3()),
    headAt: uniform(new T.Vector3()),
  });
  return map;
}

// Patchwork. Colors come from the palette, the pattern of every patch and the
// way it is cut from the seed, and the fields dye it unevenly like old cotton.
const patchwork = /* glsl */ `
float line(float x,float w,float px){return smoothstep(px,-px,abs(x)-w);}
vec3 patchwork(vec2 q,float px,out float edge,out vec2 slant,out float along){
  const float S=5.2;
  vec2 g=q/S,c=floor(g),f=g-c;
  float h=hash21(c+salt),s=S;
  if(h>.56){g=q/(S*.5);c=floor(g)+.37;f=fract(g);s=S*.5;h=hash21(c+salt)*.5;}
  vec2 b=min(f,1.-f)*s,to=sign(.5-f);
  edge=min(b.x,b.y);
  slant=b.x<b.y?vec2(to.x,0.):vec2(0.,to.y);
  along=b.x<b.y?q.y:q.x;
  if(h<.27){
    float way=step(.5,fract(h*37.)),k=way>.5?f.x-f.y:f.x+f.y-1.,d=abs(k)*s*.7071;
    vec2 dir=vec2(.7071,way>.5?-.7071:.7071);
    if(k>0.)c+=17.3;
    if(d<edge){edge=d;slant=dir*sign(k);along=dot(q,vec2(-dir.y,dir.x));}
  }
  float r=hash21(c*1.7+salt+3.),r2=hash21(c*2.3+salt+8.);
  int hue=int(r*6.);
  vec3 one=patches[hue],two=patches[(hue+2+int(r2*2.))%6];
  float kind=r2*7.;
  vec2 p=q*mat2(.8,.6,-.6,.8);
  if(fract(r*13.)<.5)p=q;
  float ink=0.;
  if(kind<1.){float w=.5;ink=mix(line(fract(p.x/.9)-.5,.2,px/.9),.4,smoothstep(.3,.8,px/.9));}
  else if(kind<2.){vec2 e=fract(p/.8+.5)-.5;ink=mix(smoothstep(px/.8,-px/.8,length(e)-.2),.12,smoothstep(.3,.8,px));}
  else if(kind<3.){
    vec2 e=fract(p/1.3)-.5;float a=atan(e.y,e.x),l=length(e);
    ink=smoothstep(px/1.3,-px/1.3,l-.2-.1*cos(5.*a));
    two=mix(two,patches[5],smoothstep(.1,.07,l));
    ink=mix(ink,.18,smoothstep(.3,.9,px));
  }else if(kind<4.){
    vec2 e=step(.5,fract(p/1.1));ink=mix(.5*(e.x+e.y),.5,smoothstep(.15,.5,px));
  }else if(kind<5.){ink=mix(line(fract(p.x/.42)-.5,.13,px/.42),.26,smoothstep(.2,.5,px));two=mix(one,two,.6);}
  // One large star in some of the squares.
  else if(s>4.&&h>=.27&&kind<6.3){
    vec2 e=(f-.5)*s;float a=atan(e.x,e.y),l=length(e);
    float k=abs(fract(a/tau*8.)-.5)*2.,star=l-mix(.85,2.05,k*k);
    ink=smoothstep(px,-px,star);
    two=mix(two,two*1.5+.04,.6*step(.5,fract(a/tau*8.)));
  }
  vec4 dyed=fieldAt(neuralB,field2,8,q*.16+7.);
  // From afar only the cloth is seen, not its print.
  vec3 cloth=mix(patches[4],patches[0],.4);
  return mix(mix(one,two,ink*.85),cloth,.65*smoothstep(.1,.5,px))*(1.+.2*dyed.x+.12*dyed.z);
}
// Two rows of thread along every seam.
float stitch(float edge,float along,float px){
  float dash=smoothstep(-.1,.1,cos(along*tau/.62)+.25);
  return line(edge-.2,.035+.3*px,px*.7)*dash*(1.-smoothstep(.1,.3,px));
}
`;

export function quilt(w) {
  return sheet(
    w,
    1,
    330,
    270,
    /* glsl */ `
    // Close together where he lies.
    vec2 g=2.*st-1.;
    vec2 q=vec2(34.*g.x+52.*g.x*g.x*g.x,8.+31.*g.y-47.*(1.-st.y)*sq(1.-st.y)+9.*st.y*st.y*st.y);
    float y=hill(q);
    own=vec3(q.x,y,q.y);
    facing=slope(q,y);
    shade=vec2(openness(own),shadow(own+vec3(0.,.1,0.)));
    // The hem of the sheet is folded back and thick.
    float h=hem(q);
    own.y+=.42*smoothstep(-2.7,-2.2,h)*smoothstep(.1,-.2,h);
    p=own;p.x*=hand;
  `,
    {
      code: landGLSL + 'varying vec3 own,facing;varying vec2 shade;',
      fragmentCode: landGLSL + patchwork + 'varying vec3 own,facing;varying vec2 shade;',
      fragment: /* glsl */ `
    // He takes the quilt with him when he turns.
    vec2 q=own.xz+vec2(0.,2.4*rolled*exp(-.05*abs(own.z)));
    vec2 f=fwidth(q);
    float px=max(f.x,f.y)*.7;
    vec3 n=normalize(facing),c;
    float h=hem(own.xz),glow=0.;
    if(h<-2.5){
      float edge,along;vec2 slant;
      c=patchwork(q,px,edge,slant,along);
      int band=int(12.*hash21(floor(q/5.2)+salt+1.));
      float full=.55+.75*beat(band);
      // Every patch is stuffed, and swells with its note.
      n=normalize(n-vec3(slant.x,0.,slant.y)*.62*exp(-3.2*edge)*full);
      float quilting=line(fract((q.x+q.y)/1.5)-.5,.012,px/1.5)*(1.-smoothstep(.05,.2,px));
      c*=1.-.35*quilting;
      float weave=.5+.5*sin(q.x*42.)*sin(q.y*42.);
      c*=1.-.16*weave*(1.-smoothstep(.02,.07,px));
      c*=.45+.55*smoothstep(-px,.09+px,edge);
      float thread=stitch(edge,along,px);
      c=mix(c,patches[5]*1.15,thread);
      c*=1.+.22*beat(band);
      glow=thread*(.35+1.8*beat(band))+.05*beat(band);
    }else{
      // The linen: a folded hem with a row of drawn thread, then the sheet.
      c=vec3(.6,.62,.8);
      // Creases run out from under the pillow.
      vec2 k=own.xz-vec2(17.,-1.);
      vec4 fold=fieldAt(neuralA,field1,16,vec2(atan(k.x,k.y)*7.,length(k)*.12));
      vec4 fold2=fieldAt(neuralA,field1,16,own.xz*.21+5.);
      vec2 crease=normalize(vec2(k.y,-k.x))*(fold.x+.5*fold.y)*.5+vec2(fold2.x,fold2.z)*.22;
      n=normalize(n+vec3(crease.x,0.,crease.y)*smoothstep(-.2,.6,h));
      if(h<.1){
        float s=own.z;
        c*=.82+.18*smoothstep(0.,.25,min(-h,h+2.5));
        c=mix(c,patches[1],.8*line(h+.5,.05,px));
        vec2 e=vec2(fract(s/.7)-.5,(h+1.2)/.7);
        c=mix(c,patches[1],.7*smoothstep(px,-px,length(e)-.24-.09*cos(4.*atan(e.y,e.x))));
        c*=1.-.3*line(h+1.9,.04,px);
      }else c*=.7+.3*smoothstep(0.,1.6,h);
    }
    float open=shade.x*under(own,n);
    c=lit(c,own,n,open,shade.y*mix(.35,1.,under(own,normalize(KEY))));
    // In the dark the threads are what is left, one color for every note.
    c+=glow*night*ramp(hash21(floor(q/2.6)))*1.3;
    gl_FragColor=vec4(hazy(c,own),1.);
  `,
    },
  );
}

const ribbonGLSL = /* glsl */ `
vec4 roadRow(float u,int j){
  float n=fract(u)*${fine}.;int i=int(n);
  vec4 a=texelFetch(roads,ivec2(i%${fine},j),0),b=texelFetch(roads,ivec2((i+1)%${fine},j),0);
  if(i>=${fine - 1})b.z=a.z+1e-3;
  return mix(a,b,fract(n));
}
float laid(float u){return smoothstep(0.,1.,1.5*rolled-.25+.25*cos(3.*tau*u)*sin(pi*rolled));}
vec3 roadAt(float u,out float air,out float way){
  float q=laid(u);
  vec4 r=mix(roadRow(u,0),roadRow(u,1),q);
  air=5.2*sq(sin(pi*q));way=r.z;
  return vec3(r.x,hill(r.xy)+air,r.y);
}
`;
export function ribbon(w) {
  return sheet(
    w,
    1,
    1400,
    8,
    /* glsl */ `
    float air,way,air2,way2;
    vec3 a=roadAt(st.x,air,way),b=roadAt(st.x+.0012,air2,way2);
    vec2 ahead=normalize(b.xz-a.xz+1e-5),right=vec2(-ahead.y,ahead.x);
    float across=(2.*st.y-1.)*1.25;
    // In the air it twists as ribbons do.
    float bank=min(1.,.4*air)*1.1*sin(st.x*47.+4.*rolled);
    vec2 q=a.xz+right*across*cos(bank);
    own=vec3(q.x,mix(hill(q),a.y,min(1.,air*2.)),q.y);
    own.y+=across*sin(bank)+.07+.05*(1.-sq(across));
    float y=hill(q);
    facing=normalize(mix(slope(q,y),vec3(-right.x*sin(bank),cos(bank),-right.y*sin(bank)),min(1.,air)));
    shade=vec2(openness(vec3(q.x,y,q.y)),shadow(own+vec3(0.,.1,0.)));
    where=vec3(across,way,air);
    p=own;p.x*=hand;
  `,
    {
      code: landGLSL + ribbonGLSL + 'varying vec3 own,facing,where;varying vec2 shade;',
      fragmentCode: landGLSL + 'varying vec3 own,facing,where;varying vec2 shade;',
      fragment: /* glsl */ `
    float x=where.x,s=where.y,px=max(fwidth(x),.6*fwidth(s));
    vec3 n=normalize(facing),v=normalize(cameraPosition*vec3(hand,1.,1.)-own);
    // Satin: threads run across, the shine along.
    n=normalize(n+vec3(0.,0.,.12)*sin(9.*s)*(1.-smoothstep(.02,.12,px)));
    vec3 base=mix(vec3(.05,.045,.1),patches[4]*.35,.4);
    vec3 thread=patches[5]*1.2;
    float side_=smoothstep(px,-px,abs(abs(x)-1.02)-.045);
    float dash=smoothstep(-.12,.12,cos(s*pi)+.1);
    float mid=smoothstep(px,-px,abs(x)-.07)*dash;
    vec3 c=mix(base,thread,max(side_,mid));
    vec3 half_=normalize(v+normalize(vec3(-.3,.5,-.8)));
    c=lit(c,own,n,shade.x*under(own,n),shade.y);
    c+=moonlight*(.1*pow(sat(dot(n,half_)),18.)+.05*pow(sat(dot(n,half_)),4.))*(1.-.9*night);
    c+=thread*max(side_,mid)*(.1+.5*night*(.5+punch.y));
    c*=1.-.35*smoothstep(1.12,1.25,abs(x));
    gl_FragColor=vec4(hazy(c,own),1.);
  `,
    },
  );
}

// Free places for houses and trees, away from both roads and off his chest.
function clear(land, x, z, room) {
  if (x > 6.5 + 0.0125 * z * z) return false;
  return land.roads.every((road) => {
    for (let n = 0; n < fine; n += 3)
      if (Math.hypot(road[4 * n] - x, road[4 * n + 1] - z) < room) return false;
    return true;
  });
}

function tree() {
  const g = new T.IcosahedronGeometry(1, 3);
  const trunk = new T.CylinderGeometry(0.1, 0.14, 1, 6, 1, true).toNonIndexed();
  const position = [],
    wood = [];
  for (const [mesh, k] of [
    [g, 0],
    [trunk, 1],
  ]) {
    position.push(...mesh.attributes.position.array);
    for (let i = 0; i < mesh.attributes.position.count; i++) wood.push(k);
    mesh.dispose();
  }
  const out = new T.BufferGeometry();
  out.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  out.setAttribute('normal', new T.Float32BufferAttribute(position, 3));
  out.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array((position.length / 3) * 2), 2));
  out.setAttribute('wood', new T.Float32BufferAttribute(wood, 1));
  return out;
}

export function woods(w, land) {
  const spots = [];
  const { rng } = w;
  for (let i = 0; i < 2600 && spots.length < 4 * 340; i++) {
    const s = w.sample(2);
    // They stand along the seams like hedges, in woods where the field is dense.
    const x = -30 + 34 * s[0] + 22 * (rng() - 0.5),
      z = 20 + 26 * s[1] + 16 * (rng() - 0.5);
    const seam = 2.6 * Math.round(x / 2.6) + 0.35 * (rng() - 0.5),
      row = rng() < 0.5;
    const at = row ? [seam, z] : [x, 2.6 * Math.round(z / 2.6) + 0.35 * (rng() - 0.5)];
    if (at[1] < -14 || at[1] > 44 || at[0] < -46 || !clear(land, ...at, 2.5)) continue;
    if (Math.abs(at[1]) < 9 || (at[1] < 13 && at[0] > -26 && at[0] < -8)) continue;
    spots.push(...at, 0.42 + 0.42 * rng() ** 2, rng());
  }
  const g = tree();
  g.setAttribute('spot', new T.InstancedBufferAttribute(new Float32Array(spots), 4));
  batch(
    w,
    g,
    spots.length / 4,
    /* glsl */ `
    float y=hill(spot.xy),size=spot.z*(1.+.09*beat(int(spot.w*12.)));
    vec3 up=slope(spot.xy,y);
    up=normalize(vec3(up.x,up.y+.8,up.z));
    vec3 q=wood>.5?vec3(position.x,position.y*.5+.4,position.z):vec3(0.,1.62,0.)+position*(1.+.07*sin(9.*position.y+40.*spot.w)*sin(8.*position.x+3.)+.05*(hash21(position.xz*31.)-.5));
    q.y*=.82+.3*fract(spot.w*7.);
    q*=size;
    own=vec3(spot.x,y,spot.y)+vec3(q.x,0.,q.z)+up*q.y;
    facing=wood>.5?normalize(vec3(position.x,.2,position.z)):position;
    shade=vec2(wood>.5?.4:.62+.38*position.y,shadow(vec3(spot.x,y+.6,spot.y)));
    kind=vec2(spot.w,wood);
    p=own;p.x*=hand;
  `,
    {
      code:
        landGLSL +
        'attribute vec4 spot;attribute float wood;varying vec3 own,facing;varying vec2 shade,kind;',
      fragmentCode: landGLSL + 'varying vec3 own,facing;varying vec2 shade,kind;',
      fragment: /* glsl */ `
    // Pompoms of wool.
    vec3 n=normalize(facing);
    float yarn=noise(own.xz*13.+own.y*17.)-.5;
    n=normalize(n+.5*vec3(yarn,noise(own.zy*15.)-.5,-yarn));
    vec3 base=mix(patches[0],patches[3],fract(kind.x*5.));
    if(kind.x>.8)base=mix(patches[2],patches[1],.4);
    base*=.75+.6*(yarn+.5);
    if(kind.y>.5)base=vec3(.16,.09,.06);
    gl_FragColor=vec4(hazy(lit(base,own,n,shade.x*1.1,shade.y),own),1.);
  `,
    },
  );
}

// A box with a gable, a chimney and a step for the door. kind: 0 wall, 1 roof,
// 2 chimney.
function house() {
  const position = [],
    normal = [],
    kind = [],
    a = new T.Vector3(),
    b = new T.Vector3();
  const face = (k, ...p) => {
    a.set(p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]);
    b.set(p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]);
    a.cross(b).normalize();
    for (let i = 1; i < p.length - 1; i++)
      for (const q of [p[0], p[i], p[i + 1]]) {
        position.push(...q);
        normal.push(a.x, a.y, a.z);
        kind.push(k);
      }
  };
  const [x, z, y, top] = [0.5, 0.7, 0.75, 1.42];
  for (const s of [-1, 1]) {
    face(
      0,
      [-s * x, 0, s * z],
      [s * x, 0, s * z],
      [s * x, y, s * z],
      [0, top - 0.06, s * z],
      [-s * x, y, s * z],
    );
    face(0, [s * x, 0, s * z], [s * x, 0, -s * z], [s * x, y, -s * z], [s * x, y, s * z]);
    // The eaves hang over, with a thickness.
    const e = [s * (x + 0.14), y - 0.19];
    face(1, [e[0], e[1], s * 0.84], [e[0], e[1], -s * 0.84], [0, top, -s * 0.84], [0, top, s * 0.84]);
    for (const t of [-1, 1])
      face(
        1,
        [e[0], e[1] - 0.09, t * 0.84],
        [e[0], e[1], t * 0.84],
        [0, top, t * 0.84],
        [0, top - 0.1, t * 0.84],
      );
    face(
      1,
      [e[0], e[1] - 0.09, s * 0.84],
      [e[0], e[1] - 0.09, -s * 0.84],
      [e[0], e[1], -s * 0.84],
      [e[0], e[1], s * 0.84],
    );
  }
  for (let i = 0; i < 4; i++) {
    const c = [
      [-1, 1],
      [1, 1],
      [1, -1],
      [-1, -1],
    ].map(([p, q]) => [0.24 + 0.1 * p, 0.3 + 0.1 * q]);
    const [p, q] = [c[i], c[(i + 1) % 4]];
    face(2, [p[0], 0.9, p[1]], [q[0], 0.9, q[1]], [q[0], 1.62, q[1]], [p[0], 1.62, p[1]]);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array((position.length / 3) * 2), 2));
  g.setAttribute('part', new T.Float32BufferAttribute(kind, 1));
  return g;
}

export function villages(w, land) {
  const { rng } = w,
    spots = [];
  // Two lie in front, one at the feet, one on the way to them.
  for (const [cx, cz, many] of [
    [-13, 21, 9],
    [6.5, 32, 7],
    [-34, 12, 6],
    [-27, 34, 7],
    [-2, 12, 5],
  ]) {
    const s = w.sample(2, 0.3);
    for (let i = 0, n = 0; i < 90 && n < many; i++) {
      const r = 1.2 + 5.5 * Math.sqrt(rng()),
        a = TAU * rng();
      const x = cx + 2 * s[0] + r * Math.cos(a),
        z = cz + 2 * s[1] + 0.8 * r * Math.sin(a);
      if (!clear(land, x, z, 2.5)) continue;
      if (spots.some((v) => Math.hypot(v[0] - x, v[1] - z) < 2.1)) continue;
      spots.push([x, z, 0.5 * (rng() - 0.5) + (rng() < 0.4 ? 1.57 : 0), rng()]);
      n++;
    }
  }
  const g = house();
  g.setAttribute('spot', new T.InstancedBufferAttribute(new Float32Array(spots.flat()), 4));
  batch(
    w,
    g,
    spots.length,
    /* glsl */ `
    float y=hill(spot.xy),size=1.15+.3*fract(spot.w*5.);
    float jump=.16*beat(int(spot.w*12.));
    vec3 up=slope(spot.xy,y);up=normalize(up+vec3(0.,.7,0.));
    vec3 q=position;
    q.y=q.y*(1.+.35*step(.85,spot.w)+jump)-.12;
    place=vec4(position,part);
    vec3 m=normal;
    q.xz=turn(spot.z)*q.xz;m.xz=turn(spot.z)*m.xz;
    q*=size;
    own=vec3(spot.x,y,spot.y)+vec3(q.x,0.,q.z)+up*q.y;
    facing=m;
    shade=vec2(.5+.5*smoothstep(0.,.8,position.y),shadow(vec3(spot.x,y+1.,spot.y)));
    tint=vec2(spot.w,0.);
    p=own;p.x*=hand;
  `,
    {
      code:
        landGLSL +
        'attribute vec4 spot;attribute float part;varying vec3 own,facing;varying vec2 shade;flat varying vec2 tint;varying vec4 place;',
      fragmentCode: landGLSL + 'varying vec3 own,facing;varying vec2 shade;flat varying vec2 tint;varying vec4 place;',
      fragment: /* glsl */ `
    vec3 n=normalize(facing),c;
    float r=tint.x,light=0.,px=length(fwidth(place.xyz));
    if(place.w<.5){
      c=mix(vec3(.72,.62,.55),patches[5],.6);
      vec2 g=abs(n.x)>.5*abs(n.z)&&abs(place.x)>.499?vec2(place.z/.44,place.y/.62):vec2(place.x/.42,place.y/.62);
      if(abs(place.z)>.699)g.x+=.5;
      vec2 e=abs(fract(g)-.5);
      float row=floor(g.y),pane=smoothstep(px,-px,max(e.x-.23,e.y-.27))*step(row,1.5);
      float bars=smoothstep(px,-px,min(e.x,e.y)-.03);
      float on=step(.22,hash21(floor(g)+r*77.+sign(place.x)))*(.75+.8*beat(int(r*12.)));
      c=mix(c,vec3(.2,.12,.1),smoothstep(px,-px,max(e.x-.28,e.y-.32))*step(row,1.5));
      c=mix(c,vec3(.04),pane);
      light=pane*(1.-.7*bars)*on;
      c*=.9+.1*step(.5,fract(place.y*9.));
    }else if(place.w<1.5){
      c=mix(patches[1],patches[2],step(.6,fract(r*9.)));
      float tile=fract(place.y*9.);
      c*=.62+.5*tile;
    }else c=vec3(.4,.2,.17)*(.7+.3*step(.3,fract(place.y*8.)));
    c=lit(c,own,n,shade.x,shade.y);
    // Light from the windows falls on the ground before them.
    c+=vec3(1.,.56,.2)*light*(1.7+.6*night);
    c+=vec3(1.,.5,.2)*.07*smoothstep(.5,0.,place.y)*step(place.w,.5);
    gl_FragColor=vec4(hazy(c,own),1.);
  `,
    },
  );
}

// Sheep to count. They trot along the sheet, hop over a hurdle on the beat and
// slip under the quilt. When he looks up they stand still.
function sheepMesh() {
  const position = [],
    normal = [],
    part = [],
    index = [];
  const add = (g, k, scale, at) => {
    const from = position.length / 3,
      { position: p, normal: n } = g.attributes;
    for (let i = 0; i < p.count; i++) {
      position.push(p.getX(i) * scale[0] + at[0], p.getY(i) * scale[1] + at[1], p.getZ(i) * scale[2] + at[2]);
      normal.push(n.getX(i) / scale[0], n.getY(i) / scale[1], n.getZ(i) / scale[2]);
      part.push(k);
    }
    for (const i of g.index.array) index.push(from + i);
    g.dispose();
  };
  const ball = (a = 14, b = 10) => new T.SphereGeometry(1, a, b);
  add(ball(40, 28), 0, [0.68, 0.5, 0.46], [0, 0.86, 0]);
  add(ball(), 1, [0.25, 0.21, 0.17], [-0.74, 1.06, 0]);
  add(ball(20, 14), 2, [0.17, 0.13, 0.17], [-0.64, 1.25, 0]);
  for (const z of [-1, 1]) {
    add(ball(8, 6), 1, [0.06, 0.05, 0.16], [-0.62, 1.12, 0.24 * z]);
    add(ball(8, 6), 3, [0.035, 0.035, 0.03], [-0.86, 1.11, 0.12 * z]);
    for (const x of [-1, 1])
      add(
        new T.CylinderGeometry(0.055, 0.045, 0.5, 8),
        x * z > 0 ? 4 : 5,
        [1, 1, 1],
        [0.34 * x, 0.25, 0.22 * z],
      );
  }
  add(ball(10, 8), 2, [0.12, 0.12, 0.12], [0.7, 0.95, 0]);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array((position.length / 3) * 2), 2));
  g.setAttribute('part', new T.Float32BufferAttribute(part, 1));
  g.setIndex(index);
  return g;
}
export function flock(w) {
  w.uniforms.trot = uniform(0);
  const many = 6;
  batch(
    w,
    sheepMesh(),
    many,
    /* glsl */ `
    float way=mod(trot+id*${(26 / many).toFixed(3)},26.),x=33.-way,z=17.4+.02*sq(x-16.);
    float over=1.-sq((x-21.)/1.9),up=max(0.,over),grow=smoothstep(13.4,14.6,x);
    vec3 q=position;
    float step_=sin(way*3.6+id);
    if(part>3.5){float s=part<4.5?step_:-step_;q.x+=(.5-q.y)*mix(.35*s,-.7*sign(q.x),smoothstep(0.,.4,up));}
    q.y+=.07*abs(step_)*(1.-smoothstep(0.,.2,up));
    if(part<.5||(part>1.5&&part<2.5))q*=1.+.03*sin(q.x*31.)*sin(q.y*29.)*sin(q.z*30.);
    // It noses up, then down.
    q.xy=turn(-.4*clamp((x-21.)/1.9,-1.,1.)*smoothstep(0.,.3,up))*q.xy;
    q*=1.3*grow;
    vec2 g=vec2(x,z);
    float y=hill(g);
    own=vec3(x,y+1.75*up,z)+q;
    facing=normal;form=position;kind=part;
    shade=vec2(.5+.5*smoothstep(.2,1.1,position.y),1.);
    p=own;p.x*=hand;
  `,
    {
      code:
        landGLSL +
        'attribute float part;uniform float trot;varying vec3 own,facing,form;varying vec2 shade;varying float kind;',
      fragmentCode: landGLSL + 'varying vec3 own,facing,form;varying vec2 shade;varying float kind;',
      fragment: /* glsl */ `
    vec3 n=normalize(facing),c=vec3(.05,.035,.05);
    int k=int(kind+.5);
    if(k==0||k==2){
      float curl=noise(form.xy*13.+form.z*9.)*.6+noise(form.zy*17.)*.4;
      n=normalize(n+.7*vec3(curl-.5,noise(form.xz*15.)-.5,.5-curl));
      c=patches[5]*(.6+.6*curl);
    }else if(k==3)c=vec3(1.);
    gl_FragColor=vec4(hazy(lit(c,own,n,shade.x*1.1,shade.y),own),1.);
  `,
    },
  );
  // The hurdle: two posts and two rails.
  batch(
    w,
    new T.BoxGeometry(1, 1, 1),
    4,
    /* glsl */ `
    float rail=step(1.5,id),k=mod(id,2.);
    vec3 at0=rail<.5?vec3(0.,.55,(k*2.-1.)*1.1):vec3(0.,.55+.42*k,0.);
    vec3 q=position*(rail<.5?vec3(.17,1.5,.17):vec3(.1,.15,2.5))+at0;
    vec2 g=vec2(21.,17.9);
    own=vec3(g.x,hill(g),g.y)+q;facing=normal;
    p=own;p.x*=hand;
  `,
    {
      code: landGLSL + 'varying vec3 own,facing;',
      fragmentCode: landGLSL + 'varying vec3 own,facing;',
      fragment:
        'gl_FragColor=vec4(hazy(lit(patches[2]*(.8+.2*noise(own.zy*vec2(3.,30.))),own,normalize(facing),.9,1.),own),1.);',
    },
  );
}
