import * as T from 'three';
import { mix, random, smooth, TAU } from '../../random.js';
import { uniform } from '../../world.js';
import { studio, backdrop, scatter } from '../stage.js';
import { horizon as warning } from '../foresight.js';
import { omens } from '../dream.js';
import { portrait, scrawl } from './solstice-tree.js';
import { flights } from './solstice-guests.js';
import { boughs, solsticeLife } from './solstice-life.js';
import { beatRows } from '../fliers-gl.js';
import { hues, yearGLSL } from './solstice-year.js';
import { gradual } from '../../gradual.js';
import { solsticeTitle } from './solstice-words.js';

// One tree, two years. Above the shore of a lake it is winter. The reflection
// has every branch in the same place, half a year away. What falls into the
// water comes out in the other world, and once the whole picture turns over.
const ripples = 10,
  guests = 14,
  // Height of the eye over the water. A point z away lies at -eye / z.
  eye = 0.16;

// Everything far away is a profile along the horizon: mountains, hills, the
// firs on the other shore and the small island the tree stands on.
function horizon(rng, rows) {
  const n = 2048,
    data = new Float32Array(n * 4);
  const wave = (seed) => {
    const a = Array.from({ length: 512 }, random(seed));
    return (x) => {
      const i = Math.floor(x),
        f = x - i,
        u = f * f * (3 - 2 * f);
      return mix(a[i & 511], a[(i + 1) & 511], u);
    };
  };
  const w = Array.from({ length: 6 }, () => wave(Math.floor(rng() * 1e9)));
  const peaks = rows.slice(0, 9).map((v, i) => ({
    x: -3 + (6 * (i + 0.45 * v[0])) / 8,
    h: 0.25 + 0.09 * v[1] + 0.07 * (i % 2),
    w: 0.5 + 0.16 * v[2],
    skew: 0.35 * v[3],
  }));
  const firs = [];
  for (let x = -3.2; x < 3.2; x += 0.008 + 0.012 * rng())
    firs.push([x, 0.022 + 0.05 * rng() * w[4](x * 2.3 + 40) ** 1.5 + 0.014 * w[4](x * 9)]);
  let near = 0;
  for (let i = 0; i < n; i++) {
    const x = (i / n - 0.5) * 6.4;
    let ridge = 0.08;
    for (const p of peaks)
      ridge = Math.max(ridge, p.h * (1 - Math.abs(x - p.x) / (p.w * (1 + p.skew * Math.sign(x - p.x)))));
    let rough = 0;
    for (let k = 0, f = 7, a = 0.05; k < 5; k++, f *= 2.1, a *= 0.5) rough += a * (w[k](x * f + 90) - 0.5);
    const hills = 0.05 + 0.055 * w[5](x * 1.9 + 30) + 0.012 * w[2](x * 11 + 60);
    let wood = 0;
    while (near < firs.length - 1 && firs[near][0] < x - 0.05) near++;
    for (let k = near; k < firs.length && firs[k][0] < x + 0.05; k++) {
      const [at, tall] = firs[k];
      const d = Math.abs(x - at) / tall;
      wood = Math.max(wood, tall * (1 - 3.6 * d) - 0.0035 * ((d * 17) % 1));
    }
    data.set([ridge + rough, hills, Math.max(wood, 0.016 + 0.008 * w[1](x * 40)), 0], 4 * i);
  }
  const map = new T.DataTexture(data, n, 1, T.RGBAFormat, T.FloatType);
  map.wrapS = T.MirroredRepeatWrapping;
  map.minFilter = map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

const world = /* glsl */ `
${yearGLSL}
uniform sampler2D land,treeA,treeB;
uniform vec4 rings[${ripples}];
uniform vec4 frameBox,titleBox;
uniform sampler2D titleA,titleB;
// Which side lies in the water, where its bough leaves the crown, which way.
uniform vec3 titleLow;
vec4 opened(vec4 t){
  t.rgb=2.*sq3(t.rgb/max(t.a,.004));
  return t;
}
vec4 oneTree(vec2 q,int side){
  vec2 p=q-vec2(stage.x,0.),uv=(p-frameBox.xy)/frameBox.zw;
  vec4 t=vec4(0.);
  if(uv.x>=0.&&uv.y>=0.&&uv.x<=1.&&uv.y<=1.)t=opened(side==0?texture(treeA,uv):texture(treeB,uv));
  if(titleBox.z>0.){
    // The writing is more wood of the same tree, in front of it.
    uv=(p-titleBox.xy)/titleBox.zw;
    if(uv.x>=0.&&uv.y>=0.&&uv.x<=1.&&uv.y<=1.){
      vec4 s=opened(side==0?textureLod(titleA,uv,0.):textureLod(titleB,uv,0.));
      if(float(side)==titleLow.x)s.a*=1.-smoothstep(0.,.14,titleLow.z*(p.x-titleLow.y));
      float a=s.a+t.a*(1.-s.a);
      t=vec4((s.rgb*s.a+t.rgb*t.a*(1.-s.a))/max(a,.004),a);
    }
  }
  return t;
}
float mound(float x){
  x-=stage.x;
  float k=max(0.,1.-sq(x/.66));
  return .046*k*(.75+.25*k)-.004+.0035*sin(23.*x)*k;
}
float crags(vec2 p){
  float v=0.,a=.55;
  p+=.5*vec2(noise(p*.9),noise(p*.9+7.));
  for(int i=0;i<4;i++){v+=a*(1.-abs(2.*noise(p)-1.));p=mat2(1.5,1.4,-1.4,1.5)*p+4.;a*=.56;}
  return v;
}
// The world of one side at q. px is the size of a pixel.
vec3 worldAt(vec2 q,int side,float px){
  vec4 t=oneTree(q,side);
  if(t.a>.995)return t.rgb;
  float m=arrived(q,side);
  vec3 high=of(HIGH,side,m),mid=of(MID,side,m),low=of(LOW,side,m),glow=of(DISC,side,m);
  float winter=share(0,side,m),spring=share(1,side,m),summer=share(2,side,m),autumn=share(3,side,m);
  float night=winter*.75+autumn+spring*.7;
  high=mix(high,dye[side]*dot(high,vec3(.5)),.2);
  float h=q.y;
  vec3 c=mix(low,mid,smoothstep(-.02,.42,h));
  c=mix(c,high,smoothstep(.2,1.15,h));
  vec2 toDisc=q-disc;
  float d=length(toDisc);
  // Long soft banks of cloud, lit from the side of the sun or the moon.
  vec4 weather=fieldAt(neuralB,field3,8,q*vec2(1.6,3.)+vec2(.03*clock,salt));
  vec2 p=vec2(q.x*1.25+.021*clock+salt,q.y*4.3)+.32*weather.xy;
  float bank=fbm(p+.4*noise(p*1.7));
  float cover=smoothstep(.4,.74,bank+.03*summer+.05*spring-.1*smoothstep(.6,1.2,h));
  vec3 lit=mix(mid,low,.55)*1.05+glow*(.42*exp(-2.6*d)+.05);
  c=mix(c,mix(mid*.72,lit,smoothstep(.42,.86,bank)),cover*(.72-.24*night));
  c+=glow*(mix(.42,.24,night)*exp(-5.5*d)+.13*exp(-1.6*d))*(.7+.4*summer+.35*lightLevel.x);
  if(night>.01){
    // Stars that listen: each belongs to one band of the music.
    vec2 g=q*39.,cell=floor(g);
    float r=hash21(cell+7.);
    vec2 at=g-cell-.2-.6*vec2(hash21(cell+3.),hash21(cell+11.));
    float star=smoothstep(.78,1.,r)*exp(-dot(at,at)*mix(120.,420.,fract(r*91.)));
    float gate=smoothstep(.16,.5,h)*(1.-.85*cover)*smoothstep(.12,.3,d);
    c+=star*gate*night*vec3(.8,.9,1.2)*(.6+2.2*lightBand(int(r*977.)));
  }
  if(summer+spring>.01){
    // Shafts of light turn about the sun.
    float a=atan(toDisc.y,toDisc.x);
    float shaft=noise(vec2(a*7.+.06*clock,1.7*clock*.1))*noise(vec2(a*17.-.05*clock,3.));
    c+=glow*shaft*exp(-1.9*d)*(.3*summer+.1*spring)*(.8+.5*punch.x);
  }
  float face=1.-smoothstep(.132-px,.132+px,d);
  if(face>0.){
    vec2 s=toDisc/.132;
    float seas=fbm(s*1.7+4.)*.7+.3*fbm(s*5.+9.);
    float ball=sqrt(max(0.,1.-dot(s,s)));
    vec3 moon=glow*(.75+.75*smoothstep(.62,.36,seas))*(.75+.35*ball);
    vec3 sun=glow*(1.1+.7*ball);
    c=mix(c,mix(sun,moon,night),face*(1.-.4*cover*(1.-night)));
  }
  vec4 far=texture(land,vec2(q.x/6.4+.5,.5));
  if(h<far.x+px){
    float deep=far.x-h;
    // Two looks at the same crags, one a step toward the light, give relief.
    vec2 g=vec2(q.x*8.5+3.,deep*7.);
    float rock=crags(g),relief=rock-crags(g+vec2(.16*sign(disc.x-q.x),-.13));
    float facing=smoothstep(-.17,.2,relief);
    float cap=smoothstep(.05,-.05,deep-.1-.2*winter+.05*summer+.34*(rock-.5));
    vec3 stone=mix(mid*.75,of(HILL,side,m),.6)*(.35+.95*facing);
    vec3 snow=mix(mid*.9,low*.8+glow*.3,facing);
    vec3 r=mix(stone,snow,cap*.92);
    r=mix(r,mix(mid,low,.62),.2+.55*smoothstep(.24,.0,h));
    c=mix(c,r,smoothstep(-px,px,deep));
  }
  float hill=far.y-h;
  if(hill>-px){
    vec3 r=of(HILL,side,m)*(.75+.6*noise(vec2(q.x*70.,h*160.)))+low*.06;
    r=mix(r,low*.8,.18+.42*smoothstep(.07,.0,h));
    c=mix(c,r,smoothstep(-px,px,hill));
  }
  float fir=far.z-h;
  if(fir>-px){
    vec3 r=of(WOOD,side,m)*(1.+.5*noise(q*vec2(300.,120.)));
    r+=of(EARTH,side,m)*winter*.3*smoothstep(.55,.8,noise(q*vec2(210.,330.)));
    c=mix(c,r+low*.05,smoothstep(-px,px,fir)*.94);
  }
  // Mist lies on the far shore and breathes with the bass.
  float fog=exp(-h*(23.-6.*mass.x))*(.55+.35*noise(vec2(q.x*2.6+.05*clock,h*9.-.03*clock)));
  c=mix(c,low*1.02+glow*.12*exp(-2.*abs(q.x-disc.x)),fog*(.72+.12*night));
  float island=mound(q.x)-h;
  if(island>-px&&abs(q.x-stage.x)<.7){
    vec3 r=of(EARTH,side,m)*(.38+.5*noise(q*vec2(46.,150.))+.25*noise(q*vec2(190.,420.)));
    r*=.45+.55*smoothstep(.035,.0,island)+.2*glow*smoothstep(.5,.0,abs(q.x-disc.x));
    c=mix(c,r,smoothstep(-px,px,island));
  }
  return mix(c,t.rgb,t.a);
}
`;

export const solstice = gradual(function* (models, seed) {
  const w = studio(models, seed, 'solstice', { bloom: 0.15, exposure: 0.95 });
  const u = w.uniforms,
    { rng, design } = w;
  w.palette([0x3a2cff, 0xff4a1e, 0xffb060], [0x6a1cff, 0xff2a4a, 0x9ad0ff], [0x1450ff, 0xff7a1a, 0xe070ff]);
  const hand = design[3] + 0.4 * (rng() - 0.5) > 0 ? 1 : -1;
  const x = hand * (0.2 + 0.09 * design[2]);
  yield;
  const map = horizon(
    rng,
    Array.from({ length: 9 }, () => w.sample(2)),
  );
  // The world does not turn over under a title.
  const unwritten = () => !(w.inscription?.live || w.inscription?.due);
  const omen = omens(w, { rest: 40, first: 20, rise: 1, hold: 11, fall: 1.5, ready: unwritten });
  Object.assign(u, {
    hues: uniform(hues()),
    turning: uniform([new T.Vector4(0, 0, 0, 0), new T.Vector4(0, 2, 0, 0)]),
    stage: uniform(new T.Vector4(x, 1, 0, 1)),
    disc: uniform(new T.Vector2(x - hand * (0.6 + 0.07 * design[5]), 0.52 + 0.05 * design[6])),
    shore: uniform(new T.Vector2(x - hand * 0.45, 0)),
    land: uniform(map),
    globe: uniform(new T.Vector3(0, 3, 0)),
    taut: uniform(new T.Vector3()),
    rings: uniform(Array.from({ length: ripples }, () => new T.Vector4(0, 1, 99, 0))),
    flock: uniform(new T.Vector4(99, 0, 0, 0)),
    roost: uniform(new T.Vector2(0, 1)),
    cross: uniform(Array.from({ length: guests }, () => new T.Vector4(0, 1, -9, 0))),
  });
  const tree = yield* portrait(
    w,
    rng,
    Array.from({ length: 16 }, () => w.sample(0)),
  );
  solsticeTitle(w, x, tree, scrawl(w), models.nets['growth-solstice']);
  const life = solsticeLife(w, tree, models, seed);
  yield;

  backdrop(
    w,
    /* glsl */ `
    vec3 sq3(vec3 v){return v*v;}
    ${world}
    vec3 sky(vec3 ray,vec2 xy){
      vec2 q=xy*turn(stage.z)/stage.y;
      float px=.75*fwidth(xy.y)/stage.y;
      // In the ball the world bulges: more of it the nearer the glass.
      vec2 ball=q-vec2(stage.x,0.);
      float far=0.,pixel=px;
      if(globe.x>0.){
        far=length(ball);
        // Outside the glass the world keeps its own shape, to show dimly.
        if(far<globe.y+pixel){
          float a=globe.x/sq(globe.y),den=max(.25,1.-a*far*far);
          q=ball/den+vec2(stage.x,0.);
          px*=min(5.,(1.+a*far*far)/sq(den));
        }
      }
      int side=q.y>=0.?0:1;
      q.y=abs(q.y);
      float wet=wetness(side);
      vec2 at=q;
      float shine=0.,path=0.;
      if(wet>0.){
        float z=${eye}/(q.y+.012);
        vec2 lake=vec2(q.x*z,z);
        // The lake is never quite still. A bass note makes it heave.
        float near=smoothstep(0.,.5,q.y);
        vec4 swell=fieldAt(neuralA,field2,8,vec2(lake.x*7.,lake.y*17.)+vec2(.21*swift,.53*swift));
        vec4 chop=fieldAt(neuralB,field2,8,vec2(lake.x*23.,lake.y*61.)+vec2(-.3*swift,.9*swift));
        vec2 push=(vec2(.004,.011)*swell.xy+vec2(.003,.0028)*chop.zw)*(.05+near)*(.7+1.1*tone.x);
        for(int i=0;i<${ripples};i++){
          vec4 r=rings[i];
          if(r.z>5.)continue;
          vec2 v=lake-r.xy;
          float d=length(v),front=.33*r.z;
          if(abs(d-front*.8)>.1+.16*r.z)continue;
          float train=bell((d-front*.8)/(.035+.055*r.z));
          float wave=sin(88.*(d-front)/(1.+.35*r.z))*train*r.w*exp(-.75*r.z);
          push+=v/max(d,.001)*vec2(.02,-.04)*wave*(.16+near);
          shine+=1.6*wave;
        }
        // In a silence the lake is glass.
        float hush=1.-min(1.,2.5*max(pause.x,pause.y));
        push*=hush;
        shine*=hush;
        at+=push*wet;
        at.y=max(at.y,.0005);
        shine+=.35*chop.x*near*tone.z;
        // The glitter: flat dashes that open and close with the swell.
        float row=26.*log(q.y+.09);
        float dash=noise(vec2((q.x-disc.x)*19./(.3+q.y)+2.*swell.x+9.*floor(row),1.4*swift+7.*floor(row)))
          *bell((fract(row+.3*swell.y)-.5)*3.6);
        path=smoothstep(.42,.8,dash+.1*tone.z)*exp(-sq((q.x-disc.x)/(.06+.2*q.y)))*smoothstep(0.,.1,q.y)*stage.w*stage.w*stage.w;
      }
      vec3 c=worldAt(at,side,px);
      if(wet>0.){
        // Steeper looks see less sky and more lake.
        c*=mix(vec3(1.),mix(vec3(.93,.95,.98),vec3(.6,.68,.78),smoothstep(.1,1.05,q.y)),wet);
        float m=arrived(at,side);
        c+=wet*of(LOW,side,m)*max(0.,shine)*(.2+.2*glintHit.x);
        c+=wet*path*of(DISC,side,m)*(.3+.4*lightLevel.z)*(1.-.75*oneTree(at,side).a);
      }
      // The shore line itself: a hair of light.
      vec3 rim=.5*(of(LOW,0,arrived(q,0))+of(LOW,1,arrived(q,1)));
      c=mix(c,rim,.5*bell(q.y/(px*1.4+.0012)));
      vec3 scene=c;
      // After the burst the light comes back over half a second, not at once.
      if(taut.z>0.) c*=1.-.82*taut.z*smoothstep(.6,.9,length(ball));
      if(globe.x>0.){
        // All that is left outside the glass is one deep night.
        float seen=smoothstep(0.,.2,globe.x),r=far/globe.y;
        float out_=smoothstep(-pixel,pixel,far-globe.y);
        vec2 g=ball*23.,cell=floor(g),o=g-cell-.2-.6*vec2(hash21(cell+3.),hash21(cell+11.));
        float star=step(.86,hash21(cell+7.))*exp(-dot(o,o)*110.);
        vec3 glow=mix(of(DISC,0,0.),vec3(.7,.85,1.3),.6);
        vec3 night=vec3(.0025,.005,.017)+star*vec3(.45,.55,.85);
        night+=scene*.13+glow*(.11+.1*taut.x)*exp(-(13.-8.*taut.x)*max(0.,far-globe.y));
        // Rings of light draw in on the glass as it strains.
        night+=glow*taut.x*(.3*bell((far-globe.y*(1.9-.75*taut.x))/.014)+.25*bell((far-globe.y*(2.6-1.3*taut.x))/.024));
        // Thick glass: bright at its edge, with one window of light on the shoulder.
        c*=1.-.42*seen*smoothstep(.62,1.,r);
        c+=seen*glow*.22*smoothstep(.82,1.,r);
        float shoulder=smoothstep(.55,.98,dot(ball/max(far,.001),vec2(-.6,.8)));
        c+=seen*shoulder*bell((r-.9)/.028)*.3;
        c=mix(c,night,out_*seen);
        float lip=.4*bell((far-globe.y)/.007);
        // A grand solstice rings the ball twice more.
        if(globe.z>0.) lip+=globe.z*(.4*bell((far-globe.y*1.13)/.011)+.25*bell((far-globe.y*1.27)/.02));
        c+=seen*lip*glow*.85*(1.+1.6*taut.x);
      }
      return c;
    }
  `,
  );

  // Snow, petals, fireflies and falling leaves, each in the air of its own side.
  scatter(
    w,
    1100,
    /* glsl */ `
    int side=idx&1;
    float a=fract(id*.61803),b=fract(id*.7548+.1*A.x),k=fract(id*.5698);
    float close=pow(fract(id*.327),7.);
    vec2 q=vec2(4.*(a-.5),b);
    float season=turning[side].x;
    float m=arrived(vec2(q.x,.5),side);
    if(m>.5)season=turning[side].y;
    float hide=1.-.96*bell((m-.5)*3.);
    float wind=.05*sin(.4*swift+9.*b)+.03*strain().y;
    if(season<.5){
      float fall=(.045+.05*k+.1*close)*(swift+.9*travel);
      q.y=1.25-1.33*fract(b+fall);
      q.x+=.05*sin(3.*fall+id)+wind+.12*D.x;
      size=.0026+.0026*k+.012*close;
      paint=vec3(.86,.94,1.15)*(1.+1.6*lightBand(idx)*step(.7,k));
      alpha=.8-.55*smoothstep(.05,.3,close);
      // It comes down to the water and melts there into a ring that widens.
      if(q.y<0.){
        float melt=-q.y/.08;
        q.y=.002+.02*k*k;
        size=min(size,.0048)*(1.6+3.4*melt);
        shape=vec2(1.,.34);
        alpha=2.+(.9-.5*smoothstep(.05,.3,close))*(1.-melt*melt);
      }
    }else if(season>1.5&&season<2.5){
      // Fireflies keep to the grass and the lower branches.
      q=vec2(stage.x+1.35*(a-.5)*(1.+.4*A.y),.03+.42*b*b);
      q+=.06*vec2(sin(.31*swift+id*2.4)+.6*sin(.83*swift+id),.7*sin(.47*swift+id*1.7));
      float blink=pow(.5+.5*sin(1.1*swift+id*2.399),5.);
      size=.013*(.7+.6*k);
      paint=vec3(1.5,1.15,.28)*(1.+1.3*glintHit.x);
      alpha=step(k,.5)*(.1+.9*blink)*smoothstep(0.,.03,q.y);
    }else{
      // Petals and autumn leaves let go of the twigs, come down on the water,
      // lie there and are drawn under.
      float fall=(.035+.04*k)*(swift+1.1*travel);
      float drop=fract(b+fall),air=min(1.,drop/.88),lain=max(0.,drop-.88)/.12;
      vec2 tip=bough[(idx/2)%BOUGHS]+vec2(stage.x,0.)+.03*vec2(A.x,A.y);
      q=vec2(tip.x+.55*(a-.5)*air+.07*sin(17.*air+id)*air+wind*air+.04*lain,
        mix(tip.y,.004+.03*k*k,pow(air,1.3)));
      size=(season<2.?.0072:.0092)*(.7+.6*k)+.01*close*air;
      shape=vec2(1.,.2+.8*abs(sin(5.*swift*(.4+k)+id)));
      angle=2.*sin(9.*air+id);
      paint=season<2.?mix(vec3(.75,.06,.6),vec3(.5,.2,1.),k):mix(vec3(1.2,.42,.05),vec3(.8,.09,.02),k);
      alpha=step(k,.8);
      if(lain>0.){
        float under=smoothstep(.45,1.,lain);
        shape=vec2(1.25,.3*(1.-under));
        angle=0.;
        size*=1.-.3*under;
      }
    }
    // The snow in the straining glass whirls wider and faster.
    q+=.085*taut.x*vec2(cos(taut.y+id*2.4),sin(taut.y+id*2.4));
    alpha*=hide*glass(q);
    p=onScreen(q,side);
    p.z+=.001;
    angle+=stage.z;
    paint*=mix(1.,.8,wetness(side));
    // A negative alpha marks a light.
    if(season>1.5&&season<2.5)alpha=-alpha;
  `,
    {
      glow: false,
      code: yearGLSL + `uniform vec2 bough[${boughs}];\n#define BOUGHS ${boughs}\n`,
      fragment: /* glsl */ `
      float r=dot(st,st);
      float body=1.-smoothstep(.25,1.,r);
      // Above two: the ring a flake leaves as it melts.
      float ringed=step(1.5,alpha);
      if(ringed>0.){float e=(sqrt(r)-.74)*6.;body=exp(-e*e);}
      if(alpha<0.)body=exp(-r*26.)+.2*exp(-r*5.)*(1.-r);
      gl_FragColor=vec4(paint,min(1.,body*abs(alpha-2.*ringed)));
    `,
    },
  );
  // here, after the tree has set w.dispose, so that the table is freed too
  beatRows(w, ['butterfly', 'songbird', 'dove'], seed);
  flights(w, guests);
  timeline(w, { rng, hand, x, omen, life });
  // The sun or moon that stands in the sky now, never the one in the water.
  w.hero = () => {
    const { y: zoom, z: roll } = u.stage.value,
      { x: a, y: b } = u.disc.value;
    const s = Math.sin(roll),
      c = Math.cos(roll),
      up = c >= 0 ? b : -b;
    // Seen through the ball, it is drawn toward the middle.
    const g = u.globe.value,
      r2 = (a - x) ** 2 + b * b,
      m = 2 / (1 + Math.sqrt(1 + (4 * g.x * r2) / g.y ** 2)),
      sx = x + (a - x) * m;
    return {
      at: [zoom * (c * sx - s * up * m), zoom * (s * sx + c * up * m), 0],
      radius: 0.132 * m * zoom,
      turn: roll,
    };
  };
  const { dispose } = w;
  w.dispose = () => {
    map.dispose();
    dispose?.call(w);
  };
  return w;
});

function timeline(w, { rng, hand, x, omen, life }) {
  const u = w.uniforms;
  const sides = u.turning.value,
    rings = u.rings.value;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let next = 0,
    age = 0,
    calm = 0,
    changed = 99,
    flown = -8.5,
    accents = 0,
    push = 0,
    sway = 0,
    roll = 0,
    from = 0,
    turned = 0;
  const ring = (a, z, force) => rings[next++ % ripples].set(a, z, 0, force);
  // Before a big moment the whole year, both halves of it, is drawn into one
  // glass ball, and the night closes round it. On the hit the ball bursts and a
  // new season runs out from there. The same passage brings the same one.
  const years = new Map(),
    plan = { season: 0, theme: 0, grand: false, times: 0 };
  const home = u.disc.value.clone();
  let sink = 0,
    planned = false,
    burst = false,
    squeeze = 0,
    strain = 0,
    spin = 0,
    dark = 0,
    struck = 0;
  const solstice = (dt) => {
    const f = w.foresight;
    // Before the plan is renewed: the next moment may already be on the list.
    const hit = f.struck !== struck;
    struck = f.struck;
    if (hit && planned && sink > 0.3 * (f.calm ? 0.3 : 1)) {
      // The season already standing would be no change: go one further.
      const season = plan.season === sides[0].y ? (plan.season + 1) % 4 : plan.season;
      years.set(plan.theme, season);
      for (let i = 0; i < 2; i++) sides[i].set(sides[i].y, (season + 2 * i) % 4, 0, 0);
      // Already well under way, so that the hit itself is seen.
      changed = age - 0.4;
      u.shore.value.set(x, 0);
      ring((x * eye) / 0.3, eye / 0.3, 2.2);
      ring((x * eye) / 0.13, eye / 0.13, 1.8);
      lift();
      burst = true;
      planned = false;
    }
    const coming = f.until < warning && flat();
    let want = 0;
    if (coming && !burst) {
      let season = f.times ? years.get(f.theme) : undefined;
      plan.season = season === undefined ? f.pick('solstice', 4) : season;
      plan.theme = f.theme;
      plan.grand = f.grand;
      plan.times = f.times;
      planned = true;
      want = smooth(0, 0.78, 1 - f.until / warning) * Math.min(1, f.force);
      if (f.calm) want *= 0.3;
    } else if (!coming) planned = false;
    // It opens in about two seconds and a half; a promise taken back lets it grow gently.
    if (burst) sink = Math.max(0, sink - (0.12 + 0.3 * smooth(0, 0.9, age - flown)) * dt);
    else sink += Math.max(-0.9 * dt, Math.min(0.6 * dt, want - sink));
    if (sink <= 0) burst = false;
    // A last held breath, just before.
    const breath = coming && !f.calm ? smooth(0.9, 0.05, f.until) : 0;
    squeeze += (breath - squeeze) * Math.min(1, dt * 9);
    const still_ = Math.max(f.pause[0], f.pause[1]) * (f.calm ? 0.3 : 1);
    // The last two seconds strain harder and harder, and most on the final frame.
    const near = coming && !burst ? Math.max(0, 1 - f.until / 2) ** 1.6 * Math.min(1, f.force) : 0;
    if (burst) strain = Math.max(0, strain - 0.8 * dt);
    else strain += Math.max(-1.2 * dt, Math.min(3 * dt, near * (f.calm ? 0.3 : 1) - strain));
    spin += dt * (2 + 11 * strain);
    const k = sink * sink * (3 - 2 * sink),
      g = u.globe.value,
      taut = u.taut.value;
    // The dark outside outlasts the glass.
    dark += Math.max(-0.7 * dt, Math.min(3.5 * dt, (burst && age - flown < 0.3 ? 1 : 0) - dark));
    taut.set(strain * k, spin, dark * dark * (3 - 2 * dark));
    const shiver = f.calm ? 0 : 0.011 * strain * strain * Math.sin(3 * spin);
    const final = plan.grand ? 0.6 : 0.7;
    g.x = 0.65 * k * (1 + 0.4 * taut.x);
    g.y = 2.6 * (final / 2.6) ** k * (1 - k * (0.09 * squeeze + 0.06 * still_ + 0.17 * strain + shiver));
    g.z += ((plan.grand && (planned || burst) ? 1 : 0) - g.z) * Math.min(1, dt * 3);
    u.disc.value.y = home.y - 0.09 * f.pause[3] * (f.calm ? 0.3 : 1);
  };
  const flat = () => Math.abs(Math.sin(roll)) < 0.05;
  // The birds in the crown take off, if they have all sat down.
  const lift = () => {
    if (u.flock.value.x < 11.5) return;
    flown = age;
    u.flock.value.set(0, 1 + ((u.flock.value.y + 1) % 97), rng(), 0);
  };
  // The upper of the two worlds as they stand now.
  const dry = () => (Math.cos(roll) > 0 ? 0 : 1);
  let passed = 0;
  const cross = u.cross.value;
  const invite = (i, late) => {
    // Turn by turn around the tree, so that no two meet.
    const slot = (i * 5) % guests;
    const away = 0.2 + (0.95 * (Math.floor(slot / 2) + rng())) / (guests / 2);
    let at = slot % 2 ? -away : away;
    // Nothing opens in front of the child.
    if (Math.abs(at - u.swing.value.x) < 0.15) at += at < u.swing.value.x ? -0.15 : 0.15;
    cross[i].set(x + at, 0.08 + 0.2 * rng(), -1 - late, (i % 3 ? -1 : 1) * (1 + dry()));
  };
  for (let i = 0; i < guests; i++) invite(i, 0.35 * i);
  const change = (step) => {
    for (const v of sides) {
      v.x = v.y;
      v.y = (v.x + step) % 4;
      v.z = 0;
    }
    changed = age;
  };
  w.simulations.push((dt, air) => {
    age += dt;
    calm += dt;
    for (const r of rings) r.z += dt;
    solstice(dt);
    // At first the water is honest. The first thing to fall into it opens the
    // summer there.
    if (age > 2.4 && age - dt <= 2.4) life.let(u.shore.value.x, eye / 1.2, 3.2, dry(), true);
    if (life.rain(dt, ring)) changed = age;
    const since = age - changed;
    if (since >= 0 && since < 12)
      for (const v of sides) {
        if (v.x === v.y) continue;
        v.z = 3.1 * smooth(-0.35, 5.6, since) ** 1.5;
        if (since > 6) v.x = v.y;
      }
    // Things on their way through the surface. They drift near it, wait there
    // and go through on a beat.
    let ready = -1;
    // Before the two years turn over, what is near the water goes through and
    // the rest stays out of the picture until they stand level again.
    const turning = !still && omen.value.y >= 0 && omen.value.y < 10.2;
    for (let i = 0; i < guests; i++) {
      const c = cross[i];
      if (turning && c.z < -1.12) c.z = -3;
      else if (!turning && c.z === -3) invite(i, 0.9 * rng());
      if (c.z < 0 && c.z > -3) c.z = Math.min(0, c.z + dt * (turning ? 1.1 : 0.34));
      else if (c.z > 0) c.z += dt;
      if (c.z > 8.5 && !turning) invite(i, 0.9 * rng());
      if (c.z === 0 && (flat() || turning) && ready < 0) ready = i;
    }
    if (ready >= 0 && (turning ? age - passed > 0.45 : age - passed > 0.7 && (air.justBeat || age - passed > 3))) {
      const c = cross[ready];
      c.z = 1e-4;
      passed = age;
      ring((c.x * eye) / c.y, eye / c.y, 1.1);
      calm = 0;
    }
    // Birds leave the crown on a real accent.
    const heard = w.meter.response.accents;
    const quiet = age - flown;
    if (flat() && ((heard > accents && quiet > 11.5) || (air.justBeat && quiet > 17) || quiet > 21))
      lift();
    accents = heard;
    u.flock.value.x += dt;
    // The child swings higher when the music is loud.
    push += (0.2 + 0.3 * air.level - push) * dt * 0.5;
    sway += dt * 2.5;
    u.swing.value.w = push * Math.sin(sway) * (1 - w.foresight.pause[1]);
    if (flat() && calm > 0.42 && (air.justBeat || calm > 2.4)) {
      const y = 0.1 + 0.55 * rng() ** 1.4;
      life.let(3 * rng() - 1.5, y, 0.45 + 0.5 * w.meter.response.punch[0], dry());
      calm = 0;
    }
    if (omen.value.z > turned) {
      turned = omen.value.z;
      from = roll;
      // Without the turn, the two worlds change places in a ring instead.
      if (still) change(2);
    }
    if (still) roll = 0;
    else if (omen.value.y >= 0) roll = from + Math.PI * smooth(0.2, 10.2, omen.value.y);
    else if (turned) roll = Math.PI * turned;
    life.child(dt, air, age, changed, flat());
    const quietYear = omen.value.x <= 0 && !(w.foresight.until < warning + 4);
    if (age - changed > 26 && flat() && quietYear && (air.justBeat || age - changed > 30)) change(1);
  });
  w.updates.push(() => {
    const v = w.movement.pose,
      swing = Math.sin(roll) ** 2;
    const fit = Math.min(1, w.camera.aspect / 1.35);
    const reach = still ? 0 : 1;
    u.stage.value.set(
      x,
      fit * (0.925 + reach * (0.016 * Math.sin(0.13 * w.time) + 0.012 * v[6] + 0.05 * swing)),
      roll,
      1 - swing,
    );
    // The eye never moves: the picture plane is the plane z = 0.
    w.look([0, 0, 4], [0, 0, 0], (720 / TAU) * Math.atan(1 / 4));
    w.focus = 4;
    w.aperture = 0;
  });
}
