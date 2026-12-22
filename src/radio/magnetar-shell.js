// A shell in curved pieces that fit without a gap. The star and its egg wear the same one.
import * as T from 'three';
import { random, TAU } from '../random.js';
import { batch } from './stage.js';
import { cross, dot, unit } from './hide.js';
import { eggGLSL } from './magnetar-egg.js';

const { atan, cos, sin, sqrt } = Math;
export const thin = 0.93;

// Around a center each piece reaches as far as the border to its neighbors.
// cell: its center and number. lay: how far from its border, and whether it is the inside.
export function shell(n, seed, across = 48, rings = 5) {
  const rng = random(seed),
    centers = Array.from({ length: n }, (_, i) => {
      const y = 1 - (2 * i + 1) / n,
        a = i * 2.39996 + 0.7 * (rng() - 0.5),
        q = sqrt(1 - y * y);
      return unit([q * cos(a), y + 0.16 * (rng() - 0.5), q * sin(a)]);
    });
  const position = [],
    cell = [],
    lay = [],
    index = [];
  // Borders are a little ragged, the same on both sides.
  const rough = ([x, y, z]) => {
    const k = 0.028;
    return unit([
      x + k * sin(9 * y + 4 * z) + 0.4 * k * sin(31 * z),
      y + k * sin(8 * z + 5 * x + 2) + 0.4 * k * sin(29 * x),
      z + k * sin(10 * x + 3 * y + 4) + 0.4 * k * sin(33 * y),
    ]);
  };
  centers.forEach((c, id) => {
    const s = unit(cross(c, Math.abs(c[1]) > 0.8 ? [1, 0, 0] : [0, 1, 0])),
      t = cross(c, s),
      from = position.length / 3;
    const rows = [
      ...Array.from({ length: rings + 1 }, (_, i) => [i / rings, 1, 0]),
      [1, thin, 1],
      [0.5, thin, 1],
      [0, thin, 1],
    ];
    const reach = Array.from({ length: across }, (_, j) => {
      const a = (TAU * j) / across,
        d = [0, 1, 2].map((i) => s[i] * cos(a) + t[i] * sin(a));
      let far = 9;
      centers.forEach((p, o) => {
        const side = dot(d, p);
        if (o !== id && side > 1e-4) far = Math.min(far, atan((1 - dot(c, p)) / side));
      });
      return [d, far];
    });
    rows.forEach(([k, high, inner], i) => {
      for (let j = 0; j < across; j++) {
        const [d, far] = reach[j],
          a = far * k,
          p = rough([0, 1, 2].map((q) => c[q] * cos(a) + d[q] * sin(a)));
        position.push(...p.map((x) => x * high));
        cell.push(...c, id);
        lay.push(far * (1 - k), inner);
        if (!i) continue;
        const at = from + i * across + j,
          next = from + i * across + ((j + 1) % across);
        index.push(at, at - across, next, next, at - across, next - across);
      }
    });
  });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setAttribute('cell', new T.Float32BufferAttribute(cell, 4));
  g.setAttribute('lay', new T.Float32BufferAttribute(lay, 2));
  g.setIndex(index);
  return g;
}

const pieces = /* glsl */ `
attribute vec4 cell;
attribute vec2 lay;
varying vec3 rest;
varying vec4 bit;   // to the border, inside, a number of its own, how far it has come loose
vec3 spun(vec3 p,vec3 axis,float a){return p*cos(a)+cross(axis,p)*sin(a)+axis*dot(axis,p)*(1.-cos(a));}
`;
const seen = 'varying vec3 rest;varying vec4 bit;';

// The star comes apart, and what was its surface stands around the bird like a halo.
// burst: how far the cracks are, how far the pieces have gone.
export function starShell(w, geometry, code) {
  return batch(
    w,
    geometry,
    1,
    /* glsl */ `
    vec3 c=cell.xyz;
    float own=fract(cell.w*.618),lag=fract(cell.w*.7548);
    float g=smoothstep(0.,1.,burst.y*1.3-.3*lag);
    rest=normalize(position);
    bit=vec4(lay,own,g);
    vec3 axis=normalize(vec3(own-.5,lag-.5,.3));
    vec3 local=(position-c*.96)*radius;
    float spin=g*(1.3+5.*own)+g*.22*swift*(own-.4);
    local=spun(local,axis,spin)*(1.-.32*g);
    float a=atan(c.y,c.x)+.9*g*(lag-.5)+.035*swift*g;
    float flat_=length(c.xy),far=mix(4.9,8.3,own);
    vec2 ring=vec2(cos(a)*1.12,sin(a)*.86);
    float out_=mix(radius*.96*flat_,far,g)+1.5*sin(pi*g)*(1.-flat_);
    float deep=mix(radius*.96*c.z,-3.4-1.4*lag,g*g)+2.4*sin(pi*g)*max(0.,c.z);
    p=primary()+vec3(mix(vec2(cos(a),sin(a)),ring,g)*out_,deep)+local;
    // It heaves before it breaks, and the music shakes it.
    p+=c*(.05*burst.x+.09*burst.x*punch.x)*(1.-g)*step(.3,own);
    p+=vec3(0.,.12*sin(.8*clock+9.*own)+.25*mass.x*g,0.)*g;
  `,
    {
      code: code.star + eggGLSL + 'uniform vec4 burst;' + pieces,
      fragmentCode: code.surface + 'uniform vec4 burst;' + seen,
      fragment: /* glsl */ `
      vec3 n=normalize(rest),v=normalize(cameraPosition-at);
      vec3 real=normalize(cross(dFdx(at),dFdy(at)));
      if(dot(real,v)<0.)real=-real;
      float limb=pow(sat(1.-dot(n,v)),3.)*(1.-bit.w);
      vec3 fire=starfire(n,limb);
      // Cracks run from the border inwards; away from the fire a piece cools to a crust.
      float grown=smoothstep(0.,.3,burst.x*1.4-.5*bit.z),open_=.0085*burst.x*(1.+.8*punch.x)*(.45+1.1*noise(rest.xy*7.+rest.z*5.));
      float w_=fwidth(bit.x)*.8+.002,line=grown*smoothstep(open_+w_,open_-w_*.5,bit.x);
      vec3 hot=mix(dye[2],vec3(1.,.97,.9),.35)*1.7,ash=mix(ember[1],ember[0],.35);
      fire*=1.-.35*grown*(1.-line)*smoothstep(.2,.05,bit.x);
      fire+=dye[2]*grown*exp(-24.*bit.x)*.55*(1.+.6*punch.x);
      fire=mix(fire,hot,line*(1.-smoothstep(.1,.6,bit.w)));
      vec3 toBird=normalize(primary()+vec3(0.,1.,0.)-at);
      vec3 crust_=fire*.3+dye[1]*.12*pow(1.-sat(dot(real,v)),2.)+mix(dye[1],dye[2],.4)*sat(dot(real,toBird))*(.3+.3*mass.x)*(.5+.6*noise(rest.xy*17.+rest.z*9.));
      fire=mix(fire,crust_*.8+ash*.75*exp(-34.*bit.x),smoothstep(.05,.75,bit.w));
      if(bit.y>.5){
        // The inside: still soft, with veins that go on glowing.
        float vein=fbm(rest.xy*5.+rest.z*4.+3.),glow_=smoothstep(.022,.0,abs(vein-.5))+.25*smoothstep(.08,.0,abs(vein-.5));
        vec3 cold=mix(dye[0],dye[1],vein)*.16*(.4+.9*vein)+ash*glow_*(.45+.5*mass.x)+dye[2]*.1*sat(dot(real,toBird));
        fire=mix(mix(dye[1],hot,.35+.6*vein)*.75,cold,smoothstep(0.,.7,bit.w));
      }
      gl_FragColor=vec4(fire,1.);
    `,
      material: { side: T.DoubleSide },
    },
  );
}

// The shell of the small egg flies apart for good.
export function eggShell(w, geometry, star) {
  batch(
    w,
    geometry,
    1,
    /* glsl */ `
    float t=shell.w,own=fract(cell.w*.618),lag=fract(cell.w*.7548);
    rest=position;bit=vec4(lay,own,exp(-t*(.35+.4*lag)));
    if(shell.z<=0.||t>9.)p=vec3(0.,0.,99.);
    else{
      vec3 c=cell.xyz,axis=normalize(vec3(own-.5,lag-.5,.35));
      vec3 local=spun((position-c*.96)*egg.w,axis,t*(.7+1.9*own));
      float gone=(1.-exp(-1.5*t))*(.75+1.*own)+.12*t;
      p=local*(1.-smoothstep(5.,9.,t))+egg.xyz+c*(egg.w*.96+gone)-vec3(0.,.02*t*t,0.);
    }
  `,
    {
      code: star + eggGLSL + pieces,
      fragmentCode: star + eggGLSL + seen,
      fragment: /* glsl */ `
      vec3 n=normalize(cross(dFdx(at),dFdy(at))),v=normalize(cameraPosition-at);
      if(dot(n,v)<0.)n=-n;
      float day=sat(dot(n,normalize(primary()-at))*.8+.2),heat=bit.w;
      float grain=fbm(rest.xy*7.+rest.z*5.);
      vec3 c=mix(vec3(.04,.035,.06),vec3(.36,.29,.31),grain)*(.1+mix(dye[1],dye[2],.5)*day);
      c+=mix(ember[1],ember[0],.5)*exp(-20.*bit.x)*heat*.8;
      if(bit.y>.5)c=mix(ember[1]*.12,mix(ember[1],ember[0],.3+.5*grain)*1.2,heat);
      gl_FragColor=vec4(c,1.);
    `,
    },
  );
}
