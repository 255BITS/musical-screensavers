// A shell in curved pieces that fit without a gap. The star and its egg wear the same one.
import * as T from 'three';
import { random, TAU } from '../random.js';
import { batch } from './stage.js';
import { cross, dot, unit } from './hide.js';
import { eggGLSL } from './magnetar-egg.js';

const { atan, cos, sin, sqrt } = Math;

// Around a center each piece reaches as far as the border to its neighbors.
// cell: its center and number. lay: how far from its border, and how deep in the shell.
// wild: how unlike each other the pieces are.
export function shell(n, seed, { across = 48, rings = 5, thick = 0.07, wild = 0.7 } = {}) {
  const rng = random(seed),
    centers = Array.from({ length: n }, (_, i) => {
      const y = 1 - (2 * i + 1) / n,
        a = i * 2.39996 + wild * (rng() - 0.5),
        q = sqrt(1 - y * y);
      return unit([q * cos(a), y + 0.23 * wild * (rng() - 0.5), q * sin(a)]);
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
    // Over the front, down the broken wall and back over the inside.
    const rows = [
      ...Array.from({ length: rings + 1 }, (_, i) => [i / rings, 0]),
      [1, 0.2],
      [1, 0.5],
      [1, 0.8],
      [0.97, 1],
      [0.5, 1],
      [0, 1],
    ];
    const ray = (a) => {
      const d = [0, 1, 2].map((i) => s[i] * cos(a) + t[i] * sin(a));
      let far = 9,
        by = -1;
      centers.forEach((p, o) => {
        const side = dot(d, p),
          to = o !== id && side > 1e-4 ? atan((1 - dot(c, p)) / side) : 9;
        if (to < far) [far, by] = [to, o];
      });
      return { d, far, by };
    };
    // One point goes to every corner, so that all of them are sharp.
    const angles = Array.from({ length: across }, (_, j) => (TAU * j) / across),
      reach = angles.map((a, j) => {
        let from_ = a,
          to = a + TAU / across;
        const { by } = ray(from_);
        if (by === ray(to).by) return ray(a + (0.5 * TAU) / across);
        for (let k = 0; k < 12; k++) {
          const half = (from_ + to) / 2;
          if (ray(half).by === by) from_ = half;
          else to = half;
        }
        return ray(from_);
      });
    rows.forEach(([k, deep], i) => {
      for (let j = 0; j < across; j++) {
        const { d, far } = reach[j],
          // The wall is broken, not cut.
          wall = deep > 0 && deep < 1 ? 0.035 * sin(j * 2.4 + 9 * deep) * sin(j * 1.1 + id) : 0,
          a = far * k - wall * thick * 4,
          p = rough([0, 1, 2].map((q) => c[q] * cos(a) + d[q] * sin(a)));
        position.push(...p.map((x) => x * (1 - thick * deep)));
        cell.push(...c, id);
        lay.push(far * (1 - k), deep);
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
varying vec4 bit;   // to the border, how deep, a number of its own, how far it has come loose
vec3 spun(vec3 p,vec3 axis,float a){return p*cos(a)+cross(axis,p)*sin(a)+axis*dot(axis,p)*(1.-cos(a));}
`;
const seen = 'varying vec3 rest;varying vec4 bit;';
const burning = 'varying vec2 eaten;';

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
      float grown=smoothstep(0.,.3,burst.x*1.4-.5*bit.z),open_=.011*burst.x*(1.+.8*punch.x)*(.12+1.7*sq(noise(rest.xy*6.+rest.z*5.)));
      float w_=fwidth(bit.x)*.8+.002,line=grown*smoothstep(open_+w_,open_-w_*.5,bit.x);
      float cell_=floor(bit.z*997.+.5)*.013;
      vec3 hot=mix(dye[2],vec3(1.,.97,.9),.35)*1.7;
      fire*=1.-.35*grown*(1.-line)*smoothstep(.2,.05,bit.x);
      fire+=dye[2]*grown*exp(-24.*bit.x)*.55*(1.+.6*punch.x);
      fire=mix(fire,hot,line*(1.-smoothstep(.1,.6,bit.w)));
      // Loose, it cools to a dark crust. The fire is still in its veins and in the break.
      vec3 q=rest*3.+cell_*7.;
      float rough=fbm(q.xy*2.7+q.z*2.1),vein=abs(fbm(q.yz*1.6+q.x*1.3+4.)-.5);
      vec3 her=primary()+vec3(0.,.4,.6)-at;
      float hers=sat(dot(real,normalize(her))*.8+.2)*burst.y*(1.+.4*mass.x);
      vec3 glow_=mix(ember[1],ember[0],.45);
      vec3 rock=mix(vec3(.008,.007,.011),vec3(.05,.045,.06)+dye[0]*.03,rough);
      vec3 crust_=rock*(.7+1.6*sat(dot(real,normalize(vec3(-.35,.75,.75)))))+rock*glow_*hers*6.;
      float seep=exp(-20.*bit.x)*(.45+rough)+.8*smoothstep(.02,.0,vein)*smoothstep(.62,.35,rough);
      crust_+=mix(dye[1],dye[2],.6*sat(seep-.4))*seep*seep*1.3*(.8+.5*mass.x);
      crust_+=dye[1]*.18*pow(1.-sat(abs(dot(real,v))),3.);
      float cold=smoothstep(.05,.7,bit.w);
      fire=mix(fire,crust_,cold);
      if(bit.y>.01){
        // The break: white in the middle of it, darker to the skin, and it still flows.
        float grain=fbm(vec2(atan(rest.y,rest.x)*31.+cell_*3.,bit.y*3.+rest.z*23.-.1*clock));
        float mid=smoothstep(.02,.3,bit.y)*smoothstep(1.25,.75,bit.y)*(.62+.6*grain);
        vec3 melt_=mix(mix(dye[0]*.5,dye[1]*1.25,smoothstep(.05,.5,mid)),dye[2]*1.35,smoothstep(.55,1.1,mid));
        fire=mix(mix(dye[1]*1.3,dye[2]*1.4,.1+.7*mid),melt_*(.95+.35*mass.x),cold);
      }
      if(bit.y>.995){
        // The inside is lined with embers.
        float net=smoothstep(.09,.0,vein),low=fbm(q.zx*4.+1.);
        vec3 lining=mix(vec3(.012,.01,.014),dye[0]*.35,low*low)+mix(dye[1],dye[2],.4*net)*net*.9+rock*glow_*hers*5.;
        lining+=dye[1]*exp(-16.*bit.x);
        fire=mix(mix(dye[1]*.7,mix(dye[1],dye[2],.7)*1.1,smoothstep(.3,.75,low)),lining,cold);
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
    // How far the fire that takes it has eaten in from the broken edge, and its first glow.
    eaten=vec2(.85*smoothstep(3.6+1.6*lag,8.8,t),exp(-1.7*t));
    if(shell.z<=0.||t>9.)p=vec3(0.,0.,99.);
    else{
      vec3 c=cell.xyz,axis=normalize(vec3(own-.5,lag-.5,.35));
      vec3 local=spun((position-c*.96)*egg.w,axis,t*(.7+1.9*own));
      float gone=(1.-exp(-1.5*t))*(.75+1.*own)+.12*t;
      p=local+egg.xyz+c*(egg.w*.96+gone)-vec3(0.,.02*t*t,0.);
    }
  `,
    {
      code: star + eggGLSL + pieces + burning,
      fragmentCode: star + eggGLSL + 'uniform vec4 torch;' + seen + burning,
      fragment: /* glsl */ `
      vec3 n=normalize(cross(dFdx(at),dFdy(at))),v=normalize(cameraPosition-at);
      if(dot(n,v)<0.)n=-n;
      float day=sat(dot(n,normalize(primary()-at))*.8+.2),heat=bit.w;
      float grain=fbm(rest.xy*7.+rest.z*5.);
      float left=bit.x+.34*(grain-.5)-eaten.x;
      if(eaten.x>0.&&left<0.)discard;
      vec3 stone=mix(vec3(.04,.035,.06),vec3(.36,.29,.31),grain);
      vec3 q=torch.xyz-at;
      vec3 c=stone*(.1+mix(dye[1],dye[2],.5)*day+ember[1]*sat(dot(n,normalize(q)))*torch.w*2.6/(.5+dot(q,q)));
      c+=mix(ember[1],ember[0],.4)*exp(-26.*bit.x)*(.25+heat)*.8;
      // The inside is stone too, with the last fire in its hollows.
      if(bit.y>.995)c=c*.8+mix(ember[2]*.5,mix(ember[1],ember[0],grain)*1.3,smoothstep(.35,.7,grain))*(.12+.7*heat)*smoothstep(.3,.7,grain+.2*heat);
      else if(bit.y>.01)c=mix(ember[2]*.6,mix(ember[1],ember[0],.7)*1.6,bell(2.4*(bit.y-.5)+.8*(grain-.5)))*(.35+.8*heat);
      // It leaves the egg as gold as the egg was, and in the end burns to nothing.
      c=mix(c,mix(ember[1],ember[0],.3+.6*grain)*(.75+.5*grain),eaten.y*(.08+.8*exp(-11.*bit.x)));
      float rim=eaten.x>0.?exp(-22.*left)*smoothstep(0.,.05,eaten.x):0.;
      c=mix(c,mix(ember[1],ember[0],exp(-70.*left))*2.,rim);
      gl_FragColor=vec4(c,1.);
    `,
    },
  );
}

// Between the plates fly crumbs, and they glow for as long as she is there.
export function crumbs(w, star) {
  return batch(
    w,
    new T.IcosahedronGeometry(1, 0),
    130,
    /* glsl */ `
    float own=hash21(vec2(id,1.)),lag=hash21(vec2(id,2.)),g=smoothstep(0.,1.,burst.y*1.3-.3*lag);
    float a=tau*hash21(vec2(id,3.))+.05*swift*(.5+own),far=mix(3.6,9.,sq(own));
    vec3 axis=normalize(vec3(own-.5,lag-.5,.4));
    float turn_=id+(.3+own)*.5*swift;
    p*=(.03+.09*pow(lag,4.))*vec3(1.,.7,1.3);
    p=p*cos(turn_)+cross(axis,p)*sin(turn_)+axis*dot(axis,p)*(1.-cos(turn_));
    paint=vec3(own,lag,g);
    p=p*g+primary()+vec3(vec2(cos(a)*1.15,sin(a)*.8)*mix(2.4,far,g),mix(0.,-2.6+3.*(lag-.5),g)+1.5*sin(pi*g));
  `,
    {
      code: star + eggGLSL + 'uniform vec4 burst;',
      fragmentCode: star + eggGLSL,
      fragment: /* glsl */ `
      vec3 n=normalize(cross(dFdx(at),dFdy(at))),v=normalize(cameraPosition-at);
      if(dot(n,v)<0.)n=-n;
      float heat=smoothstep(.35,1.,paint.x+.25*sin(clock+9.*paint.y));
      vec3 c=dye[0]*.1+.02+mix(ember[1],ember[0],.4)*.4*sat(dot(n,normalize(primary()-at)));
      c=mix(c,mix(dye[1],dye[2],heat)*1.5,heat);
      gl_FragColor=vec4(c,1.);
    `,
    },
  );
}
