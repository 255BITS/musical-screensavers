import * as T from 'three';
import { uniform } from '../world.js';
import { mix, smooth } from '../random.js';
import { additive, batch, sheet } from './stage.js';

// What the road leads through. A drive is a round of five stretches in an order
// of its own: palms, gates of light, a tunnel, a bridge over the sea, a city.
const long = { palms: 125, gates: 115, tunnel: 105, sea: 185, city: 150 };
const kinds = Object.keys(long);
const rounds = [
  ['palms', 'tunnel', 'sea', 'city', 'gates'],
  ['gates', 'sea', 'tunnel', 'city', 'palms'],
  ['sea', 'city', 'palms', 'tunnel', 'gates'],
  ['city', 'tunnel', 'sea', 'palms', 'gates'],
];
const sight = 116;

export class Journey {
  constructor(choice, start) {
    this.spans = {};
    let s = start - 45;
    for (const kind of rounds[choice]) {
      this.spans[kind] = [s, s + long[kind]];
      s += long[kind];
    }
    this.lap = s - start + 45;
    this.place = Object.fromEntries(kinds.map((k) => [k, 0]));
    this.ways = kinds.map(() => new T.Vector2());
    this.open = this.last = 0;
    this.cleared = false;
  }
  near(kind, ahead = sight) {
    const [from, to] = this.spans[kind];
    return from < this.at + ahead && to > this.at - 14;
  }
  // at is how far the car has come. wide: somebody lies behind all this and wants
  // to be seen, so the roof of the tunnel slides open and the houses go down.
  step(dt, at, wide) {
    this.at = at;
    for (const kind of kinds) {
      const span = this.spans[kind];
      while (span[1] < at - 16) ((span[0] += this.lap), (span[1] += this.lap));
    }
    this.last = this.open;
    if (wide) this.cleared = true;
    // What has been cleared away comes again a round later.
    else if (this.cleared) {
      for (const kind of ['tunnel', 'city'])
        if (this.near(kind)) this.spans[kind] = this.spans[kind].map((s) => s + this.lap);
      this.cleared = false;
      this.open = this.last = 0;
    }
    if (wide) this.open = Math.min(1, this.open + dt / 2.6);
    for (const kind of kinds) {
      const [from, to] = this.spans[kind];
      const goal = Number(at + 9 > from && at + 9 < to);
      this.place[kind] += (goal - this.place[kind]) * -Math.expm1(-dt * 1.1);
    }
  }
  read(k) {
    kinds.forEach((kind, i) => this.ways[i].fromArray(this.spans[kind]));
    return smooth(0, 1, mix(this.last, this.open, k));
  }
}

export const waysGLSL = /* glsl */ `
uniform vec2 ways[5];   // from, to: ${kinds.join(', ')}
uniform float cleared;
const float BORE=4.4,PIER=46.;
float within(vec2 way,float s,float soft){return smoothstep(way.x-soft,way.x+soft,s)*smoothstep(way.y+soft,way.y-soft,s);}
float palmsAt(float s){return within(ways[0],s,6.);}
float gatesAt(float s){return within(ways[1],s,6.);}
float boredAt(float s){return within(ways[2],s,.4)*(1.-cleared);}
float seaAt(float s){return within(ways[3],s,8.);}
float cityAt(float s){return within(ways[4],s,10.);}
// The tunnel, from one foot (0) over the top to the other (1).
vec2 arch(float u,float r){
  float a=pi*u;
  vec2 q=vec2(-cos(a),sin(a));
  return sign(q)*pow(abs(q),vec2(.78))*vec2(r,r*1.16);
}
`;

export function ways(w, journey, { relief, land }) {
  w.uniforms.ways = uniform(journey.ways);
  w.uniforms.cleared = uniform(0);
  const show = (kind, ...meshes) =>
    w.updates.push(() => meshes.forEach((m) => (m.visible = journey.near(kind))));
  show('tunnel', bore(w, relief), portal(w, relief));
  show('sea', ...bridge(w, relief, land));
  show('city', town(w, land));
}

// The tunnel is the spectrum bent round the road: bass at the foot of both walls,
// treble in the roof, and every ring one moment that has gone by.
function bore(w, relief) {
  return sheet(
    w,
    1,
    72,
    260,
    /* glsl */ `
    float a=max(ways[2].x,road.x-9.),b=min(ways[2].y,road.x+FAR);
    float s=mix(a,b,st.y*st.y),d=s-road.x;
    // The two halves of the roof slide down into the ground.
    float a1=st.x<.5?st.x*(1.-cleared):1.-(1.-st.x)*(1.-cleared);
    vec2 q=arch(a1,BORE);
    p=vec3(roadX(d)+q.x,roadY(d)-.06+q.y,8.-d);
    if(b<=a||cleared>.995)p=vec3(0.,-99.,0.);
    where=vec3(a1,s,d);
  `,
    {
      code: relief + 'varying vec3 where;',
      fragmentCode: relief + 'varying vec3 where;',
      fragment: /* glsl */ `
    float u=where.x,s=where.y,d=max(where.z,0.);
    float up=1.-abs(2.*u-1.);
    float band=up*12.,row=s/2.4;
    float n=floor(band),ring=floor(row);
    vec2 g=vec2(fract(band),fract(row));
    vec2 f=vec2(fwidth(band),fwidth(row))+1e-4;
    float energy;
    movingHistory(n,clamp((ring*2.4-road.x)-3.,0.,FAR)*1.12,energy);
    vec2 e=min(g,1.-g);
    float tile=smoothstep(.07-f.x,.07+f.x,e.x)*smoothstep(.1-f.y,.1+f.y,e.y);
    tile=mix(tile,.68,smoothstep(.35,1.,max(f.x,f.y)));
    float on=smoothstep(.22,.75,energy*(1.05+.25*up));
    vec3 hue=ramp(.08+.9*up,.4);
    vec3 c=vec3(.004,.003,.011)+dye[1]*.02;
    c+=tile*hue*(.022+1.25*on*on);
    c+=hue*.05*on;
    // Ribs of steel, and one line of light along each shoulder.
    float rib=smoothstep(.06,.02,abs(fract(s/14.4)-.5)-.0);
    c=mix(c,vec3(.01,.009,.02)+dye[0]*.13*energy,rib);
    float lamp=bell((abs(up-.46))*(70./(1.+6.*f.x)));
    c+=mix(dye[0],vec3(1.),.45)*lamp*(.55+.5*punch.x);
    // Daylight at the far mouth runs along the walls.
    c+=haze()*.5*exp(-.22*max(0.,ways[2].y-s))+haze()*.25*exp(-.3*max(0.,s-ways[2].x));
    c+=mix(dye[0],vec3(1.),.3)*1.6*(bell((s-ways[2].x-.4)*3.)+bell((s-ways[2].y+.4)*3.));
    gl_FragColor=vec4(misty(c,max(0.,d-26.)),1.);
  `,
    },
  );
}

// The rock above the mouth of the tunnel.
function portal(w, relief) {
  return sheet(
    w,
    1,
    60,
    14,
    /* glsl */ `
    float s=ways[2].x-.3,d=s-road.x;
    vec2 foot=arch(st.x,BORE);
    float top=max(6.2,(11.5+1.6*noise(vec2(foot.x*.5,s))+.9*noise(vec2(foot.x*1.7,s+4.)))*smoothstep(112.,74.,d));
    vec2 q=vec2(foot.x*(1.+.5*st.y),mix(foot.y,top,st.y));
    p=vec3(roadX(d)+q.x,roadY(d)-.06+mix(-3.,q.y,1.-cleared),8.-d-1.2*st.y*st.y);
    if(d>FAR||d<-6.||cleared>.995)p=vec3(0.,-99.,0.);
    where=vec3(q,st.y);alpha=d;
  `,
    {
      code: relief + 'varying vec3 where;',
      fragmentCode: relief + 'varying vec3 where;',
      fragment: /* glsl */ `
    vec2 q=where.xy/1.45,f=fwidth(q);
    vec2 e=abs(fract(q+.5)-.5);
    float line=max(sat((.022-e.x)/max(f.x,1e-4)+.5),sat((.022-e.y)/max(f.y,1e-4)+.5));
    line=mix(line,.07,smoothstep(.2,.7,max(f.x,f.y)));
    vec3 c=vec3(.006,.004,.02)+dye[1]*.05+mix(dye[0],dye[2],.3)*line*(.3+.3*punch.y);
    float lip=where.z*7.;
    c+=mix(dye[0],vec3(1.),.4)*(1.7*bell(lip*3.2-.4)+.35*exp(-1.5*lip))*(.7+.6*punch.x);
    gl_FragColor=vec4(misty(c,max(0.,alpha-6.)),1.);
  `,
    },
  );
}

// A suspension bridge is a harp. Each hanger is a string of the note that is due
// at its place, and it trembles as long as the note sounds.
function bridge(w, relief, land) {
  const cable = /* glsl */ `
    float sag(float s){float u=fract((s-ways[3].x)/PIER)*2.-1.;return (1.3+13.2*u*u*(.72+.28*u*u))*(1.-.76*sleeper);}
    float hung(float s){return smoothstep(ways[3].x-.1,ways[3].x,s)*smoothstep(ways[3].y+.1,ways[3].y,s);}
  `;
  const strings = sheet(
    w,
    96,
    1,
    16,
    /* glsl */ `
    float every=PIER/18.,n=floor((road.x-ways[3].x)/every)+floor(id/2.)-2.;
    float s=ways[3].x+(n+.5)*every,d=s-road.x,hand=mod(id,2.)*2.-1.,energy;
    movingHistory(mod(n*5.+6.,12.),clamp(d-4.,0.,FAR)*1.12,energy);
    float h=sag(s),away=length(vec2(d+1.5,4.));
    float shake=sin(pi*st.y)*(.02+.22*energy*energy)*sin(31.*clock+n)*smoothstep(60.,20.,d);
    float wide=max(.022,.00085*away)*(1.+1.4*energy);
    p=vec3(roadX(d)+hand*(WIDE+.55)+shake+(st.x-.5)*2.*wide,roadY(d)+st.y*h,8.-d);
    if(hung(s)<.5||d>FAR)p=vec3(0.,-99.,0.);
    paint=ramp(fract(n/18.*.93+.04),.3)*(.13+2.1*energy*energy)*min(1.,.05/wide+.35);
    alpha=d;
  `,
    {
      order: 4,
      code: relief + cable,
      fragmentCode: land,
      material: additive,
      fragment: 'gl_FragColor=vec4(paint*exp(-sq(alpha*.0135))*smoothstep(1.,.6,abs(2.*st.x-1.)),1.);',
    },
  );
  const rope = sheet(
    w,
    2,
    260,
    1,
    /* glsl */ `
    float a=max(ways[3].x,road.x-9.),b=min(ways[3].y,road.x+FAR);
    float s=mix(a,b,st.x*st.x),d=s-road.x,hand=id*2.-1.;
    float wide=max(.075,.0012*(d+9.5));
    p=vec3(roadX(d)+hand*(WIDE+.55),roadY(d)+sag(s)+(st.y-.5)*2.*wide,8.-d);
    if(b<=a)p=vec3(0.,-99.,0.);
    alpha=d;
  `,
    {
      code: relief + cable,
      fragmentCode: land,
      fragment: /* glsl */ `
    float y=2.*st.y-1.;
    vec3 c=vec3(.012,.008,.03)+mix(dye[0],vec3(1.),.35)*bell((y-.25)*2.6)*(.5+.5*punch.y);
    gl_FragColor=vec4(misty(c,max(0.,alpha-6.)),1.);`,
    },
  );
  // Two legs and three beams.
  const piers = batch(
    w,
    new T.BoxGeometry(1, 1, 1),
    25,
    /* glsl */ `
    float n=floor((road.x-ways[3].x-9.)/PIER)+floor(id/5.),part=mod(id,5.);
    float s=ways[3].x+n*PIER,d=s-road.x;
    vec3 half_=part<1.5?vec3(.62,24.,1.):part<2.5?vec3(6.6,.8,.7):part<3.5?vec3(6.6,.5,.6):vec3(6.6,1.1,.8);
    vec3 at0=part<1.5?vec3((part*2.-1.)*(WIDE+.95),3.8,0.):vec3(0.,part<2.5?14.9:part<3.5?11.4:-1.3,0.);
    // The legs lean in a little.
    vec3 q=position*half_+at0;
    q.x*=1.-.012*(q.y-4.);
    // The bridge bows too, and takes its beams in, or they would hit the car.
    if(part>1.5&&part<3.5)q*=smoothstep(.5,.1,sleeper);
    q.y*=1.-.76*sleeper*step(0.,q.y);
    p=vec3(roadX(d)+q.x,roadY(d)+q.y,8.-d+q.z);
    if(s<ways[3].x-1.||s>ways[3].y+1.||d>FAR)p=vec3(0.,-99.,0.);
    paint=normal;alpha=d;own=q;
  `,
    {
      code: land + 'varying vec3 own;',
      fragmentCode: land + 'varying vec3 own;',
      fragment: /* glsl */ `
    vec3 n=paint;
    vec3 c=vec3(.007,.005,.022)+dye[1]*(.05+.05*n.y)+dye[2]*.1*sat(-n.z);
    float edge=max(bell((abs(st.x-.5)-.46)*28.),0.);
    c+=mix(dye[0],dye[2],sat(own.y/16.))*edge*(.35+.7*beat(int(mod(own.y*.8+40.,12.))))*step(.5,abs(n.z));
    c+=vec3(1.6,.08,.1)*bell((own.y-15.1)*3.)*smoothstep(3.4,3.6,abs(own.x))*(.4+punch.x)*step(.5,abs(n.z));
    gl_FragColor=vec4(misty(c,max(0.,alpha-6.)),1.);`,
    },
  );
  return [strings, rope, piers];
}

// Every house is a meter: its windows are lit as high as its band is loud.
function town(w, land) {
  return batch(
    w,
    new T.BoxGeometry(1, 1, 1),
    64,
    /* glsl */ `
    float hand=mod(id,2.)*2.-1.,back=mod(floor(id*.5),2.),n=floor(id*.25)+floor(road.x/8.)-1.;
    float r=hash21(vec2(n,hand+7.*back)),r2=hash21(vec2(n+.5,hand+9.*back));
    float s=n*8.+4.*back,d=s-road.x;
    float grown=within(ways[4]+vec2(8.,-8.),s,5.)*(1.-cleared);
    vec3 half_=vec3(2.3+1.1*r,(5.+15.*r2*r2+7.*back)*.5,2.6+.9*r2);
    // Set back in steps toward the top.
    vec3 q=position;
    q.x*=1.-.24*step(.5,r)*step(0.,q.y);
    q=(q*2.*half_+vec3(0.,half_.y,0.));
    q.y*=grown*(1.+.05*punch.x*r);
    p=vec3(roadX(d)+hand*(WIDE+6.2+r+back*(8.5+3.*r))+q.x,roadY(d)-.2+q.y,8.-d+q.z);
    if(grown<=0.||d>FAR+6.)p=vec3(0.,-99.,0.);
    paint=normal;alpha=d;own=vec4(q,n+3.*back+5.*step(0.,hand));size=vec4(half_,r);
  `,
    {
      code: land + 'varying vec4 own;varying vec4 size;',
      fragmentCode: land + 'varying vec4 own;varying vec4 size;',
      fragment: /* glsl */ `
    vec3 n=paint;
    float tall=2.*size.y,house=floor(own.w+.5);
    vec3 hue=mix(ramp(fract(house*.37),.2),vec3(1.,.86,.62),.3);
    vec3 c=vec3(.006,.004,.018)+dye[1]*.045+haze()*.07*sat(n.y)+dye[2]*.05*sat(-n.z);
    if(n.y<.5){
      float x=abs(n.x)>.5?own.z:own.x;
      // Two kinds of front: single panes, or long bands of glass.
      float bands=step(.62,size.w);
      vec2 g=vec2(x/mix(.4,1.5,bands),own.y/.52),f=fwidth(g)+1e-4;
      vec2 k=floor(g),e=abs(fract(g)-.5);
      float pane=smoothstep(mix(.3,.45,bands)+f.x,mix(.3,.45,bands)-f.x,e.x)*smoothstep(.27+f.y,.27-f.y,e.y);
      pane=mix(pane,.34,smoothstep(.45,1.3,max(f.x,f.y)));
      float level=beat(int(mod(house+24.,12.))),high=own.y/tall;
      float dice=hash21(k+house*3.1);
      float on=step(.9,dice)*.7+step(.3,dice)*smoothstep(high-.03,high+.03,1.12*level);
      // Behind some of the panes there is a lamp, the others only mirror the sky.
      c+=hue*pane*on*(.18+.95*dice*dice);
      c+=haze()*pane*(1.-on)*.09*(.4+high);
      float corner=(abs(n.x)>.5?size.z:size.x)-abs(x);
      c+=mix(dye[2],dye[0],step(.5,fract(house*.71)))*bell(corner*9.)*step(.5,fract(house*.43))*(.2+.7*level);
      // Signs over the street, and a line of light round the roof.
      float sign_=step(own.y,2.75)*step(2.05,own.y);
      float letter=step(.42,hash21(floor(vec2(x*4.2,own.y*7.))+house));
      c=mix(c,ramp(fract(house*.61+.3),.2)*(.25+.9*letter)*(.5+.8*punch.y),sign_*.9);
      c+=mix(dye[0],dye[2],step(.5,size.w))*bell((tall-own.y-.12)*9.)*(.7+.7*level);
      c+=vec3(1.,.8,.55)*.25*exp(-1.6*own.y);
    }
    gl_FragColor=vec4(misty(c,max(0.,alpha-6.)),1.);`,
    },
  );
}
