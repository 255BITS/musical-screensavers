// The scenery is of ribbon too, and it is one long panorama: a row of firs behind the
// present, a garden for the butterfly, a theater for the dancer, roofs under the moon for
// the cat, sunrise for the horse, and a rainbow over the clouds. The ribbon flies from one
// place into the next, and halfway we see both.
import * as T from 'three';
import { mix, smooth } from '../random.js';
import { color, uniform } from '../world.js';
import { apart } from './silks-path.js';

// From one place to the next, on the far cloth.
export const span = 27;
// view: how far we look past the figure, how near we stand, how high and how far round it.
// airs: high up, low down, the light. land: hills, clouds, curtains, rays. more: firs, roofs,
// a spotlight, a rainbow. disc: to the side, up, its size, how much of it is dark.
// blooms: x, y, size, tone; they hang, or have stems.
export const scenes = {
  gift: {
    view: [0.5, 0.97, 0.5, -0.12],
    airs: [0x101a4c, 0x8a4c78, 0xffcf9a],
    land: [0.16, 0, 0, 0],
    more: [1, 0, 0, 0],
    disc: [0, 0, 0, 0],
    hang: 1,
    blooms: [
      [-8.6, 7.4, 1.35, 0.1],
      [-5.6, 9.2, 0.95, 0.55],
      [6.6, 8.4, 1.45, 0.95],
      [3.9, 9.6, 0.85, 0.1],
      [-11, 9, 1.05, 0.9],
      [9.7, 9.3, 1, 0.5],
      [11.4, 6.6, 0.8, 0.2],
    ],
  },
  butterfly: {
    view: [1.3, 0.94, -0.9, 0.16],
    airs: [0x1c86a4, 0xf0c79a, 0xfff0c0],
    land: [0.5, 0, 0, 0],
    more: [0, 0, 0, 0],
    disc: [0, 0, 0, 0],
    hang: 0,
    blooms: [
      [-8.4, 5.6, 1.5, 0.62],
      [-11.2, 3.4, 1.3, 0.97],
      [5.8, 7.6, 2.9, 0.95],
      [10.6, 4.6, 1.9, 0.55],
      [3.6, 2.5, 1.1, 0.35],
      [-5.6, 2.7, 1.2, 0.95],
      [8.1, 2.1, 0.9, 0.2],
    ],
  },
  dancer: {
    view: [1.9, 0.94, 0.4, 0],
    airs: [0x150a30, 0x6a2450, 0xffd9a8],
    land: [0, 0, 1, 0],
    more: [0, 0, 1, 0],
    disc: [0, 0, 0, 0],
    hang: 0,
    blooms: [],
  },
  cat: {
    view: [0.2, 0.92, -0.5, -0.1],
    airs: [0x0a1138, 0x44509c, 0xf4ecd8],
    land: [0.42, 0, 0, 0],
    more: [0, 1, 0, 0],
    disc: [-7.6, 7.4, 2.1, 1],
    hang: 1,
    blooms: [
      [-11.4, 8.4, 0.55, 0.95],
      [-3.6, 9.4, 0.42, 0.9],
      [8.6, 8.3, 0.55, 0.92],
      [10.9, 6.2, 0.6, 0.96],
      [0.4, 9.9, 0.4, 0.9],
      [6.0, 9.7, 0.36, 0.97],
      [11.9, 9.4, 0.42, 0.93],
    ],
  },
  horse: {
    view: [-1.5, 1, -1.1, 0.14],
    airs: [0x2a2a66, 0xd8707a, 0xffd48a],
    land: [0.72, 0, 0, 1],
    more: [0, 0, 0, 0],
    disc: [-5.6, 2.2, 5.4, 0],
    hang: 0,
    blooms: [],
  },
  pegasus: {
    view: [0.6, 1.06, -1.2, -0.14],
    airs: [0x26286c, 0xdc92ac, 0xffe0b8],
    land: [0, 0.7, 0, 0],
    more: [0, 0, 0, 1],
    disc: [0, 0, 0, 0],
    hang: 1,
    blooms: [],
  },
};

const four = (n = 2) => uniform(Array.from({ length: n }, () => new T.Vector4()));
export class Scenery {
  constructor(shift, rng) {
    this.airs = Object.fromEntries(
      Object.entries(scenes).map(([name, { airs }]) => [
        name,
        airs.map((c) => color(c).offsetHSL(0.02 * Math.tanh(shift), 0, 0)),
      ]),
    );
    this.nudge = Array.from({ length: 14 }, () => rng() - 0.5);
    this.uniforms = {
      // The light that falls on the figures.
      airs: uniform([0, 1, 2].map(() => new T.Color())),
      // Where we were, and where we go: two of each.
      skies: uniform(Array.from({ length: 6 }, () => new T.Color())),
      land: four(),
      more: four(),
      discs: four(),
      blooms: four(14),
      hangs: uniform(new T.Vector2()),
      // The middle of the picture on the far cloth, that of the place we go to, and how far
      // we have come in all.
      pan: uniform(new T.Vector3()),
    };
  }
  set(from, to, k, beat, middle, count) {
    const u = this.uniforms;
    [from ?? to, to].forEach((name, side) => {
      const one = scenes[name];
      this.airs[name].forEach((c, i) => u.skies.value[3 * side + i].copy(c));
      u.land.value[side].fromArray(one.land);
      u.more.value[side].fromArray(one.more);
      u.discs.value[side].fromArray(one.disc);
      u.hangs.value.setComponent(side, one.hang);
      for (let i = 0; i < 7; i++) {
        const [x, y, size, tone] = one.blooms[i] ?? [0, 0, 0, 0];
        u.blooms.value[7 * side + i].set(
          x + 0.6 * this.nudge[i],
          y + 0.6 * this.nudge[i + 7],
          size * (1 + 0.05 * beat),
          tone,
        );
      }
    });
    u.airs.value.forEach((c, i) =>
      c.copy(this.airs[from ?? to][i]).lerp(this.airs[to][i], smooth(0.2, 0.8, k)),
    );
    u.pan.value.set(middle, middle + span * (from ? 1 - k : 0), span * count);
    if (!from) u.pan.value.y = mix(middle, u.pan.value.y, k);
  }
}

export const skyGLSL = /* glsl */ `
  uniform vec4 foot,land[2],more[2],discs[2],blooms[14];
  uniform vec3 skies[6],pan;
  uniform vec2 hangs;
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
    float h=q.y,on_=q.x-pan.y,x=on_+pan.z;
    vec4 drift=fieldAt(neuralA,field2,8,vec2(.05*x+.004*swift,.16*h)+salt);
    // One place goes over into the other; what stands in them has a side.
    const float HALF=${span.toFixed(1)}/2.;
    float there=smoothstep(-HALF-6.,-HALF+6.,on_);
    int side=on_<-HALF?0:1;
    float X=side<1?on_+${span.toFixed(1)}:on_,edge_=smoothstep(HALF,HALF-4.,abs(X));
    vec4 props=mix(land[0],land[1],there),also=more[side],disc=discs[side];
    vec3 airs[3];
    // Between two airs lies a dusk, never gray.
    for(int i=0;i<3;i++)airs[i]=mix(skies[i],skies[i+3],there)*(1.-.35*there*(1.-there));
    vec3 c=mix(airs[1],airs[0],smoothstep(-1.,9.5+drift.x,h));
    c+=airs[2]*.12*bell((h-1.6-.5*drift.y)*.42)*(.8+.3*lightLevel.x);
    float moon=disc.w;
    vec2 d=vec2(X,h)-disc.xy;
    float r=length(d),a=atan(d.y,d.x);
    px+=soft*.5;
    // Rays, broad as sashes.
    float beams=land[side].w*edge_;
    if(beams>.001){
      float k=a*16./tau+.05*swift,aa=px*16./(tau*max(r,1.));
      float f=abs(fract(k)-.5)*2.;
      float on=smoothstep(.5-2.*aa-.02,.5+2.*aa+.02,f)*beams*smoothstep(disc.z,disc.z+.6,r);
      vec3 sash=satin(mix(airs[1],airs[2],.35),k*2.+.5,2.*aa);
      c=mix(c,mix(c,sash,.55),on*exp(-.05*max(0.,r-disc.z)));
    }
    c+=airs[2]*.15*exp(-.42*max(0.,r-disc.z))*step(.01,disc.z)*edge_;
    // The disc is a ribbon rolled up.
    float on=smoothstep(px,-px,r-disc.z);
    if(on>0.&&disc.z>.01){
      float wide=disc.z/mix(9.,5.,moon),k=r/wide-a/tau-.06*swift;
      vec3 roll=airs[2]*(.6+.12*d.y/disc.z+.05*drift.z);
      vec3 lit=roll*(.92+.13*sin(pi*fract(k)))*(1.-.2*bell(min(fract(k),1.-fract(k))/(.06+px/wide)));
      vec2 e=d-disc.z*vec2(.42,.2);
      float dark=moon*smoothstep(px,-px,length(e)-disc.z*.9);
      c=mix(c,mix(lit,c*1.12+airs[1]*.05,dark),on);
    }
    // A spotlight from the wings, on a cloth in deep folds.
    if(also.z>.001){
      float fold=X*2.6+1.3*sin(.45*X)+.25*sin(.5*h+X);
      c=mix(c,mix(airs[0],airs[1],.5)*(.72+.34*sin(fold)+.14*sin(2.3*fold+1.)),.6*also.z*edge_);
      float t=(13.-h)/13.,s=abs(X+4.7+3.5*(1.-t));
      c+=airs[2]*also.z*(.34*smoothstep(.5+2.7*t,.35+2.3*t,s)+.1*exp(-.5*s))*(.75+.25*lightLevel.x);
    }
    // Hills, the far ones first.
    if(props.x>.001)for(int j=0;j<4;j++){
      float n=float(j),s=.23+.07*n;
      float p=s*x+2.4*n+salt+.01*swift*(n+1.);
      float top_=(5.2-1.02*n)*props.x+.62*sin(p)+.32*sin(1.9*p+n)+.3*sin(.13*x+n);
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
    // Firs, each of a few skirts of ribbon.
    if(also.x>.001)for(int j=0;j<2;j++){
      float n=float(j),w_=4.6-1.1*n,p=X/w_+.37*n;
      float i=floor(p+.5),tall=(7.4-2.6*n)*(.8+.2*sin(4.7*i+2.*n+salt))*step(abs((i-.37*n)*w_),HALF-2.3)-step(also.x,.5);
      float s=abs(p-i)*w_,k=(tall-h)/(.98-.16*n);
      float rim=(.03+.32*(.55*k+.45*fract(k))*(.98-.16*n)*1.15)*step(0.,k);
      rim=min(rim,.5*w_*1.02);
      float e=min(rim-s,tall-h);
      c*=1.-.3*exp(-3.*max(0.,-e))*step(e,0.);
      float in_=smoothstep(-px,px,e);
      if(in_>0.){
        vec3 fir=mix(ramp(fract(.02+.04*floor(k)+.5))*.62,airs[1],.42-.3*n);
        c=mix(c,satin(fir,k+.1*s,1.2*px),in_);
      }
    }
    // Roofs, with here and there a lamp behind a window.
    if(also.y>.001)for(int j=0;j<3;j++){
      float n=float(j),w_=3.9-.35*n,p=X/w_+.41*n+.13;
      float i=floor(p),f=p-i-.5,odd=fract(sin(12.99*i+7.1*n+floor(salt))*43.7);
      float wall=mix(-3.,4.6-1.35*n+1.1*odd,step(abs((i+.37-.41*n)*w_),HALF-5.+1.5*n)),roof=wall+(1.25+.5*odd)*(1.-2.*abs(f));
      float e=(roof-h)*.8;
      // A chimney.
      vec2 o=vec2((f-.24)*w_,h-wall-.9);
      e=max(e,min(.2-abs(o.x),.75-abs(o.y)));
      c*=1.-.35*exp(-2.4*max(0.,-e))*step(e,0.);
      float in_=smoothstep(-px,px,e);
      if(in_>0.){
        float tiles=step(wall,h);
        vec3 house=mix(ramp(fract(.31*i+.27*n))*mix(.3,.62,tiles),airs[1],.52-.17*n);
        c=mix(c,satin(house,mix(h/.62,(roof-h)/.42,tiles),px/.45),in_);
        vec2 g=vec2(abs(f)*w_-.62,h-wall+.85);
        float pane=max(abs(g.x)-.24,abs(g.y)-.36);
        float lit=step(.45,fract(odd*7.3+.5*step(0.,f)))*(.8+.2*sin(.7*swift+9.*odd));
        vec3 lamp=mix(airs[0]*.7,vec3(1.,.62,.25),lit);
        lamp*=1.-.5*smoothstep(.05,.02,min(abs(g.x),abs(g.y+.05)));
        c=mix(c,lamp,in_*smoothstep(px,-px,pane));
        c=mix(c,vec3(.95,.66,.34)*.6,in_*smoothstep(.06+px,.06,abs(pane)));
      }
    }
    // A rainbow, a sash for each color.
    if(also.w>.001){
      float r_=length(vec2(X-1.2,(h+3.4)*1.05)),k=(11.8-r_)/.72;
      float in_=smoothstep(0.,2.*px/.72,k)*smoothstep(7.,7.-2.*px/.72,k)*also.w;
      if(in_>0.)c=mix(c,mix(satin(mix(.52+.36*cos(6.2832*(floor(k)/7.5+vec3(0.,.67,.33))),airs[2],.3),k,px/.72),airs[1],.26),in_);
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
    float e=(.3+.32*min(1.,1.6*max(props.x,props.y)))+.05*sin(.5*x+salt)-h;
    if(e>-3.*px){
      vec3 shore=mix(ramp(.2+.55*step(.31,e))*.5,airs[1],.6);
      c=mix(c,satin(shore,e/.31,px/.31),smoothstep(-px,px,e));
    }
    for(int j=0;j<7;j++){
      vec4 b=blooms[j+7*side];
      if(b.z<.01)continue;
      vec2 o=vec2(X-b.x,h-b.y);
      // A stem, or a thread.
      float bend=hangs[side]>.5?0.:.35*sin(1.1*o.y+b.x)*smoothstep(0.,-2.,o.y);
      float hang=hangs[side];
      float s=abs(o.x-bend),thick=hang>.5?.03:.11;
      float stem=smoothstep(thick+px,thick-px,s)*step(0.,hang>.5?o.y:-o.y);
      c=mix(c,hang>.5?vec3(.8,.58,.32):mix(dye[0]*.5,airs[1],.3)*(1.2-3.*s),stem);
      float l=length(o);
      if(l>b.z*1.5)continue;
      float n=5.+float(j%3)*2.,t=atan(o.y,o.x)+.05*swift*(float(j%2)*2.-1.);
      float rim=b.z*(hang>.5&&moon>.5?mix(.42,1.,pow(abs(cos(.5*5.*t)),3.)):.8+.2*sqrt(abs(cos(.5*n*t))));
      c*=1.-.4*exp(-3.*max(0.,l-rim)/b.z)*step(rim,l)*smoothstep(1.5,.9,l/b.z);
      float in_=smoothstep(px,-px,l-rim);
      if(in_>0.){
        float k=5.*l/rim;
        vec3 leaf=ramp(fract(b.w+.13*floor(k)));
        leaf=mix(leaf*.8,airs[1],.22);
        if(moon>.5&&hang>.5)leaf=airs[2]*.8;
        c=mix(c,satin(leaf,k,5.*px/rim),in_);
      }
    }
    // Curtains that are held back, and swags above: a stage that stands in the open.
    float stage=max(land[0].z*step(on_,-HALF+5.),land[1].z*step(-HALF-5.,on_));
    if(stage>.001){
      float mid=land[1].z>.5?on_:on_+${span.toFixed(1)},u=abs(mid),y=h-3.2;
      float edge=12.2-.105*y*y*step(0.,y)-.16*y*y*step(y,0.),far_=17.2+.35*sin(1.3*h)+.3*sin(.5*h+1.),e=min(u-edge,far_-u);
      vec3 red=mix(dye[1]*.42,airs[0],.25);
      float away=smoothstep(18.4,17.4,u);
      c*=1.-.45*exp(-1.3*max(0.,-e))*step(e,0.)*away;
      float in_=smoothstep(-px,px,e);
      if(in_>0.){
        float wide=(17.4-edge)/7.;
        c=mix(c,satin(red*(.75+.4*sin(1.7*(u-edge)/wide)),(u-edge)/wide+.05*sin(.8*h+swift*.6),px/wide),in_);
        c=mix(c,vec3(.95,.66,.34)*(.35+.4*bell(y/.1)),in_*smoothstep(.17+px,.17,abs(y+.12*(u-14.))));
      }
      float f=fract(mid/4.7+.5)*2.-1.;
      e=min(h-8.6-1.35*f*f,far_-u);
      c*=1.-.45*exp(-1.8*max(0.,-e))*step(e,0.)*away;
      in_=smoothstep(-px,px,e);
      if(in_>0.)c=mix(c,satin(red*1.15,(h-8.6-1.35*f*f)/.42,px/.42),in_);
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
