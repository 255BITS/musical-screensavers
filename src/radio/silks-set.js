// The scenery is of ribbon too, and every figure has its own: garlands over the present, a
// garden for the butterfly, a theater for the dancer, a night of clouds for the sleeper, and
// hills at sunrise for the horse. It folds itself away as the ribbon flies on.
import * as T from 'three';
import { clamp, mix, smooth } from '../random.js';
import { color, uniform } from '../world.js';
import { apart } from './silks-path.js';

const { sin, min, max } = Math;
// airs: high up, low down, the light. props: hills, clouds, curtains, rays. moon: how much of
// the disc is in the dark. view: how far we look past the figure and how near we stand; how
// far the disc is to the side and higher, and how large. blooms: x, y, size, tone; they hang when they are high.
export const scenes = {
  gift: {
    view: [0, 1, 2.6, -0.3, 1],
    airs: [0x152050, 0x8a4c78, 0xffcf9a],
    props: [0.35, 0, 0.35, 0],
    moon: 0,
    hang: 1,
    blooms: [
      [-8.6, 6.4, 1.5, 0.1],
      [-6.1, 8.0, 1.05, 0.55],
      [8.3, 6.8, 1.6, 0.95],
      [5.9, 8.3, 0.95, 0.1],
      [-10.9, 8.2, 1.15, 0.9],
      [10.9, 8.1, 1.1, 0.5],
      [11.6, 4.6, 0.9, 0.2],
    ],
  },
  butterfly: {
    view: [-0.9, 1.03, -5.2, 0, 1],
    airs: [0x12405c, 0x6fa79a, 0xfff0c0],
    props: [0.62, 0, 0, 0],
    moon: 0,
    hang: 0,
    blooms: [
      [-7.6, 5.4, 1.9, 0.62],
      [-10.6, 3.6, 1.7, 0.97],
      [7.9, 5.9, 2.05, 0.95],
      [10.9, 4.0, 1.75, 0.55],
      [5.6, 2.7, 1.2, 0.35],
      [-5.0, 2.4, 1.1, 0.95],
      [-12.6, 6.9, 1.6, 0.4],
    ],
  },
  dancer: {
    view: [1.1, 1, -3, 0.2, 1],
    airs: [0x1a0f38, 0x7a2f56, 0xffd9a8],
    props: [0, 0, 1, 0.55],
    moon: 0,
    hang: 0,
    blooms: [],
  },
  woman: {
    view: [0, 1, 0, 0, 1],
    airs: [0x0b1238, 0x3c4c96, 0xf4ecd8],
    props: [0, 1, 0, 0],
    moon: 1,
    hang: 1,
    blooms: [
      [-8.9, 6.6, 0.62, 0.95],
      [-6.6, 8.6, 0.42, 0.9],
      [8.6, 7.7, 0.55, 0.92],
      [10.9, 5.4, 0.7, 0.96],
      [-11.4, 8.3, 0.5, 0.9],
      [6.6, 9.2, 0.36, 0.97],
      [12.4, 8.6, 0.42, 0.93],
    ],
  },
  horse: {
    view: [-1.2, 1, -5.4, -0.9, 1.3],
    airs: [0x2a2a66, 0xd8707a, 0xffd48a],
    props: [1, 0, 0, 1],
    moon: 0,
    hang: 0,
    blooms: [],
  },
  pegasus: {
    view: [-0.4, 1.05, 4.6, 0.4, 1.2],
    airs: [0x141a50, 0x8a5aa8, 0xffe0b8],
    props: [0, 0.8, 0, 1],
    moon: 0,
    hang: 1,
    blooms: [],
  },
};

export class Scenery {
  constructor(shift, rng) {
    this.airs = Object.fromEntries(
      Object.entries(scenes).map(([name, { airs }]) => [
        name,
        airs.map((c) => color(c).offsetHSL(0.02 * Math.tanh(shift), 0, 0)),
      ]),
    );
    this.dusk = [0x231c5c, 0xa8507e, 0xffd0a0].map((c) => color(c));
    this.nudge = Array.from({ length: 14 }, () => rng() - 0.5);
    this.uniforms = {
      airs: uniform([0, 1, 2].map(() => new T.Color())),
      props: uniform(new T.Vector4()),
      blooms: uniform(Array.from({ length: 7 }, () => new T.Vector4())),
      moon: uniform(0),
      // Whether the blooms hang, and how the present figure stands with the scenery.
      hang: uniform(0),
    };
  }
  set(from, to, age, beat) {
    const u = this.uniforms,
      k = from ? smooth(0.6, 4.4, age) : 1,
      a = scenes[from ?? to],
      b = scenes[to];
    // Between two airs lies a dusk, never gray.
    const dusk = 2.4 * k * (1 - k);
    u.airs.value.forEach((c, i) =>
      c
        .copy(this.airs[from ?? to][i])
        .lerp(this.airs[to][i], k)
        .lerp(this.dusk[i], dusk),
    );
    // The old props are away before the new ones come.
    const out = smooth(0.62, 0.05, k),
      into = smooth(0.3, 0.95, k);
    u.props.value.fromArray(
      b.props.map((x, i) =>
        a.props[i] && x ? mix(a.props[i], x, k) : a.props[i] * out * (from ? 1 : 0) + x * into,
      ),
    );
    u.moon.value = mix(a.moon, b.moon, k);
    const now = k < 0.5 && from ? a : b;
    u.hang.value = now.hang;
    u.blooms.value.forEach((v, i) => {
      const one = now.blooms[i];
      if (!one) return v.set(0, 0, 0, 0);
      const wait = 0.06 * i,
        grown = now === a && from ? smooth(0.4 - wait * 0.5, 0, k) : clamp((k - 0.5 - wait * 0.4) / 0.33),
        s = grown * (1 + 0.5 * sin(3.1416 * grown) * (now === b ? 1 : 0)),
        near = now.hang ? 10.5 : 0.4;
      v.set(
        one[0] + 0.9 * this.nudge[i],
        mix(near, one[1] + 0.8 * this.nudge[i + 7], min(1, max(0, s))),
        one[2] * s * (1 + 0.05 * beat),
        one[3],
      );
    });
  }
}

export const skyGLSL = /* glsl */ `
  uniform vec4 foot,disc,props,blooms[7];
  uniform vec3 airs[3];
  uniform float moon,hang;
  // One ribbon beside the next: k counts them, a is a pixel in the same measure.
  vec3 satin(vec3 dye_,float k,float a){
    float f=fract(k),hem=min(f,1.-f);
    vec3 c=dye_*(.5+.62*sin(pi*(.12+.8*f)));
    c+=(.3*dye_+.05)*bell((f-.36)/.13);
    c*=1.-.4*smoothstep(.2,0.,f);
    float gold=smoothstep(.085+a,.085,hem)*sat(.14/a);
    return mix(c,vec3(.95,.66,.34)*(.35+.5*f),gold*.75);
  }
  vec3 above(vec3 from,vec3 ray,float soft,float px){
    float far=(-15.-from.z)/min(ray.z,-.04);
    vec3 q=from+ray*far;
    float h=q.y,x=q.x-disc.x;
    vec4 drift=fieldAt(neuralA,field2,8,vec2(.05*x+.004*swift,.16*h)+salt);
    vec3 c=mix(airs[1],airs[0],smoothstep(-1.,9.5+drift.x,h));
    c+=airs[2]*.12*bell((h-1.6-.5*drift.y)*.42)*(.8+.3*lightLevel.x);
    vec2 d=q.xy-disc.xy-vec2(disc.w,0.)+moon*vec2(1.5,-.3);
    float r=length(d),a=atan(d.y,d.x);
    px+=soft*.5;
    // Rays, broad as sashes.
    if(props.w>.001){
      float k=a*16./tau+.05*swift,aa=px*16./(tau*max(r,1.));
      float f=abs(fract(k)-.5)*2.;
      float on=smoothstep(.5-2.*aa-.02,.5+2.*aa+.02,f)*props.w*smoothstep(disc.z,disc.z+.6,r);
      vec3 sash=satin(mix(airs[1],airs[2],.35),k*2.+.5,2.*aa);
      c=mix(c,mix(c,sash,.55),on*exp(-.05*max(0.,r-disc.z)));
    }
    c+=airs[2]*.15*exp(-.42*max(0.,r-disc.z));
    // The disc is a ribbon rolled up.
    float on=smoothstep(px,-px,r-disc.z);
    if(on>0.){
      float wide=disc.z/9.,k=r/wide-a/tau-.06*swift;
      vec3 roll=airs[2]*(.6+.12*d.y/disc.z+.05*drift.z);
      vec3 lit=roll*(.92+.13*sin(pi*fract(k)))*(1.-.2*bell(min(fract(k),1.-fract(k))/(.06+px/wide)));
      vec2 e=d-disc.z*vec2(.3,.16);
      float dark=moon*smoothstep(px,-px,length(e)-disc.z*.9);
      c=mix(c,mix(lit,c*1.12+airs[1]*.05,dark),on);
    }
    // Hills, the far ones first.
    if(props.x>.001)for(int j=0;j<4;j++){
      float n=float(j),s=.23+.07*n;
      float p=s*x+2.4*n+salt+.01*swift*(n+1.);
      float top_=(5.2-1.02*n)*props.x+.62*sin(p)+.32*sin(1.9*p+n)+.05*x*(n-1.5)*(mod(n,2.)-.5);
      float slope=s*(.62*cos(p)+.61*cos(1.9*p+n));
      top_=mix(-.6,top_,smoothstep(0.,.35,props.x));
      float e=(top_-h)*inversesqrt(1.+slope*slope);
      c*=1.-.3*exp(-1.6*max(0.,-e))*step(e,0.);
      float in_=smoothstep(-px,px,e);
      if(in_>0.){
        float wide=.36+.09*n;
        vec3 land=ramp(fract(.09*floor(e/wide)+.23*n));
        land=mix(land*.55,airs[1],.68-.12*n);
        c=mix(c,satin(land,e/wide,px/wide),in_);
      }
    }
    // Clouds, rolled up like the disc.
    if(props.y>.001)for(int j=0;j<3;j++){
      float n=float(j),w_=4.4-.5*n;
      float p=x/w_+.5*n+.012*swift*(n+1.)+salt;
      // The even ones stand behind the odd ones.
      float i=2.*floor(.5*p+.5);
      for(int m=0;m<2;m++){
        if(m==1)i=2.*floor(.5*p)+1.;
        vec2 o=vec2((p-i)*w_,h-(mix(-3.,1.9-1.05*n,props.y)+.8*sin(2.4*i+n)));
        float size=w_*(.58+.09*sin(5.1*i+2.*n)),l=length(o),e=size-l;
        c*=1.-.3*exp(-3.*max(0.,-e))*step(e,0.)*smoothstep(w_,.7*w_,abs(o.x));
        float in_=smoothstep(-px,px,e);
        if(in_>0.){
          vec3 puff=mix(airs[1],airs[2],.3+.13*n)*(.62+.1*n);
          puff=mix(puff,ramp(fract(.31*i+.2*n)),.2);
          c=mix(c,satin(puff,l/.42+atan(o.y,o.x)/tau,px/.42),in_);
        }
      }
    }
    // A shore of two straight ones, so that nothing is cut by its own reflection.
    float e=.62*min(1.,1.6*max(props.x,props.y))+.05*sin(.5*x+salt)-h;
    if(e>-3.*px){
      vec3 shore=mix(ramp(.2+.55*step(.31,e))*.5,airs[1],.6);
      c=mix(c,satin(shore,e/.31,px/.31),smoothstep(-px,px,e));
    }
    for(int j=0;j<7;j++){
      vec4 b=blooms[j];
      if(b.z<.01)continue;
      vec2 o=vec2(x-b.x,h-b.y);
      // A stem, or a thread.
      float bend=hang>.5?0.:.35*sin(1.1*o.y+b.x)*smoothstep(0.,-2.,o.y);
      float s=abs(o.x-bend),thick=hang>.5?.03:.11;
      float stem=smoothstep(thick+px,thick-px,s)*step(0.,hang>.5?o.y:-o.y);
      c=mix(c,hang>.5?vec3(.8,.58,.32):mix(dye[0]*.5,airs[1],.3)*(1.2-3.*s),stem);
      float l=length(o);
      if(l>b.z*1.5)continue;
      float n=5.+float(j%3)*2.,t=atan(o.y,o.x)+.05*swift*(float(j%2)*2.-1.);
      float rim=b.z*(hang>.5&&moon>.5?mix(.42,1.,pow(abs(cos(.5*5.*t)),3.)):.8+.2*sqrt(abs(cos(.5*n*t))));
      c*=1.-.4*exp(-3.*max(0.,l-rim)/b.z)*step(rim,l);
      float in_=smoothstep(px,-px,l-rim);
      if(in_>0.){
        float k=5.*l/rim;
        vec3 leaf=ramp(fract(b.w+.13*floor(k)));
        leaf=mix(leaf*.8,airs[1],.22);
        if(moon>.5&&hang>.5)leaf=airs[2]*.8;
        c=mix(c,satin(leaf,k,5.*px/rim),in_);
      }
    }
    // Curtains that are held back, and swags above.
    if(props.z>.001){
      float u=abs(x),y=h-3.2;
      float edge=mix(17.,12.6-.105*y*y*step(0.,y)-.16*y*y*step(y,0.),props.z),e=u-edge;
      vec3 red=mix(dye[1]*.42,airs[0],.25);
      c*=1.-.45*exp(-1.3*max(0.,-e))*step(e,0.)*props.z;
      float in_=smoothstep(-px,px,e);
      if(in_>0.){
        float wide=(18.-edge)/8.;
        c=mix(c,satin(red*(.75+.4*sin(1.7*e/wide)),e/wide+.05*sin(.8*h+swift*.6),px/wide),in_);
        c=mix(c,vec3(.95,.66,.34)*(.35+.4*bell(y/.1)),smoothstep(.17+px,.17,abs(y+.12*(u-14.))));
      }
      float v=x/4.7+.5,f=fract(v)*2.-1.;
      float hem=mix(13.,8.6,min(1.,props.z*1.4))+1.35*f*f;
      e=h-hem;
      c*=1.-.45*exp(-1.8*max(0.,-e))*step(e,0.)*props.z;
      in_=smoothstep(-px,px,e);
      if(in_>0.)c=mix(c,satin(red*1.15,e/.42,px/.42),in_);
    }
    return c;
  }
  vec3 sky(vec3 ray,vec2 xy){
    float px=length(fwidth(ray))*18.;
    if(ray.y>=0.)return above(cameraPosition,ray,0.,px);
    vec3 p=cameraPosition+ray*(cameraPosition.y/max(-ray.y,1.e-4));
    if(p.z<-15.)return above(cameraPosition,ray,0.,px);
    float far=smoothstep(4.,-15.,p.z);
    vec3 r=vec3(ray.x,-ray.y,ray.z);
    r.x+=.012*sin(3.*p.z+.7*p.x+.6*swift)*far;
    vec3 c=above(p,normalize(r),.5,px);
    c*=mix(.26,.8,pow(1.-sat(-ray.y),4.));
    // A stand for each figure: gold laid in the floor.
    vec2 o=vec2(mod(p.x+${(apart / 2).toFixed(2)},${apart.toFixed(2)})-${(apart / 2).toFixed(2)},p.z);
    float l=length(o),k=l*2.2,g=abs(fract(k)-.5),w_=fwidth(l)*2.2;
    float line=smoothstep(.05+w_,.05,.5-g)*sat(.1/max(w_,.001));
    c+=vec3(.9,.6,.3)*.22*line*smoothstep(3.7,3.4,l)*(.5+.8*bell(l-3.*fract(.25*swift)))*(.7+lightLevel.y);
    vec2 d=(p.xz-foot.xy)*vec2(1.,1.5);
    c*=1.-.45*foot.w*exp(-dot(d,d)/(foot.z*foot.z));
    return c;
  }
`;
