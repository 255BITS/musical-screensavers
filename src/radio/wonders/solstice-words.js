// The song title grown along the shore, once: right way up in one year and
// upside down in the water, where it is half a year away. Each side grows it of
// what its season has, one sprig at a time: stars of rime in winter, blossom,
// dark leaves with fireflies among them, or fallen leaves. It grows out from
// one end and withdraws again. When the season changes, so does its stuff.
import * as T from 'three';
import { uniform } from '../../world.js';
import { inscribe, wordsGLSL } from '../words.js';

export const solsticeWords =
  wordsGLSL +
  /* glsl */ `
uniform vec4 wordsAt; // left end as it stands on the screen, one em, the baseline, which way is up
// One rime star, blossom or leaf, o from its middle in its own size: inside below 1.
float sprigShape(vec2 o,float kind){
  float r=length(o);
  if(kind<.5){float a=atan(o.y,o.x);return r*(1.+.75*pow(abs(sin(3.*a)),.6));} // rime
  if(kind<1.5){float a=atan(o.y,o.x);return r*(1.+.42*pow(abs(sin(2.5*a)),.8));} // five petals
  // A leaf, pointed at both ends.
  return max(abs(o.x)*.82,abs(o.y)*1.75+.62*o.x*o.x);
}
vec3 wordsOn(vec3 c,vec2 at,int side,float m,float px){
  if(wordsTake.z<=0.)return c;
  vec2 p=vec2(wordsAt.w*at.x-wordsAt.x,at.y-wordsAt.z)/wordsAt.y;
  if(p.x<-.4||p.x>wordsBox.x+.4||p.y<.3-.5*wordsBox.y-.3||p.y>.3+.5*wordsBox.y+.3)return c;
  float aa=px/wordsAt.y;
  float winter=share(0,side,m),summer=share(2,side,m),autumn=share(3,side,m);
  // While the world tips over it draws back, and returns the right way up.
  float level=smoothstep(.55,.97,abs(cos(stage.z)));
  const float many=11.;
  vec2 g=p*many,first=floor(g-.5);
  float top=-1.,cover=0.,shade=0.,edge=0.,age=0.,pen=0.;
  vec2 spot=vec2(0.);
  float kind=winter>.5?0.:summer>.5?3.:autumn>.5?2.:1.;
  // The light is where the sun or the moon is.
  vec2 sunward=normalize(vec2(wordsAt.w*(disc.x-at.x),disc.y-at.y));
  for(int i=0;i<4;i++){
    vec2 cell=first+vec2(i&1,i>>1);
    float h=hash21(cell+3.),h2=hash21(cell+17.);
    vec2 mid=cell+.5+.42*(vec2(h,h2)-.5);
    Words k=words(mid/many);
    float creep=.12*hash21(cell+5.);
    float grown=smoothstep(0.,.09,wordsTake.x*1.25-k.s-creep)*(1.-smoothstep(0.,.09,wordsTake.y*1.25-k.s-creep))*level;
    if(k.d<-.022||grown<=0.)continue;
    // It stirs on its twig.
    float turn_=6.283*h2+.22*sin(1.6*swift+40.*h)+.5*wordsCrest(mid.x/many,1.);
    float size=(.8+.3*hash21(cell+9.)+.12*smoothstep(0.,.05,k.d))*grown;
    vec2 o=turn(turn_)*(g-mid)/size;
    float f=sprigShape(o,kind),soft=aa*many/size;
    float a=1.-smoothstep(1.-soft,1.+soft,f);
    // Each throws its own small shade behind it.
    vec2 away=turn(turn_)*(g-mid+sunward*.34)/size;
    shade=max(shade,1.-smoothstep(.7,1.55,sprigShape(away,kind)));
    float rank=fract(h*7.3+h2);
    if(a>.01&&rank>top){
      top=rank;edge=f;spot=o;age=rank;pen=k.s;
    }
    cover=max(cover,a);
  }
  vec3 o=c*(1.-.62*shade*(1.-cover));
  if(cover>0.){
    float lum=dot(c,vec3(.3,.55,.15));
    float dusk=smoothstep(.16,.42,lum);
    float lit=.5+.5*dot(normalize(spot+1e-4),sunward)*min(1.,length(spot));
    float spring=share(1,side,m);
    vec3 rime=mix(vec3(.62,.78,1.05),vec3(1.35,1.5,1.7),age*age);
    vec3 blossom=mix(mix(vec3(1.15,.55,.85),vec3(1.4,1.2,1.35),age),vec3(.3,.03,.16)*(.6+age),dusk);
    blossom=mix(blossom,vec3(1.6,1.1,.3),smoothstep(.34,.2,length(spot)));
    vec3 gold=mix(vec3(.95,.3,.02),vec3(1.55,1.05,.2),age);
    vec3 russet=mix(vec3(.04,.006,.002),vec3(.28,.045,.004),age*age);
    vec3 fallen=mix(gold,russet,dusk);
    float fly=pow(.5+.5*sin(1.3*swift+age*40.),6.)*step(.78,age);
    vec3 green=mix(of(WOOD,side,m)*.45,vec3(.012,.05,.02),.5)*(.6+age)+vec3(1.9,1.3,.25)*(fly*1.3+step(.86,age))*smoothstep(.75,.1,length(spot));
    vec3 leafy=winter*rime+spring*blossom+autumn*fallen+summer*green;
    leafy*=.68+.62*lit;
    // A midrib, and a darker rim where one lies on another.
    leafy*=1.-.34*smoothstep(.55,1.,edge);
    if(kind>1.5)leafy*=1.-.3*smoothstep(.13,.03,abs(spot.y))*step(abs(spot.x),.8);
    leafy+=of(DISC,side,m)*.16*wordsCrest(p.x,1.);
    float tip=exp(-sq((wordsTake.x*1.25-pen-.08)*12.))*(1.-step(1.,wordsTake.x));
    leafy+=mix(of(DISC,side,m),vec3(.7,.9,1.2),winter)*tip*.5;
    o=mix(o,leafy,cover);
  }
  return o;
}
`;

// swing: where the child hangs, from the trunk.
export function solsticeTitle(w, x) {
  const u = w.uniforms;
  u.wordsAt = uniform(new T.Vector4(0, 0.1, 0.04, 1));
  const words = inscribe(w, 'solstice', {
    rows: 2,
    // Only while the two worlds stand level and the year is not in its ball.
    seen() {
      const { z: roll } = u.stage.value;
      if (u.globe.value.x > 0.04 || u.taut.value.x > 0.05 || u.taut.value.z > 0.05) return 0;
      // The world may not be about to turn over.
      return Math.abs(Math.sin(roll)) < 0.06 ? 1 : 0;
    },
  });
  // Where along the shore it was put, and how wide its letters are there.
  let centre = 0,
    em = 0.1;
  w.updates.push(() => {
    const { y: zoom, z: roll } = u.stage.value;
    const up = Math.cos(roll) >= 0 ? 1 : -1;
    if (u.wordsTake.value.z <= 0) {
      const trunk = up * x,
        edge = (w.camera.aspect - 0.14) / zoom,
        // The child keeps her side of the tree to herself where there is room.
        gap = 0.13;
      let side = trunk > 0 ? -1 : 1;
      const room = (s) => edge - s * trunk - gap;
      const away = up * u.swing.value.x > 0 ? -1 : 1;
      if (room(away) > Math.min(1.25, room(side))) side = away;
      em = Math.min(0.084 / zoom, room(side) / Math.max(1, words.box.x));
      const wide = em * words.box.x;
      // Past the island, where the far shore is bare.
      const along = gap + Math.max(0, Math.min(0.62 - gap, room(side) - wide));
      centre = up * (trunk + side * (along + wide / 2));
    }
    // The foot of the writing stands on the shore; two rows, one on the other.
    const base = (u.wordsBox.value.z > 1 ? 0.66 : 0.12) * em + 0.004;
    u.wordsAt.value.set(up * centre - (em * words.box.x) / 2, em, base, up);
  });
}
