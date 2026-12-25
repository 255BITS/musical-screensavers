import * as T from 'three';
import { noCull, shader, uniform } from '../../world.js';

const far = 18;

// Space, folded. A slice of it is mirrored round an axis, `order` times and not always a
// whole number of times, and then turned inside out again and again in a lattice of balls.
// What is left are domes, with chains of smaller domes along their edges, down to the size
// of a pixel. A way for the camera is cut through all of it. The last mirror image of a
// point says where on the skin it lies, so the skin is bent round the domes without a seam
// (`fold` in fractal.js).
export const spaceGLSL = /* glsl */ `
uniform vec4 shape;   // order, how tight the balls sit, scale, a turn between the mirrors
uniform vec2 spin;    // the cosine and sine of that turn, the same for every step
uniform vec4 shift;   // along the way, outward, sideways / how space twists
uniform vec4 way;     // where it bends, its roll, the size of a pixel at distance 1
uniform vec4 aisle;   // the middle of the cut, and how wide and high it is
uniform mat3 rays;    // right, up, forward
uniform vec3 stand;   // where we are
uniform float finest; // how small the last domes may be
uniform float pixel;  // the finest pixel of all passes, which must agree on what is there
// How far inside the way that is cut through everything.
float cut(vec3 p){return (1.-length((p.xy-aisle.xy)/aisle.zw))*min(aisle.z,aisle.w);}
// The slice of space where the lattice begins.
vec3 slice(vec3 p){
  float a=atan(p.y,p.x)+way.z+shift.w*p.z,h=3.14159265/shape.x;
  // Half a turn to each side, mirrored in the middle: so any order closes, whole or not.
  a=abs(mod(a+3.14159265,6.2831853)-3.14159265);
  a=abs(mod(a+h,2.*h)-h);
  return vec3(p.z,length(p.xy)*vec2(cos(a),sin(a)))*shape.z+shift.xyz;
}
float map(vec3 p,float t){
  p.xy-=way.xy*p.z*p.z;
  float open=cut(p);
  vec3 q=slice(p);
  float k=shape.z,fine=finest/(pixel*max(t,.05));
  for(int i=0;i<8;i++){
    q=abs(2.*fract(.5*q+.5)-1.);
    float r=dot(q,q);
    r=shape.y/max(r,1e-4);
    q*=r;k*=r;
    // What is smaller than a pixel would only glitter.
    if(i>1&&k>fine)break;
    q.xz=vec2(spin.x*q.x-spin.y*q.z,spin.y*q.x+spin.x*q.z);
  }
  return max(.3*q.y/k,open);
}
// A few steps from t towards the wall. Along a wall plain steps hardly come closer, so in
// the last pixels the fall of the distance tells how much further to go.
float reach(vec3 rd,float t,int n,float near,out float h){
  float last=0.,gone=0.;
  h=0.;
  for(int i=0;i<100;i++){
    if(i>=n)break;
    h=map(stand+rd*t,t);
    if(h<near*way.w*t||t>${far}.)break;
    float fall=gone>0.?(last-h)/gone:1.;
    gone=h*(h<3.*way.w*t&&fall>.02&&fall<.9?min(.7/fall,5.):1.);
    last=h;
    t+=gone;
  }
  return t;
}
`;
const vert = /* glsl */ `
varying vec2 xy;
uniform float aspect;
void main(){xy=position.xy*vec2(aspect,1.);gl_Position=vec4(position.xy,1.,1.);}
`;
const jitter = Array.from({ length: 8 }, (_, i) =>
  [2, 3].map((base) => {
    let x = 0;
    for (let k = i + 1, f = 1 / base; k; k = Math.floor(k / base), f /= base) x += f * (k % base);
    return x - 0.5;
  }),
);

// Paints the walls. Rays as wide as eight pixels find out roughly where they are, rays of
// a half size picture come closer, and the last pass goes the rest of the way for every
// pixel and lights what it meets (`paint`, GLSL for the light at a distance along a ray).
// Every frame looks through a slightly different part of each pixel, and the frames before
// it, moved along with the walls, are kept: so an edge is as smooth as from many rays.
export class Walls {
  constructor(w, paint, widest = 1920) {
    this.widest = widest;
    const target = (type, filter) =>
      new T.WebGLRenderTarget(8, 8, { type, minFilter: filter, magFilter: filter, depthBuffer: false });
    this.rough = target(T.FloatType, T.NearestFilter);
    this.half = target(T.FloatType, T.NearestFilter);
    this.fresh = target(T.HalfFloatType, T.NearestFilter);
    this.kept = [target(T.HalfFloatType, T.LinearFilter), target(T.HalfFloatType, T.LinearFilter)];
    this.count = 0;
    const u = (this.uniforms = w.uniforms);
    Object.assign(u, {
      aspect: uniform(16 / 9),
      rough: uniform(this.rough.texture),
      half_: uniform(this.half.texture),
      fresh: uniform(this.fresh.texture),
      before: uniform(this.kept[0].texture),
      walls: uniform(this.kept[1].texture),
      size: uniform(new T.Vector2(8, 8)),
      halfSize: uniform(new T.Vector2(8, 8)),
      pixel: uniform(0.001),
      nudge: uniform(new T.Vector2()),
      known: uniform(0),
      // The frame before this one: how space lay, and where we stood.
      wasSpace: uniform(new T.Vector4()),
      wasWay: uniform(new T.Vector4()),
      wasShift: uniform(new T.Vector2()),
      wasStand: uniform(new T.Vector3()),
      wasRays: uniform(new T.Matrix3()),
    });
    this.last = { shape: new T.Vector4(), shift: new T.Vector4() };
    this.rays = new T.Matrix3();
    const pass = (code) =>
      shader(u, vert, `precision highp float;\nvarying vec2 xy;\n${spaceGLSL}\n${code}`, {
        depthTest: false,
        depthWrite: false,
      });
    this.first = pass(/* glsl */ `
      void main(){
        vec3 rd=normalize(rays*vec3(xy,1.));
        float wide=6.*way.w,t=.03,last=0.;
        for(int i=0;i<110;i++){
          float h=map(stand+rd*t,t);
          if(h<wide*t||t>${far}.)break;
          last=t;
          t+=h;
        }
        gl_FragColor=vec4(max(.02,min(last,t-2.*wide*t)),0.,0.,1.);
      }`);
    this.second = pass(/* glsl */ `
      uniform highp sampler2D rough;
      uniform vec2 halfSize;
      void main(){
        vec3 rd=normalize(rays*vec3(xy,1.));
        ivec2 size=textureSize(rough,0),at=ivec2(floor(gl_FragCoord.xy/halfSize*vec2(size)-.5));
        float t=99.,h;
        for(int i=0;i<4;i++)t=min(t,texelFetch(rough,clamp(at+ivec2(i&1,i>>1),ivec2(0),size-1),0).x);
        t=reach(rd,t,100,1.8,h);
        gl_FragColor=vec4(min(t,${far}.),0.,0.,1.);
      }`);
    this.third = pass(/* glsl */ `
      uniform highp sampler2D half_;
      uniform vec2 halfSize,size,nudge;
      uniform float aspect;
      ${paint}
      void main(){
        vec2 uv=xy+nudge/size*vec2(2.*aspect,2.);
        vec3 rd=normalize(rays*vec3(uv,1.));
        // The nine rays of the small picture round this pixel.
        ivec2 mid=ivec2(floor((uv/vec2(aspect,1.)*.5+.5)*halfSize)),top=ivec2(halfSize)-1;
        float t=99.,back=0.,h=0.;
        for(int i=0;i<9;i++){
          float z=texelFetch(half_,clamp(mid+ivec2(i%3-1,i/3-1),ivec2(0),top),0).x;
          t=min(t,z);back=max(back,z);
        }
        t=reach(rd,.997*t,12,.5,h);
        // Either it only skims a wall and is not there yet, or it goes past an edge, and
        // then on to what is behind: never may it stop in the air between the two.
        if(h>.8*way.w*t)t=reach(rd,t,20,.5,h);
        if(h>.8*way.w*t&&t<.99*back)t=reach(rd,.99*back,16,.5,h);
        t=min(t,${far}.);
        vec3 c=paint(rd,t);
        gl_FragColor=vec4(min(max(c,vec3(0.)),vec3(24.)),t);
      }`);
    this.fourth = pass(/* glsl */ `
      uniform highp sampler2D fresh;
      uniform sampler2D before;
      uniform vec2 size;
      uniform float aspect,known;
      uniform vec4 wasSpace,wasWay;  // how far space has moved on, its scale, twist, order and roll then
      uniform vec2 wasShift;
      uniform vec3 wasStand;
      uniform mat3 wasRays;          // the inverse
      // Bright specks count for less, or one of them would light a whole neighborhood.
      vec3 tame(vec3 c){return c/(1.+max(c.r,max(c.g,c.b)));}
      vec3 wild(vec3 c){return c/max(1e-3,1.-max(c.r,max(c.g,c.b)));}
      vec3 split(vec3 c){return vec3(dot(c,vec3(.25,.5,.25)),dot(c,vec3(.5,0.,-.5)),dot(c,vec3(-.25,.5,-.25)));}
      vec3 join(vec3 c){float a=c.x-c.z;return vec3(a+c.y,c.x+c.z,a-c.y);}
      // A sharp cubic in five looks.
      vec3 old(vec2 uv){
        vec2 at=uv*size,mid=floor(at-.5)+.5,f=at-mid;
        vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f);
        vec2 w12=w1+w2,a=(mid-1.)/size,b=(mid+w2/w12)/size,c=(mid+2.)/size;
        vec4 s=vec4(texture2D(before,vec2(b.x,a.y)).rgb,1.)*w12.x*w0.y
          +vec4(texture2D(before,vec2(a.x,b.y)).rgb,1.)*w0.x*w12.y
          +vec4(texture2D(before,b).rgb,1.)*w12.x*w12.y
          +vec4(texture2D(before,vec2(c.x,b.y)).rgb,1.)*w3.x*w12.y
          +vec4(texture2D(before,vec2(b.x,c.y)).rgb,1.)*w12.x*w3.y;
        return max(vec3(0.),s.rgb/s.a);
      }
      void main(){
        ivec2 at=ivec2(gl_FragCoord.xy),top=ivec2(size)-1;
        vec3 sum=vec3(0.),sq2=sum,here=sum,soft=sum;
        float t=99.;
        for(int i=0;i<9;i++){
          vec4 s=texelFetch(fresh,clamp(at+ivec2(i%3-1,i/3-1),ivec2(0),top),0);
          vec3 c=split(tame(s.rgb));
          sum+=c;sq2+=c*c;soft+=c*float((1+(i%3&1))*(1+(i/3&1)))*.0625;
          if(i==4)here=c;
          t=min(t,s.a);
        }
        sum/=9.;
        vec3 wide=sqrt(max(vec3(0.),sq2/9.-sum*sum));
        // Where this piece of wall was one frame ago.
        vec3 p=stand+normalize(rays*vec3(xy,1.))*t;
        p.xy-=way.xy*p.z*p.z;
        float z=(p.z*shape.z+wasSpace.x)/wasSpace.y;
        // While space folds, every mirror image goes a way of its own: which one is it, and
        // where in it is this place.
        float a=mod(atan(p.y,p.x)+way.z+shift.w*p.z+3.14159265,6.2831853)-3.14159265,h=3.14159265/shape.x;
        float image=floor(.5*abs(a)/h+.5),rest=abs(a)-2.*h*image;
        vec2 q=(length(p.xy)*vec2(cos(rest),abs(sin(rest)))*shape.z+shift.yz-wasShift)/wasSpace.y;
        a=(a<0.?-1.:1.)*(6.2831853/wasSpace.w*image+(rest<0.?-1.:1.)*atan(q.y,q.x))-wasWay.z-wasSpace.z*z;
        p=vec3(length(q)*vec2(cos(a),sin(a)),z);
        p.xy+=wasWay.xy*z*z;
        p=wasRays*(p-wasStand);
        vec2 uv=p.xy/max(1e-3,p.z)/vec2(aspect,1.)*.5+.5;
        float keep=known*step(0.,p.z)*step(max(abs(uv.x-.5),abs(uv.y-.5)),.5);
        vec3 o=split(tame(old(uv)));
        vec3 d=o-sum,e=abs(d)/max(1.25*wide,vec3(1e-4));
        float off=max(1.,max(e.x,max(e.y,e.z)));
        o=sum+d/off;
        // Where the past is of no use, the neighbors have to smooth the edge.
        here=mix(here,soft,1.-.9*keep/off);
        // What rushes past gets no time to pile up, or it would smear along its way.
        keep*=.91-.22*smoothstep(3.,14.,length((uv-gl_FragCoord.xy/size)*size));
        gl_FragColor=vec4(wild(join(mix(here,o,keep))),1.);
      }`);
    this.camera = new T.Camera();
    this.quad = noCull(new T.PlaneGeometry(2, 2), this.first);
    this.stage = new T.Scene();
    for (const m of [this.first, this.second, this.third, this.fourth])
      this.stage.add(noCull(this.quad.geometry, m));
  }
  paint(renderer, width, height, tall) {
    const u = this.uniforms,
      k = Math.min(1, this.widest / width),
      x = Math.max(8, Math.ceil(width * k)),
      y = Math.max(8, Math.ceil(height * k)),
      hx = Math.ceil(x / 2),
      hy = Math.ceil(y / 2);
    if (this.fresh.width !== x || this.fresh.height !== y) this.count = 0;
    for (const t of [this.fresh, ...this.kept]) t.setSize(x, y);
    this.half.setSize(hx, hy);
    this.rough.setSize(Math.ceil(hx / 8) + 1, Math.ceil(hy / 8) + 1);
    u.size.value.set(x, y);
    u.halfSize.value.set(hx, hy);
    u.nudge.value.fromArray(jitter[this.count % 8]);
    u.pixel.value = tall / y;
    u.known.value = this.count ? 1 : 0;
    const { shape, shift } = this.last,
      gone = u.shift.value.x - shift.x;
    u.wasSpace.value.set(gone - 4 * Math.round(gone / 4), shape.z, shift.w, shape.x);
    u.wasShift.value.set(shift.y, shift.z);
    u.before.value = this.kept[this.count % 2].texture;
    const now = this.kept[(this.count + 1) % 2];
    const saved = renderer.getRenderTarget();
    for (const [material, target, high] of [
      [this.first, this.rough, hy],
      [this.second, this.half, hy],
      [this.third, this.fresh, y],
      [this.fourth, now, y],
    ]) {
      u.way.value.w = tall / high;
      this.quad.material = material;
      renderer.setRenderTarget(target);
      renderer.render(this.quad, this.camera);
    }
    renderer.setRenderTarget(saved);
    u.walls.value = now.texture;
    this.count++;
    shape.copy(u.shape.value);
    shift.copy(u.shift.value);
    u.wasWay.value.copy(u.way.value);
    u.wasStand.value.copy(u.stand.value);
    u.wasRays.value.copy(u.rays.value).invert();
  }
  dispose() {
    for (const t of [this.rough, this.half, this.fresh, ...this.kept]) t.dispose();
    for (const m of [this.first, this.second, this.third, this.fourth]) m.dispose();
    this.quad.geometry.dispose();
  }
}
