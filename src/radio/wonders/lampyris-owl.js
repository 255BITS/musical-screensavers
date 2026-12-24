import { clamp, mix, smooth } from '../../random.js';
import { uniform } from '../../world.js';

// Before a great moment of the song the fireflies leave the meadow and draw a
// sleeping owl over the pond. It draws itself in, and on the moment it opens
// its eyes and its wings, as wide as the valley. Then they all fly home.
const drawn = 4040, // write its lines and feathers,
  all = 5440; // the rest are dim and large and fill its body.

export const owlGLSL = /* glsl */ `
uniform vec4 owl; // how many are there, wings, crouch, eyes
uniform vec4 roost; // x, y, z, size
uniform vec4 stir; // ring over the meadow: radius, strength; wing beat, hush
vec2 ray(float a){return vec2(cos(a),sin(a));}
// The outline of one feather, from its root around the tip and back.
vec2 vane(vec2 root,float a,float l,float w,float k,out float run){
  float s=2.*k-1.;
  run=1.-abs(s);
  return root+ray(a)*l*run+ray(a+1.5708)*w*sign(s)*pow(sin(3.1416*pow(run,.75)),.7);
}
// Feather f of a wing with shoulder a, wrist c and hand d: ten long ones on the
// hand, ten on the arm. Its root, the way it points and its length.
vec2 quill(float f,vec2 a,vec2 c,vec2 d,out float way,out float l){
  float o=owl.y,lag=sat(o*1.25-.25*(1.-f));
  float wide_=f<.5?mix(.12,-1.25,pow(2.*f,.8)):mix(-1.25,-1.75,2.*f-1.);
  way=mix(-1.9+.1*f,wide_+.7*stir.z,lag);
  l=mix(mix(2.6,1.1,f),f<.5?mix(2.5,2.3,2.*f):mix(2.3,1.3,2.*f-1.),lag);
  return f<.5?mix(d,c,2.*f):mix(c,a,2.*f-1.);
}
// Seat n of the owl, seen from the front, about five high. run: from the heart
// of it to the tips. part: 0 body, 1 wing, 2 eye.
// 3 inside the body, 4 inside a wing.
vec2 plumage(int n,out float run,out float part){
  int m=n<${drawn}?n/2:n<${drawn + 900}?5000:0,j=(n-${drawn})/2;
  float o=owl.y,k;
  vec2 q;
  part=0.;
  if(m<1360){
    part=1.;
    // Shoulder, elbow, wrist and hand, folded and spread.
    vec2 a=vec2(.82,2.95),b=a+mix(.5,1.75,o)*ray(mix(-.6,.2,o)+stir.z),
      c=b+mix(.3,1.9,o)*ray(mix(-1.5,.06,o)+1.2*stir.z),d=c+mix(.3,.9,o)*ray(mix(-1.6,-.12,o)+1.4*stir.z);
    if(n>=${drawn}){
      // Down along the quills.
      j-=450;
      part=4.;
      float f=float(j%20)/19.,a_,l;
      vec2 root=quill(f,a,c,d,a_,l);
      run=(float(j/20)+.6)/12.5;
      q=root+ray(a_)*l*run;
      run=.35+.65*run;
    }else if(m<1200){
      float f=float(m/60)/19.;
      k=(float(m%60)+.5)/60.;
      float a_,l;
      vec2 root=quill(f,a,c,d,a_,l);
      q=vane(root,a_,l,mix(.07,.15,sat(o*1.25-.25*(1.-f))),k,run);
      run=.35+.65*mix(run,1.,.5*(1.-f));
    }else{
      // The arm itself, and a row of short feathers under it.
      k=(float(m%80)+.5)/80.;
      float s=3.*k;
      q=s<1.?mix(a,b,s):s<2.?mix(b,c,s-1.):mix(c,d,s-2.);
      if(m>=1280)q.y-=mix(.3,.55,o)*(.55+.45*abs(sin(3.1416*6.*k)));
      run=.3+.5*k;
    }
  }else if(m==5000){
    // Breast, head and horns, as the seeds of a sunflower lie.
    part=3.;
    run=.3;
    vec2 r=ray(2.39996*float(j));
    if(j<290)q=vec2(0.,1.8)+vec2(.97,1.52)*r*sqrt((float(j)+.5)/290.);
    else if(j<420)q=vec2(0.,3.75)+vec2(1.02,.78)*r*sqrt((float(j)-289.5)/130.);
    else{
      k=(float(j)-419.5)/30.;
      q=mix(vec2(.62,4.2),vec2(1.02,4.6),k)+.16*(1.-k)*r;
    }
    q.x=abs(q.x);
  }else if(m<1520){
    // Breast feathers, in rows.
    int row=(m-1360)/32;
    k=(float((m-1360)%32)+.5)/32.;
    float y=float(row)/4.,half_=.8*sqrt(max(.05,1.-sq(1.5*(y-.42))));
    float step_=row%4==0?1.5:2.5;
    q=vec2(k*half_,.85+1.8*y-.2*abs(cos(3.1416*step_*k)));
    run=.3*(1.-y);
  }else if(m<1630){
    k=(float(m-1520)+.5)/110.;
    float a=mix(-1.5708,.95,k);
    q=vec2(0.,1.8)+vec2(1.02,1.6)*ray(a);
    run=.25;
  }else if(m<1750){
    // Head with its two horns.
    k=(float(m-1630)+.5)/120.;
    float a=mix(-.75,1.5708,k);
    q=vec2(0.,3.75)+vec2(1.1,.84)*ray(a)*(1.+.5*pow(bell((a-.83)*4.2),1.5)-.1*bell((a-1.5708)*2.));
    run=.15;
  }else if(m<1880){
    int e=m-1750;
    part=e<80?2.:0.;
    k=e<50?float(e)/50.:e<80?float(e-50)/30.:float(e-80)/50.;
    vec2 r=ray(6.2832*k);
    vec2 open_=r*(e<50?.3:e<80?.1*(1.+.5*float(e%2)):.47);
    // Asleep there is only the edge of the lid.
    vec2 shut=vec2(.33*r.x,.03-.15*sqrt(max(0.,1.-r.x*r.x)));
    q=vec2(.47,3.74)+(e<80?mix(shut,open_,owl.w):open_);
    run=0.;
  }else if(m<2000){
    int f=(m-1880)/60;
    k=(float((m-1880)%60)+.5)/60.;
    q=vane(vec2(.14+.1*float(f),.45),-1.53+float(f)*mix(.1,.32,o)+.1*o,mix(.95,1.35,o),.13,k,run);
    run=.3+.3*run;
  }else{
    k=(float(m-2000)+.5)/20.;
    q=mix(vec2(.13,3.6),vec2(0.,3.25),k);
    run=.05;
  }
  // It crouches: low, broad, the head between the shoulders.
  float up=smoothstep(2.4,3.6,q.y)*(part==1.||part==4.?0.:1.);
  q*=vec2(1.+.07*owl.z,1.-.1*owl.z);
  q.y-=(.17+.24*owl.z)*up;
  q.x*=n%2==0?1.:-1.;
  return q;
}
// Neighbours in the meadow spread over the whole bird. The highest seats are
// drawn first, so the body lies behind its feathers.
int seated(int n){return (n*5021)%6144;}
// Moves a lantern to seat n. b: how bright it is there, near: how far it came,
// solid: how much of the body it is.
void perch(int n,inout vec3 p,inout float b,out float near_,out float run,out float part,out float solid){
  near_=run=part=solid=0.;
  if(n>=${all})return;
  float luck=fract(float(n)*.754877);
  vec2 q=plumage(n,run,part);
  bool fill=part>2.5;
  near_=smoothstep(0.,1.,sat(1.75*owl.x-.75*mix(luck,run,.45)));
  float a=.1*sin(.6*clock);
  vec3 seat=roost.xyz+roost.w*vec3(q.x*cos(a),q.y,q.x*sin(a)+.035*q.x*q.x);
  seat+=.02*sin(vec3(1.7,2.1,1.3)*clock+float(n));
  p=mix(p,seat,near_);
  // They come in on an arc.
  p+=sin(pi*near_)*vec3(1.6*(luck-.5),.5+1.2*luck,1.5*(luck-.5));
  // Light runs in to the heart, faster and faster; on the moment out again.
  float c=owl.z*owl.z*2.,in_=bell(5.*(run-1.15+1.3*fract(c)))*step(.01,owl.z)*step(owl.z,.999);
  float out_=bell(3.5*(run-.16*stir.x))*stir.y;
  // Folded, the feathers lie on each other and need less light.
  float still_=fill?.03+.12*luck*luck:part>1.5?mix(.32,.58,owl.w):part>.5?mix(.12,.45,owl.y):mix(.31,.36,owl.y);
  still_+=(fill?.01:.04)*sin(2.*clock+9.*luck);
  b=mix(b*(1.-.6*sin(pi*near_)),still_+(fill?.05:part>.5?.1:.17)*in_+(fill?.12:.34)*out_,near_);
  if(fill)solid=smoothstep(.8,1.,near_);
}
// The meadow holds its breath, and the stroke rolls out through it.
float hushed(float b,vec3 p){
  return b*(1.-.8*stir.w)+.8*bell((distance(p.xz,roost.xz)-stir.x)*.45)*stir.y;
}
`;

export class Owl {
  constructor(w, hand, still) {
    Object.assign(this, { w, still, x: -1.9 * hand, z: -13.5, struck: w.foresight.struck, since: 9 });
    // there, wings, crouch, eyes, lift, size, ring, its strength, wing beat, hush
    this.now = new Float32Array(10);
    this.now[5] = 1;
    this.last = this.now.slice();
    for (const key of ['owl', 'roost', 'stir']) w.uniforms[key] = uniform([0, 0, 0, 0]);
  }
  get here() {
    return this.now[0];
  }
  // The camera comes a little earlier than the owl.
  get near() {
    return this.since < 2.8 || (this.free && this.w.foresight.until < 7.5);
  }
  // The others give it the stage, until its light has run as far as they are.
  hides(x, z) {
    const { since, waits } = this;
    return waits || since < Math.hypot(x - this.x, z - this.z) / 17;
  }
  // free: nobody else is on the stage. True on the stroke.
  step(dt, free) {
    const { now, still } = this,
      f = this.w.foresight;
    this.last.set(now);
    this.since += dt;
    this.free = free;
    let hit = false;
    if (f.struck !== this.struck) {
      this.struck = f.struck;
      if (now[0] > 0.5) {
        this.since = 0;
        hit = !still;
      }
    }
    const { since } = this,
      wait = free && since > 2.6 ? clamp(1 - f.until / 6) : 0,
      awake = since < 2.6;
    this.waits = wait > 0;
    // Known before: the same owl, and it has grown.
    if (now[0] < 0.02 && wait) now[5] = 1 + 0.13 * Math.min(3, f.times);
    const to = (i, goal, rate) => (now[i] = mix(now[i], goal, -Math.expm1(-dt * rate)));
    const slow = still ? 0.25 : 1;
    to(0, since < 1.5 ? 1 : smooth(0, 0.68, wait), wait || since < 1.5 ? 9 : 1.1);
    if (now[0] < 0.001) now[0] = 0;
    to(1, awake ? (still ? 0.6 : 1) : 0, awake ? 4.5 * slow * smooth(-0.1, 0.4, since) : 2.5);
    to(2, still ? 0 : smooth(0.6, 1, wait), since < 1 ? 5 : 9);
    to(3, +awake, awake ? 5 * slow : 3);
    to(4, awake && !still ? 0.9 * smooth(0.5, 2.4, since) : 0, 4);
    now[6] = Math.min(60, 17 * since);
    now[7] = still ? 0 : Math.exp(-1.3 * since) * smooth(0, 0.45, since) * now[0];
    // One deep beat of the wings carries it up.
    now[8] = still || since > 1.56 || since < 0.35 ? 0 : -0.45 * Math.sin(2.6 * (since - 0.35)) ** 2;
    // The meadow never blinks at full strength around the owl.
    to(9, this.near ? 0.3 + 0.7 * smooth(0.25, 0.85, wait) : 0, wait ? 6 : 1.4);
    if (now[9] < 0.001) now[9] = 0;
    return hit;
  }
  draw(fraction) {
    const v = this.now.map((x, i) => mix(this.last[i], x, fraction)),
      u = this.w.uniforms;
    if (this.now[6] < this.last[6]) v[6] = this.now[6];
    u.owl.value = [v[0], v[1], v[2], v[3]];
    u.roost.value = [this.x, 0.95 + v[4], this.z, 1.02 * v[5]];
    u.stir.value = [v[6], v[7], v[8], v[9]];
    return v[9];
  }
}
