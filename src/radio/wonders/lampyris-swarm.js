import * as T from 'three';
import { TAU } from '../../random.js';
import { billboards, noCull, shader, uniform } from '../../world.js';
import { screenVertex } from '../../shaders.js';
import { scatter, additive, stageGLSL } from '../stage.js';
import { owlGLSL, settled } from './lampyris-owl.js';
import { hushGLSL } from './lampyris-words.js';

// The valley is measured from the eye. u runs across the view and v into the
// distance, in even steps of perspective, so one oscillator has the same room
// on the screen wherever it is. Textures of the scene share this frame.
export const near = 3,
  far = 60,
  across = 96,
  deep = 64;
export const halfWidth = (d) => 0.85 * d + 1.5;
export const toMap = (x, z) => {
  const d = Math.max(near, -z);
  return [0.5 + (0.5 * x) / halfWidth(d), Math.log(d / near) / Math.log(far / near)];
};

export const valleyGLSL = /* glsl */ `
uniform highp sampler2D swarm;
uniform sampler2D glowMap,land;
uniform vec3 airs[5];
uniform vec4 herald;
float wide(float d){return .85*d+1.5;}
vec2 toMap(vec3 p){
  float d=max(${near}.,-p.z);
  return vec2(.5+.5*p.x/wide(d),log(d/${near}.)/log(${far}./${near}.));
}
vec3 fromMap(vec2 m){
  float d=${near}.*pow(${far}./${near}.,m.y);
  return vec3((m.x*2.-1.)*wide(d),texture(land,m).r,-d);
}
// How bright a lantern is, by the part of its cycle that has passed.
float flash(float turn){
  turn=fract(turn);
  return smoothstep(0.,.07,turn)*exp(-6.2*max(0.,turn-.05))*smoothstep(1.,.8,turn);
}
// The light of all lanterns around a place. It fades upward.
vec3 glowOver(vec2 m,float h){return texture(glowMap,m).rgb*exp(-.34*max(0.,h-.9));}
vec3 glowAt(vec3 p){
  vec2 m=toMap(p);
  return glowOver(m,p.y-texture(land,m).r);
}
// Where that light comes from: up the slope of the map.
vec3 glowFrom(vec3 p){
  vec2 m=toMap(p);
  float c=dot(texture(glowMap,m).rgb,vec3(1.));
  vec2 g=vec2(dot(texture(glowMap,m+vec2(.018,0.)).rgb,vec3(1.)),dot(texture(glowMap,m+vec2(0.,.03)).rgb,vec3(1.)))-c;
  float h=p.y-texture(land,m).r;
  return normalize(vec3(g.x,0.,-g.y)*7./(.05+c)+vec3(0.,.55-.35*h,.5));
}
// The creature of light is a lamp of its own.
vec3 heraldAt(vec3 p,out vec3 dir){
  vec3 v=herald.xyz-p;
  float q=dot(v,v);
  dir=v*inversesqrt(q+.01);
  return mix(dye[1],dye[2],.4)*herald.w*7./(5.+q);
}
vec3 haze(vec3 c,vec3 p){
  float d=length(p-cameraPosition);
  float low=exp(-.35*max(0.,p.y-1.));
  float k=1.-exp(-max(0.,d-10.)*(.009+.017*low));
  return mix(c,mix(airs[3],airs[2],.55*low),k);
}
`;

// One phase per firefly, in turns: the Kuramoto model with a finite reach and
// a lag. Every neighbour in a window pulls a little. Nothing here knows about
// waves; they grow out of the lag and the spread of the natural rates.
const oscillate = /* glsl */ `
uniform highp sampler2D old;
uniform vec4 bond,call,front;
varying vec2 st;
void main(){
  ivec2 at=ivec2(gl_FragCoord.xy);
  vec4 me=texelFetch(old,at,0);
  vec2 pull=vec2(0.);
  float all=0.;
  for(int y=-3;y<=3;y++)for(int x=-6;x<=6;x++){
    ivec2 q=at+ivec2(x,y);
    if((x==0&&y==0)||any(lessThan(q,ivec2(0)))||q.x>=${across}||q.y>=${deep})continue;
    float w=exp(-(float(x*x)/18.+float(y*y)/4.5));
    float a=${TAU}*(texelFetch(old,q,0).r-me.r);
    pull+=w*vec2(cos(a),sin(a));
    all+=w;
  }
  pull/=all;
  // bond = strength, lag, natural rate, spread. call = the song: strength,
  // phase. front = where its wave starts and how long it takes to arrive.
  float speed=${TAU}*bond.z*(1.+bond.w*me.g);
  speed+=bond.x*(pull.y*cos(bond.y)-pull.x*sin(bond.y)+.55*sin(bond.y));
  vec2 way=(st-front.xy)*vec2(1.6,1.);
  float late=front.w>.5?dot(st-.5,front.xy):length(way);
  float ahead=${TAU}*(call.y-front.z*late-me.r);
  speed+=call.x*sin(ahead);
  speed=clamp(speed,0.,16.);
  me.r=fract(me.r+speed/${TAU}*call.w);
  me.b=mix(me.b,speed/${TAU},.2);
  me.a=mix(me.a,length(pull),.12);
  gl_FragColor=me;
}
`;
// Sum the lanterns around each texel.
const gather = /* glsl */ `
${stageGLSL}
${valleyGLSL}
uniform vec4 stir,roost;
uniform sampler2D ember;
uniform vec2 keep;
varying vec2 st;
void main(){
  vec2 at=st*vec2(${across}.,${deep}.);
  ivec2 c=ivec2(floor(at));
  vec3 light=vec3(0.);
  for(int y=-3;y<=3;y++)for(int x=-4;x<=4;x++){
    ivec2 q=c+ivec2(x,y);
    if(any(lessThan(q,ivec2(0)))||q.x>=${across}||q.y>=${deep})continue;
    vec2 v=at-vec2(q)-.5;
    vec4 s=texelFetch(swarm,q,0);
    float w=exp(-(v.x*v.x/6.+v.y*v.y/3.2));
    light+=w*flash(s.r)*mix(dye[0],dye[1],sat(.35+.8*s.a))*(.6+.6*s.a);
  }
  // While the owl is there the meadow is dark, and then a ring runs over it.
  if(stir.w+stir.y>0.){
    float ring=bell((distance(fromMap(st).xz,roost.xz)-stir.x)*.3)*stir.y;
    light=light*(1.-.8*stir.w)+7.*ring*dye[1];
  }
  light*=.08;
  // The eye keeps it: what is lit swells up, and darkens slowly.
  vec3 was=texture(ember,st).rgb;
  float up=smoothstep(-.02,.02,dot(light-was,vec3(1.)));
  gl_FragColor=vec4(mix(was,light,mix(keep.y,keep.x,up)),1.);
}
`;

// Seconds in which the light of the meadow rises, and in which it dies away.
const swell = 0.8,
  linger = 3;

export class Swarm {
  constructor(w, rng) {
    this.w = w;
    const data = new Float32Array(across * deep * 4);
    for (let i = 0; i < across * deep; i++) {
      // Bell-shaped natural rates, all different.
      const g = rng() + rng() + rng() + rng() - 2;
      data.set([rng(), g * 1.2, 0.8, 0], 4 * i);
    }
    this.seed = new T.DataTexture(data, across, deep, T.RGBAFormat, T.FloatType);
    this.seed.needsUpdate = true;
    const target = () =>
      new T.WebGLRenderTarget(across, deep, {
        type: T.FloatType,
        minFilter: T.NearestFilter,
        magFilter: T.NearestFilter,
        depthBuffer: false,
      });
    this.pair = [target(), target()];
    const lamp = () => new T.WebGLRenderTarget(160, 96, { type: T.HalfFloatType, depthBuffer: false });
    this.glow = [lamp(), lamp()];
    this.fresh = true;
    this.old = this.seed;
    this.queue = [];
    const u = w.uniforms;
    u.swarm = uniform(this.seed);
    u.glowMap = uniform(this.glow[0].texture);
    this.step = shader(
      {
        old: uniform(this.seed),
        bond: uniform(new T.Vector4()),
        call: uniform(new T.Vector4()),
        front: uniform(new T.Vector4()),
      },
      screenVertex,
      oscillate,
      { depthTest: false, depthWrite: false },
    );
    this.own = { ember: uniform(this.glow[1].texture), keep: uniform(new T.Vector2(1, 1)) };
    this.light = shader({ ...u, ...this.own }, screenVertex, gather, { depthTest: false, depthWrite: false });
    this.pass = noCull(new T.PlaneGeometry(2, 2), this.step);
    this.camera = new T.Camera();
  }
  // The music is heard on the clock, the lanterns answer when a frame is drawn.
  push(bond, call, front) {
    this.queue.push([bond, call, front]);
  }
  run(renderer) {
    const { step, pass, camera, pair } = this,
      u = this.w.uniforms;
    pass.material = step;
    let dt = 0;
    for (const [bond, call, front] of this.queue) {
      dt += call[3];
      step.uniforms.bond.value.fromArray(bond);
      step.uniforms.call.value.fromArray(call);
      step.uniforms.front.value.fromArray(front);
      step.uniforms.old.value = this.old;
      const to = pair.find((t) => t.texture !== this.old);
      renderer.setRenderTarget(to);
      renderer.render(pass, camera);
      this.old = to.texture;
    }
    this.queue.length = 0;
    u.swarm.value = this.old;
    // Nothing has changed, or two steps ran since the last picture.
    if (!dt && !this.fresh) return;
    pass.material = this.light;
    const { ember, keep } = this.own;
    keep.value.set(this.fresh ? 1 : -Math.expm1(-dt / swell), this.fresh ? 1 : -Math.expm1(-dt / linger));
    this.fresh = false;
    this.glow.reverse();
    ember.value = this.glow[1].texture;
    u.glowMap.value = this.glow[0].texture;
    renderer.setRenderTarget(this.glow[0]);
    renderer.render(pass, camera);
  }
  dispose() {
    for (const t of [...this.pair, ...this.glow, this.seed, this.step, this.light, this.pass.geometry])
      t.dispose();
  }
}

// Where lantern i flies. Each keeps to its own small stretch of the meadow
// and dips and rises there; a flash is written as a hook, like the real ones.
const flight = /* glsl */ `
${valleyGLSL}
${owlGLSL}
vec4 lantern(int i){return texelFetch(swarm,ivec2(i%${across},i/${across}),0);}
vec3 flightPath(int i,float t,float r,float s){
  vec2 cell=vec2(float(i%${across}),float(i/${across}));
  vec2 m=(cell+.15+.7*vec2(r,s))/vec2(${across}.,${deep}.);
  vec3 p=fromMap(m);
  float roam=.18+.012*-p.z;
  float a=t*(.5+.5*s)+tau*r;
  p.xz+=roam*vec2(1.5*cos(a)+.5*sin(2.3*a),.9*sin(.8*a));
  float high=fract(r*7.31+s*3.7);
  p.y=max(p.y,0.)+.32+1.5*high*high+.045*-p.z*high*sq(sq(high))+.16*sin(1.7*a+r*9.);
  return p;
}
`;

export function lanterns(w, trails) {
  const count = across * deep;
  const { layers, material } = scatter(
    w,
    count,
    /* glsl */ `
    bool called=owl.x>0.;
    int seat=${count - 1}-idx,who=called?seatOf(seat):idx;
    float own=float(who);
    vec4 s=lantern(who);
    float r=hash21(vec2(own,3.1)),q=hash21(vec2(own,17.7));
    p=flightPath(who,clock,r,q);
    float b=flash(s.r),there=0.,run=0.;
    if(stir.w+stir.y>0.)b=hushed(b,p);
    if(called&&seat<${settled})perch(seat,p,b,there,run);
    float d=-p.z;
    // Some leave the meadow to draw the creature of light.
    float away=smoothstep(5.,2.,distance(p.xz,herald.xz))*min(1.,herald.w)*(1.-step(.0001,owl.x));
    float near_=smoothstep(1.8,5.,distance(p,cameraPosition));
    paint=mix(mix(dye[0],dye[1],sat(.25+s.a+.3*(r-.5))),dye[2],.55*sq(b));
    paint=mix(paint,mix(dye[0],dye[1],sat(.2+.9*run)),there);
    paint*=(.35+5.2*b)*(1.+.5*glintHit.x);
    size=(.05+.0046*d)*mix(.55+.85*q*q,.42+.5*q*q*q,there)*(.55+.6*b);
    alpha=near_*(.07+b)*(1.-.8*away)*exp(-.014*d);
    // Over the water they are few, or they would hide the mirror.
    float wet=smoothstep(.4,-1.,texture(land,toMap(p)).g);
    alpha*=1.-wet*step(.14,r)*(1.-there);
    p.y+=.02;
    alpha*=mix(wordsHush(p),1.,there);
  `,
    {
      order: 12,
      code: flight + hushGLSL,
      fragment: /* glsl */ `
      float r2=dot(st,st);
      float k=exp(-r2*60.)*1.6+.2*exp(-r2*9.)+.045*exp(-r2*3.)-.0022;
      gl_FragColor=vec4(paint*max(0.,k)*alpha*smoothstep(1.,.8,r2),0.);
    `,
    },
  );
  layers.enable(1);
  material.setValues({
    blending: T.CustomBlending,
    blendSrc: T.OneFactor,
    blendDst: T.OneMinusSrcAlphaFactor,
  });
  // The last two seconds of a flight, as film would keep them: a line where
  // the lantern was lit and nothing in between.
  const strip = new T.PlaneGeometry(1, 1, 26, 1);
  const g = billboards(trails, {});
  g.index = strip.index;
  g.setAttribute('position', strip.attributes.position);
  g.setAttribute('uv', strip.attributes.uv);
  const vert = /* glsl */ `
    ${stageGLSL}
    ${flight}
    varying float side;
    varying vec3 paint;
    void main(){
      int i=int((float(gl_InstanceID)*${(count / trails).toFixed(4)}));
      vec4 s=lantern(i);
      float id=float(i),r=hash21(vec2(id,3.1)),q=hash21(vec2(id,17.7));
      float ago=2.3*uv.x;
      vec3 p=flightPath(i,clock-ago,r,q),o=flightPath(i,clock-ago-.05,r,q);
      vec4 a=viewMatrix*vec4(p,1.),b=viewMatrix*vec4(o,1.);
      vec2 way=normalize(a.xy/a.z-b.xy/b.z+vec2(1e-5));
      float lit=flash(s.r-ago*max(.3,2.*s.b));
      a.xy+=vec2(-way.y,way.x)*(uv.y-.5)*(.011-.0014*a.z)*(.35+.65*lit);
      side=uv.y*2.-1.;
      paint=mix(dye[0],dye[1],sat(.3+s.a))*sqrt(lit)*sq(1.-uv.x)*1.05*exp(.012*a.z)*smoothstep(-4.,-6.,a.z);
      paint*=1.-min(1.,herald.w)*smoothstep(5.,2.,distance(p.xz,herald.xz));
      paint*=1.-min(1.,2.*owl.x);
      gl_Position=projectionMatrix*a;
    }
  `;
  const frag = `
    varying float side;
    varying vec3 paint;
    void main(){gl_FragColor=vec4(paint*exp(-3.*side*side),1.);}
  `;
  const mesh = noCull(g, shader(w.uniforms, vert, frag, { ...additive, side: T.DoubleSide }), 11);
  w.scene.add(mesh);
}

// The same lanterns once more, over the horizon: the star of a firefly stands
// as high as the firefly lies low. A wave that runs away over the meadow runs
// up into the sky.
export function stars(w) {
  scatter(
    w,
    1500,
    /* glsl */ `
    int i=(idx*2654+91)%${across * deep};
    vec4 s=lantern(i);
    vec2 cell=vec2(float(i%${across}),float(i/${across}));
    float r=hash21(vec2(id,5.3)),q=hash21(vec2(id,9.1));
    vec2 m=(cell-1.5+4.*vec2(r,q))/vec2(${across}.,${deep}.);
    float up=.05+.62*pow(1.-m.y,1.15);
    p=cameraPosition+190.*normalize(vec3((m.x*2.-1.)*1.02,up,-1.));
    float b=flash(s.r),rank=pow(fract(r*31.7),5.);
    paint=mix(vec3(.62,.8,1.25),dye[1]*1.1,sat(1.3*b));
    size=(.3+.75*rank)*(.85+.9*b);
    alpha=(.16+.6*rank+1.5*b*(.35+rank))*smoothstep(.05,.2,up);
  `,
    {
      order: -90,
      code: flight,
      fragment: /* glsl */ `
      float r2=dot(st,st);
      gl_FragColor=vec4(paint,(1.5*exp(-r2*26.)+.06*exp(-r2*4.))*alpha*smoothstep(1.,.7,r2));
    `,
    },
  ).layers.enable(1);
}
