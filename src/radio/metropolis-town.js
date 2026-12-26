import * as T from 'three';
import { batch, sheet, additive } from './stage.js';
import { clamp, random } from '../random.js';
import { writtenGLSL } from './metropolis-words.js';

// The town. Every tower is a stack of boxes. The front rows stand so that
// their roofs draw a head with two pointed ears, and eleven towers on each
// side are the feathers of its wings.
export const street = 5.2,
  avenue = 236,
  feathers = 11,
  // How long the pointed end of a tail feather is.
  point = 2.9;

const glass = 0,
  ribbon = 1,
  pillar = 2,
  roof = 3;

// part: 0 a house that stays, 1 the head, 2 a feather.
export function layout(w, seed) {
  const rng = random(seed ^ 0x3c17);
  const list = [];
  let serial = 0;
  function box(x, y, z, wide, high, deep, options = {}) {
    const { style = glass, taper = 0, part = 0, side = 0, order = 0 } = options;
    list.push({
      seat: [x, y, z, style],
      bulk: [wide, high, deep, options.id ?? serial],
      role: [part, side, order, taper],
    });
  }
  // The generator of the circuits gives each tower its bulk and its manner.
  function tower(x, z, wide, high, deep, options = {}) {
    const v = w.sample(0, 0.2);
    const id = ++serial;
    const style = options.style ?? (v[0] < -0.35 ? ribbon : v[0] < 0.35 ? glass : pillar);
    const o = { ...options, style, id };
    const steps = options.plain ? 0 : v[1] > 0.25 ? 2 : v[1] > -0.4 ? 1 : 0;
    const from = options.from ?? 0;
    if (!steps) box(x, from, z, wide, high - from, deep, o);
    else {
      const first = steps === 2 ? 0.66 : 0.8 + 0.08 * v[2];
      box(x, from, z, wide, high * first - from, deep, o);
      const mid = steps === 2 ? 0.88 : 1;
      box(x, high * first, z, wide * 0.8, high * (mid - first), deep * 0.8, o);
      if (steps === 2) box(x, high * mid, z, wide * 0.56, high * (1 - mid), deep * 0.56, o);
    }
    const top = steps === 2 ? 0.56 : steps ? 0.8 : 1;
    const trim = { ...o, style: roof };
    box(x, high, z, wide * top * 0.86, 0.5, deep * top * 0.86, trim);
    if (options.plain) return;
    if (v[3] > 0.1) box(x + 0.2 * wide * v[4], high + 0.5, z, 1.5, 1.1, 1.6, trim);
    if (v[5] > 0.2) box(x, high + 0.5, z, 0.32, 5 + 4 * v[6], 0.32, { ...trim, taper: 0.8 });
  }
  const jitter = (s) => s * (rng() - 0.5);

  // The head. A house on arches closes the avenue between the eyes.
  box(0, 12.4, -15, 2 * street + 3, 27, 7, { part: 1, id: ++serial, style: glass });
  box(0, 39.4, -15, 2 * street + 1, 0.6, 5.6, { part: 1, id: serial, style: roof });
  for (const s of [-1, 1]) {
    const head = { part: 1, plain: true };
    tower(s * (street + 3.4), -1.5 + jitter(3), 6.6, 40.4, 7, { ...head, style: glass });
    tower(s * (street + 9.9), -6 + jitter(4), 6.2, 41.6, 7, { ...head, style: glass });
    tower(s * (street + 13.6), -17, 9, 40.5, 8, { ...head, style: ribbon });
    // An ear: a tower with a tall pointed roof.
    const x = s * (street + 15),
      z = -2.5 + jitter(3);
    tower(x, z, 9.6, 40.5, 7.2, { ...head, style: glass });
    box(x, 40.9, z, 9.6, 13.2, 7.2, { part: 1, id: serial, style: glass, taper: 1 });
    box(x, 53.4, z, 0.26, 4.6, 0.26, { part: 1, id: serial, style: roof, taper: 0.7 });
    tower(s * (street + 21.4), -8 + jitter(3), 5.4, 30.5, 6.6, head);
  }
  // What the bird leaves behind when it takes off.
  for (const s of [-1, 1])
    for (let i = 0; i < 3; i++)
      tower(s * (street + 5 + 7.5 * i), -28 - 3 * i, 6.6, 17 + 11 * rng(), 7, { plain: true });
  // The wings, folded: an ordinary row of houses on the quay.
  for (const s of [-1, 1])
    for (let i = 0; i < feathers; i++) {
      const u = i / (feathers - 1);
      const v = w.sample(1, 0.2);
      const high = 27 - 9 * u + 4.5 * v[0] + (i % 2 ? 3 : 0);
      const o = { part: 2, side: s, order: u, id: ++serial, style: i % 3 === 1 ? ribbon : glass };
      const x = s * (29.4 + 4.95 * i),
        z = 2.4 - 1.5 * (i % 2);
      box(x, 0, z, 4.5, high, 4.6, o);
      box(x, high, z, 4.5, 2.6 + v[1], 4.6, { ...o, taper: 0.62 });
    }
  // The town behind.
  const rows = [
    [-13, 7.4, 13, 9, 29],
    [-30, 9, 17, 13, 30],
    [-52, 11, 23, 16, 34],
    [-84, 14, 31, 21, 36],
  ];
  for (const [z, pace, low, extra, from] of rows)
    for (const s of [-1, 1])
      for (let x = from; x < 100 - 0.35 * z; x += pace * (0.9 + 0.35 * rng())) {
        const v = w.sample(0, 0.2);
        tower(s * x, z + jitter(8), pace * (0.72 + 0.12 * v[2]), low + extra * clamp(0.5 + 0.6 * v[7]), 8);
      }
  // Both sides of the avenue.
  for (const s of [-1, 1])
    for (let z = -13; z > 6 - avenue;) {
      const deep = 6.2 + 4.2 * rng();
      const v = w.sample(2, 0.2);
      const back = z < -24 && rng() < 0.3 ? 0.9 : 0;
      tower(
        s * (street + 4 + back),
        z - deep / 2,
        8,
        z > -24 ? 26 + 4 * v[0] : 27 + 13 * v[0] + 6 * rng(),
        deep - 0.25,
        {
          plain: rng() < 0.5,
        },
      );
      z -= deep;
    }
  // Tail feathers, folded up behind the house on arches, each with a tip of its own below.
  for (let i = -4; i <= 4; i++) {
    const o = { part: 1, side: i / 4, order: 1, id: ++serial, style: ribbon },
      high = 22 - Math.abs(i),
      z = -20.5 - 0.5 * Math.abs(i);
    box(2.5 * i, 14, z, 2.4, point, 1.6, o);
    box(2.5 * i, 14 + point, z, 2.4, high - point, 1.6, o);
  }
  // The districts beyond, which only show from above the roofs.
  for (const [z, pace, low, extra] of [
    [-112, 13, 17, 17],
    [-140, 14, 16, 24],
    [-172, 16, 18, 26],
    [-206, 18, 18, 34],
    [-246, 17, 24, 38],
    [-262, 23, 34, 44],
  ])
    for (const s of [-1, 1])
      for (let x = z < -240 ? 4 : 23; x < 170; x += pace * (0.85 + 0.5 * rng()))
        tower(s * x, z + jitter(10), pace * (0.55 + 0.2 * rng()), low + extra * rng() * rng(), 9 + 3 * rng());
  // Where the avenue ends, far off in the mist: one black tower with a spire.
  {
    const id = ++serial,
      o = { id, style: pillar };
    box(0, 0, -300, 30, 46, 14, o);
    box(0, 46, -300, 20, 22, 12, o);
    box(0, 68, -300, 11, 30, 9, { ...o, taper: 1 });
    for (const s of [-1, 1]) box(12.6 * s, 46, -300, 4.4, 17, 6, { ...o, taper: 1 });
  }
  return list;
}

export const townGLSL = /* glsl */ `
  uniform vec4 flight,owlWing;
  uniform float inTown;
  uniform vec3 aim,night;
  const float street=${street};
  // The blackout before a big moment. x: how far it has closed in, y: how far
  // the returning light has run, z: how strong it is, w: which way it goes out.
  uniform vec4 power;
  uniform vec3 hub; // Where the last light gathers: x, z, and its height
  uniform float echo; // 1: a second ring follows the first
  // 0 where the light gathers, 1 far from it.
  float reach(vec3 q){
    if(power.w>1.5)return sat(q.y/44.);
    return sat(length((q.xz-hub.xy)*vec2(1.,mix(.35,1.,inTown)))/mix(70.,85.,inTown));
  }
  // x: 1 in the dark, y: the crest of the returning light.
  vec2 current(vec3 q){
    if(power.x<=0.&&power.y<0.)return vec2(0.);
    float r=reach(q)*80.;
    float off=power.x>0.?smoothstep(0.,4.,r-(84.-90.*power.x)):0.;
    if(power.y<0.)return vec2(off,0.);
    float lit_=smoothstep(-14.-11.*inTown,1.+34.*inTown,power.y-r)*smoothstep(0.,10.+34.*inTown,power.y);
    float crest=bell((r-power.y+3.)/5.)+.75*echo*bell((r-power.y+30.)/5.);
    // It runs away from us down the avenue. Beside the car it would only be a flash.
    float ahead=smoothstep(30.,95.,distance(q,cameraPosition));
    return vec2(off*(1.-lit_),crest*smoothstep(0.,16.,power.y)*power.z*(1.-.75*inTown)*ahead);
  }
  // How much of the town's glow is gone.
  float gloom(){return sat(power.x)*(power.y<0.?1.:sat(1.-power.y/90.));}
  vec3 haze(float y){return mix(dye[1],dye[2],.24)*mix(.13,.075,sat(y*.022))*(1.-.78*gloom())+night;}
  // How far a mist of town light has swallowed something.
  float veil(vec3 p){
    float d=distance(p,cameraPosition);
    float far=mix(1.-exp(-max(0.,d-104.)*.0088),1.-exp(-max(0.,d-14.)*.0105),inTown);
    return sat(far)*(1.-.45*smoothstep(8.,60.,p.y));
  }
  // An open feather is a blade: narrow at the root, broad, then drawn to a point.
  // How wide it is at a part k of its box; the upper box is the one with a taper.
  float blade(float k,float taper){
    return mix(1.-taper*k,taper>.1?1.34*(1.-k)*(1.+.55*k)+.03:mix(.5,1.34,k),flight.x);
  }
  // The tail's feathers hang down: how wide one is at a height y of the folded town.
  float quillEnd(float y,float side){
    float k=(y-14.)/(22.-4.*abs(side)),tip=(y-14.)/${point.toFixed(1)};
    return mix(1.,min(1.2+1.1*k,.06+1.3*tip),flight.x);
  }
  float drawn(float taper){return taper>.1?1.+1.9*flight.x:1.;}
  // The bird. Feathers are towers that lean outwards from an arm.
  float hover(){return flight.y+1.5*flight.x*owlWing.w;}
  vec3 perched(vec3 p,vec4 seat,vec4 role){
    if(role.x<.5||flight.x<=0.)return p;
    if(role.x<1.5){
      p.y+=hover();
      if(role.z>.5){
        // The tail slides down out of the body and spreads.
        float out_=smoothstep(.1,.85,flight.x),down=sat((36.-p.y+hover())/22.);
        p.y-=out_*(20.5-5.*role.y*role.y-1.2*owlWing.z);
        p.x+=out_*down*(role.y*5.+.75*(p.x-seat.x));
        p.z+=out_*.3*role.y*role.y;
        p.z+=out_*11.;
      }
      return p;
    }
    float u=role.z,side=role.y;
    float open=smoothstep(.36*u,.62+.38*u,flight.x);
    // the stroke runs out along the wing, each part a little later
    float beat_=(u<.5?mix(owlWing.x,owlWing.y,2.*u):mix(owlWing.y,owlWing.z,2.*u-1.))*flight.x;
    float arm=.5+.42*beat_;
    vec2 root=vec2(21.+26.*u*cos(arm),17.+hover()+25.*u*sin(arm)-5.*u*u);
    float lean=mix(-.06,1.52,pow(u,.85))-.4*owlWing.z*flight.x*(.35+.65*u)+.12;
    vec2 q=vec2((p.x-seat.x)*side,p.y);
    q.y*=1.+open*(.16+.16*sin(pi*u));
    float a=lean*open;
    vec2 v=vec2(q.x*cos(a)+q.y*sin(a),q.y*cos(a)-q.x*sin(a));
    vec2 foot=mix(vec2(seat.x*side,0.),root,open)+vec2(0.,5.*sin(pi*open));
    p.x=side*(foot.x+v.x);
    p.y=foot.y+v.y;
    p.z+=open*(1.+4.*u*u-2.*beat_*u);
    return p;
  }
`;

const facade = /* glsl */ `
  uniform sampler2D faces;
  varying vec3 rest,facing;
  flat varying vec4 lot,bulkOf,roleOf;
  float person(vec2 h){return hash21(h+salt);}
  // The belly of the house on arches: girders, pipes, soot and two rows of lamps.
  vec3 soffit(vec3 q){
    vec2 g=vec2(q.x/2.1+.5,(q.z+15.)/1.75),wide_=fwidth(g)+.02;
    vec2 from=abs(fract(g)-.5);
    vec2 girder=smoothstep(.36-wide_,.36+wide_,from)*(1.-smoothstep(.3,.9,wide_));
    float iron=max(girder.x,girder.y),soot=fbm(q.xz*vec2(.7,.9)+salt),grain=noise(q.xz*9.);
    vec3 c=vec3(.012,.011,.015)*(.45+1.1*soot)*(.8+.4*grain);
    // Deep between the girders it is black; their lower flanges catch the street.
    c=mix(c*.4,vec3(.034,.028,.027)*(.55+.9*soot),iron);
    float soft=fwidth(q.x)+.02;
    float pipe=abs(abs(q.x)-1.05);
    c=mix(c,vec3(.03,.024,.024)*(.4+1.4*bell(pipe*14.)),smoothstep(.17+soft,.17,pipe));
    // Lamps in cages, most of them alive.
    vec2 a=vec2(abs(q.x)-3.15,(fract((q.z+15.)/3.5)-.5)*3.5);
    float alive=step(.2,hash21(vec2(floor((q.z+15.)/3.5)+3.,step(0.,q.x)+salt)));
    float tube=smoothstep(.09+soft,.09,abs(a.x))*smoothstep(.62+soft,.62,abs(a.y));
    vec3 sodium=vec3(1.,.5,.17)*alive*(1.-.85*sat(power.x));
    c+=sodium*(1.5*tube+(.05+.14*iron)*exp(-1.1*dot(a,a)));
    // Red from the lamps that queue below.
    return c+vec3(1.,.06,.03)*.012*(.4+iron)*(1.-.6*sat(power.x));
  }
  void house(out vec3 color){
    vec3 n=abs(facing);
    float id=bulkOf.w,style=lot.w;
    vec3 fog=haze(at.y);
    float mistiness=veil(at);
    vec3 cool=mix(dye[0],vec3(1.),.1);
    vec3 stone=mix(vec3(.011,.013,.026),mix(dye[1],dye[0],hash21(vec2(id,4.)))*.055,.7);
    // Light rises from the streets and falls from the moon.
    vec3 body=stone*(.55+.7*exp(-.05*max(0.,rest.y)))+mix(dye[2],dye[1],.4)*.045*exp(-.16*max(0.,rest.y));
    body*=n.x>.5?.78:1.;
    if(n.y>.5){
      vec3 plane=body*1.5+(facing.y<0.?flight.x*(roleOf.x>1.5?.02:.06)*vec3(1.,.62,.3):cool*.02);
      if(facing.y<0.&&roleOf.x==1.&&lot.y>12.&&lot.y<13.)plane=mix(soffit(rest),plane,flight.x);
      color=mix(plane,fog,mistiness);
      return;
    }
    float wide=n.x>.5?bulkOf.z:bulkOf.x;
    vec3 along=n.x>.5?vec3(0.,0.,1.):vec3(1.,0.,0.);
    float s=dot(rest-lot.xyz,along)+.5*wide;
    float edge=min(s,wide-s);
    if(style>2.5){
      float line=bell((rest.y-lot.y-.8*bulkOf.y)*6.);
      float beacon=step(bulkOf.x,.5)*smoothstep(.93,.97,(rest.y-lot.y)/bulkOf.y);
      vec2 now=current(vec3(lot.x,rest.y,lot.z));
      color=body*1.3+cool*.16*line*step(1.,bulkOf.x)*(1.-.85*now.x)+dye[2]*now.y*line*1.4;
      color+=vec3(1.,.05,.03)*beacon*2.4*smoothstep(.2,.9,sin(1.6*swift+id));
      color=mix(color,fog,mistiness);
      return;
    }
    float columns=max(2.,floor(wide/(style==2.?.58:.68)+.5));
    vec2 pitch=vec2(wide/columns,.84);
    vec2 q=vec2(s,rest.y)/pitch,cell=floor(q),uv=q-cell;
    vec2 blur=max(fwidth(q),vec2(.0001));
    vec4 frame=style==1.?vec4(.03,.97,.2,.74):style==2.?vec4(.2,.8,.06,.9):vec4(.14,.86,.17,.83);
    // How much of a pixel is glass: the exact share, so that a grid finer than
    // the picture settles into its average and does not twinkle when it moves.
    vec2 past_=q+.65*blur,first=q-.65*blur,gap=frame.yw-frame.xz;
    vec2 pane=(floor(past_)*gap+clamp(fract(past_)-frame.xz,vec2(0.),gap)-floor(first)*gap-clamp(fract(first)-frame.xz,vec2(0.),gap))/(1.3*blur);
    float opening=pane.x*pane.y;
    float fine=smoothstep(.22,.75,max(blur.x,blur.y));
    // Concrete between the floors, a pier at each corner, a ledge now and then.
    float relief=1.+.5*bell((uv.y-.04)*14.)*(1.-fine)-.35*bell((uv.y-.94)*14.)*(1.-fine);
    body*=relief*(1.+.5*smoothstep(.34,.2,edge));
    // The people at home.
    vec2 key=cell+vec2(id*17.3,id*5.1);
    float chance=person(key),mood=person(key+37.7);
    // Now and then somebody comes home, and the room lights up slowly.
    float clock_=.045*swift+mood,hour=floor(clock_);
    float evening=person(key+hour*7.1),later=person(key+hour*7.1+7.1);
    int band=int(mod(cell.y+id*3.,12.));
    float busy=.27+.2*lightBand(band)+.2*sin(id*2.4);
    // Some offices light whole floors, and some houses are asleep.
    busy=mix(busy,step(.55,hash21(vec2(cell.y,id))),.55*step(.7,fract(id*.773)));
    float home=mix(smoothstep(1.-busy-.03,1.-busy+.03,evening),smoothstep(1.-busy-.03,1.-busy+.03,later),smoothstep(.93,1.,clock_-hour));
    vec3 lamp=mix(vec3(1.,.66,.32),vec3(.78,.9,1.),step(.72,mood));
    lamp=mix(lamp,mood>.5?dye[0]:dye[2],.42*step(.62,fract(mood*7.3)));
    float level=home*(.22+.75*chance*chance)*(.72+.6*lightBand(band));
    vec3 light=mix(lamp*level,mix(vec3(.95,.72,.45),cool,.35*step(.5,fract(id*.41)))*busy*.33*(.72+.6*lightBand(band)),fine);
    mood=mix(mood,.5,fine);
    // The whole wall is a screen, one window to a dot.
    vec3 mid=rest+along*(cell.x+.5-q.x)*pitch.x;
    mid.y=(cell.y+.5)*pitch.y;
    vec2 seen=aim.xy+(mid.xy-aim.xy)*((aim.z+8.)/(aim.z-mid.z));
    bool wall=n.x>.5&&abs(mid.x)<street+1.2&&mid.z<-12.;
    if(!wall){
      vec2 spot=(seen-stage.xy)/stage.zw;
      bool quill_=roleOf.x>1.5||roleOf.z>.5;
      if(spot.x>0.&&spot.x<1.&&spot.y>0.&&spot.y<1.){
        vec4 pic=textureLod(faces,spot,0.);
        // Each household takes its own time to join in.
        float joined=smoothstep(.8*mood,.8*mood+.2,gaze.w);
        float ring=length(seen-vec2(0.,29.))/62.;
        float hit=dot(chordAt(ring,.13*floor(seen.x*.1)),vec3(.5,.35,.3));
        // A passing wave across the windows keeps the image on the facade.
        float streak=pow(.5+.5*cos(.115*seen.x+.045*seen.y-.41*swift),10.);
        vec3 dot_=pic.rgb*(.74+.4*mood)*(1.+.55*hit+.24*streak*(.4+lightBand(band)));
        float mine=roleOf.x>.5?1.:1.-flight.x;
        light=mix(light*mix(1.,.3,joined),dot_,pic.a*joined*mine);
      }
      if(quill_&&flight.x>0.){
        // Feathers have a pattern of their own once they are open.
        float vane=0.,shaft=s-.5*wide,half_=.5*wide,k=(rest.y-lot.y)/bulkOf.y;
        if(roleOf.x>1.5){
          k/=drawn(roleOf.w);
          half_*=blade(k,roleOf.w);
          if(roleOf.w>.1)shaft-=.3*roleOf.y*k*flight.x*wide;
          shaft*=roleOf.y;
        }else{
          half_*=quillEnd(rest.y,roleOf.y);
          k=(rest.y-14.)/(22.-4.*abs(roleOf.y));
        }
        vane=shaft/max(.05,half_);
        // Broad dark bands that point outwards along the shaft, like barbs.
        float bars=smoothstep(.12,.88,.5+.5*sin(1.02*(rest.y+.9*abs(shaft))-1.5*flight.z-3.*roleOf.z));
        float quill=bell(shaft*2.6);
        vec3 ink=mix(dye[1],dye[0],.45+.35*roleOf.z),horn=mix(dye[2],vec3(1.,.62,.3),.45);
        vec3 plume=ink*(.05+.34*bars);
        // One edge of each blade is keen and catches the light, the other lies in shadow.
        plume*=.5+.75*smoothstep(-.9,.9,vane);
        plume+=mix(dye[0],vec3(1.),.35)*.5*smoothstep(.62,.95,vane)*(.35+.65*bars);
        plume+=horn*.22*quill;
        if(roleOf.x>1.5){
          // Embers run up into the points.
          float point=roleOf.w>.1?smoothstep(.1,.95,k):0.;
          plume=mix(plume,horn*(.2+.7*point),.85*point);
          plume*=mix(.4,1.,smoothstep(2.,11.,rest.y));
        }else{
          plume=mix(plume*(.45+.55*smoothstep(.95,.5,abs(vane))),horn*.5,.7*smoothstep(.045,.01,k-.13*abs(vane)));
          plume*=.8*smoothstep(1.,.35,k);
        }
        light=mix(light,plume*(.85+.2*mood),smoothstep(.55*mood,.55*mood+.35,flight.x));
        // In the air a row of windows is one stroke of a feather, not a grille.
        opening=mix(opening,.78,.62*flight.x);
      }else if(roleOf.x>.5&&flight.x>0.){
        // The breast: rows of small feathers over a round body that turns away at the flanks.
        float round_=sat(abs(mid.x)/mix(13.,27.,smoothstep(2.,30.,mid.y)));
        float low=smoothstep(19.,13.,mid.y+.05*mid.x*mid.x*.3);
        vec2 g=vec2(mid.x/3.4,mid.y/2.7);
        float row=floor(g.y),x_=fract(g.x+.5*mod(row,2.))-.5,t=g.y-row;
        if(t<2.*x_*x_){t+=1.;x_=fract(g.x+.5*mod(row-1.,2.))-.5;}
        t-=2.*x_*x_;
        float lap=exp(-3.2*t),stem=bell(x_*9.)*smoothstep(1.,.2,t);
        vec3 down_=mix(dye[1],dye[0],.35+.3*mood)*(.05+.55*lap)+mix(dye[2],vec3(1.,.6,.3),.4)*(.2*stem*smoothstep(12.,2.,abs(mid.x))+.16*lap*smoothstep(9.,1.,mid.y));
        light=mix(light,down_,low*flight.x);
        light*=mix(1.,.16+.84*sqrt(1.-round_*round_),flight.x);
        body*=mix(1.,.5,flight.x*round_);
        opening=mix(opening,.72,.3*flight.x);
      }
    }
    if(wall&&inTown>0.){
      // In the avenue every house is one bar of a level meter.
      int lane=int(mod(id,12.));
      float high=3.+30.*spectrum[lane]*(.75+.25*sin(id));
      float on=smoothstep(.8,-.8,mid.y-high)*step(2.6,mid.y);
      float k=mid.y/30.;
      vec3 bar=mix(mix(dye[0],dye[2],smoothstep(.1,.62,k)),vec3(1.,.95,.85),.12+.5*smoothstep(.6,1.,k));
      float cap=bell((mid.y-high-1.2)*1.3);
      float ahead=smoothstep(10.,34.,cameraPosition.z-mid.z)*inTown;
      light=mix(light,light*.35+bar*(on*(1.+.9*k)*(.6+.55*mood)+cap*2.2),ahead);
    }
    // Close by there are rooms behind the glass.
    float close=smoothstep(.06,.02,max(blur.x,blur.y));
    if(close>0.){
      vec3 ray=at-cameraPosition;
      vec2 slide=vec2(dot(ray,along),ray.y)/max(.05,abs(dot(ray,facing)));
      vec2 inner=uv+slide*.34/pitch;
      vec2 back=smoothstep(vec2(-.12),vec2(.12),inner)*(1.-smoothstep(vec2(.88),vec2(1.12),inner));
      float wallpaper=.55+.45*back.x*back.y;
      float shade=smoothstep(.5,.52,uv.x+.9*(chance-.5))*.45+.55;
      float blind=mix(1.,.55+.45*step(.35,fract(uv.y*13.)),step(.62,fract(chance*13.7))*step(.45,uv.y));
      float cill=1.-.55*smoothstep(.34,.3,uv.y)*step(.5,fract(chance*5.3+floor(uv.x*4.)*.37));
      float bar=1.-.8*bell((uv.x-.5)*36.)*step(.4,fract(chance*3.1));
      light*=mix(1.,wallpaper*shade*blind*cill*bar*1.15,close);
    }
    // What rushes past the car is dark, and the light is always ahead.
    float past=mix(1.,.12+.88*smoothstep(6.,30.,cameraPosition.z-at.z),inTown);
    // Shops at street level.
    if(rest.y<2.5&&lot.y<1.){
      float bay=floor(s/2.6),k=person(vec2(bay,id*3.7));
      vec2 f=vec2(fract(s/2.6),rest.y/2.5);
      float window_=smoothstep(.05,.08,f.x)*(1.-smoothstep(.92,.95,f.x))*smoothstep(.12,.15,f.y)*(1.-smoothstep(.7,.73,f.y));
      float mullion=1.-.75*bell((fract(f.x*3.)-.5)*22.);
      vec3 hue=k<.3?dye[2]:k<.5?dye[0]:k<.6?dye[1]*1.6:vec3(1.,.7,.4);
      hue=mix(hue,vec3(1.,.82,.6),.35);
      // Shelves full of things, and a lamp above them.
      vec2 item=vec2(f.x*13.,(f.y-.15)*7.);
      float thing=hash21(floor(item)+k*31.);
      float shelf=step(.12,fract(item.y))*step(fract(item.y),.25+.75*thing)*step(.12,fract(item.x));
      float open=step(.25,fract(k*9.7));
      vec3 inside_=hue*(.16+.5*smoothstep(.1,.7,f.y))*mix(1.,.45+.9*thing,shelf*.8);
      light=inside_*window_*mullion*mix(.12,1.,open);
      light+=hue*step(.45,fract(k*5.3))*smoothstep(.79,.82,f.y)*(1.-smoothstep(.93,.96,f.y))*
        (.25+.75*step(.35,hash21(vec2(floor(s*4.),k))));
      light*=.56*(1.-flight.x*step(.5,roleOf.x));
      opening=1.;
    }
    light*=past;
    float dim=0.;
    if(power.x>0.||power.y>=0.){
      // Whole houses go out, one block after another, or floor by floor.
      vec2 now=current(vec3(lot.x+5.*(hash21(vec2(id,2.))-.5),floor(rest.y/3.36)*3.36,lot.z));
      dim=now.x;
      // A few never go out: somebody with a candle, a stairwell.
      float ember=step(.982,chance)*(1.-fine);
      light=mix(light*(1.-(.97-.09*inTown)*dim),vec3(1.,.4,.13)*(.04+.17*mood*mood),ember*dim*(1.-inTown));
      body*=1.-.35*dim;
      // The last house fills with light from the street up.
      if(power.w<1.5&&abs(lot.x-hub.x)<5.6&&abs(lot.z-hub.y)<5.){
        float held=sat(power.x*1.7)*(power.y<0.?1.:sat(1.-power.y/40.));
        float climbed=smoothstep(.5,-.5,rest.y-hub.z);
        vec3 gold=mix(vec3(1.,.16,.03),dye[2],.15)*(.45+.6*mood);
        float brim=bell((rest.y-hub.z)*.55);
        light=mix(light,gold*(1.05*climbed)+vec3(1.,.5,.2)*1.2*brim*climbed,held);
        body*=1.+.8*held*climbed;
      }
      // The new light runs out through the town.
      vec3 fresh_=mix(dye[2],vec3(1.,.3,.08),.6)*(.35+.6*mood);
      light+=fresh_*now.y*.75;
      body+=fresh_*now.y*.035;
    }
    if(rest.y>=2.5)written_(light,opening,rest,lot.xz,along,q,pitch,blur,edge,frame);
    // And for a while everybody is up.
    light*=1.+.3*min(1.,foretold.w);
    // The wet air takes the hard edge off the far windows.
    color=body+light*opening;
    // A thread of neon down some corners.
    color+=mix(cool,dye[2],step(.5,fract(id*.37)))*bell((edge-.05)*24.)*step(.74,fract(id*.61))*.5*(.5+beat(int(id)))*(1.-.8*gaze.w*(1.-inTown))*(1.-.9*dim);
    color=mix(color,fog,mistiness);
  }
`;

export function town(w, pictures, seed) {
  const list = layout(w, seed);
  w.uniforms.faces = { value: pictures.faces };
  const mesh = batch(
    w,
    new T.BoxGeometry(),
    list.length,
    /* glsl */ `
    bool feather=role.x>1.5;
    float k=position.y+.5,long_=feather?drawn(role.w):1.;
    float slim=feather?blade(k,role.w):1.-role.w*k;
    if(role.x==1.&&role.z>.5)slim=quillEnd(seat.y+k*bulk.y,role.y);
    p.x*=slim;p.z*=1.-role.w*k;
    if(feather&&role.w>.1)p.x+=.3*role.y*k*flight.x;
    p=p*bulk.xyz+seat.xyz+vec3(0.,.5*bulk.y,0.);
    p.y+=(long_-1.)*bulk.y*k;
    // In flight the house on arches closes the body between the two legs.
    if(idx==0&&position.y<0.)p.y-=10.6*smoothstep(0.,.8,flight.x);
    // The bird leaves its foundations behind and has a rounded body.
    if(role.x==1.&&seat.y<1.&&position.y<0.)p.y+=flight.x*.046*sq(max(0.,abs(p.x)-5.));
    rest=p;facing=normal;lot=seat;bulkOf=bulk;roleOf=role;
    p=perched(p,seat,role);
  `,
    {
      code: `${townGLSL}
        attribute vec4 seat,bulk,role;
        varying vec3 rest,facing;
        flat varying vec4 lot,bulkOf,roleOf;`,
      fragmentCode: 'uniform vec4 stage,gaze;' + townGLSL + writtenGLSL + facade,
      fragment: 'vec3 color;house(color);gl_FragColor=vec4(color,1.);',
      material: { side: T.FrontSide },
    },
  );
  for (const key of ['seat', 'bulk', 'role'])
    mesh.geometry.setAttribute(
      key,
      new T.InstancedBufferAttribute(new Float32Array(list.flatMap((b) => b[key])), 4),
    );
  return mesh;
}

// Signs that hang over the avenue, in a script nobody can read.
export function signs(w) {
  return batch(
    w,
    new T.BoxGeometry(),
    46,
    /* glsl */ `
    float side=mod(id,2.)*2.-1.;
    float high=3.2+2.8*abs(A.x)+1.4*hash21(vec2(id,salt));
    float z=-18.-4.55*id-1.5*C.x;
    size=vec2(1.35,high);
    p*=vec3(1.35,high,.16);
    p+=vec3(side*(street-.86),4.7+.5*high+2.6*hash21(vec2(id,3.)),z);
    paint=mix(dye[int(mod(id*1.7,3.))],vec3(1.),.08);
    face=normal;serial=id;
  `,
    {
      code: townGLSL + 'varying vec3 face;varying vec2 size;flat varying float serial;',
      fragmentCode: townGLSL + 'varying vec3 face;varying vec2 size;flat varying float serial;',
      fragment: /* glsl */ `
    vec3 c=paint*.05;
    if(abs(face.z)>.5){
      vec2 q=(st-.5)*size,edge=.5*size-abs(q);
      float rim=min(edge.x,edge.y);
      float tube=bell((rim-.1)*26.);
      vec2 g=vec2(q.x/.95+.5,(q.y+.5*size.y-.3)/1.02);
      float row=floor(g.y),rows=floor((size.y-.6)/1.02);
      vec2 cell=vec2(g.x,fract(g.y));
      // Long bars, stems and rings only.
      float mark=0.;
      for(int i=0;i<3;i++){
        float bar=abs(cell.y-.2-.3*float(i))+max(0.,abs(cell.x-.5)-.32);
        float stem=abs(cell.x-.2-.3*float(i))+max(0.,abs(cell.y-.5)-.3);
        vec2 h=vec2(hash21(vec2(serial+7.*row,float(i))),hash21(vec2(float(i)+9.,serial+3.*row)));
        mark=max(mark,smoothstep(.085,.045,bar)*step(.45,h.x));
        mark=max(mark,smoothstep(.085,.045,stem)*step(.68,h.y));
      }
      float ring=abs(length(cell-.5)-.3);
      if(hash21(vec2(row,serial*1.7))>.74)mark=smoothstep(.085,.045,ring);
      mark*=step(0.,row)*step(row,rows-1.)*step(0.,cell.x)*step(cell.x,1.);
      float on=.55+.6*beat(int(serial))+.4*step(.08,hash21(vec2(serial,floor(swift*5.))));
      c+=paint*(.09+tube*.8*on)+mix(paint,vec3(1.),.45)*mark*1.35*on;
    }
    c*=1.-mix(.985,.92,inTown)*max(current(at).x,gloom()*(1.-inTown));
    gl_FragColor=vec4(mix(c,haze(at.y),veil(at)),1.);
  `,
    },
  );
}

// Two lamps on the quay in front of each house, and two on every corner.
export function lamps(w) {
  return sheet(
    w,
    110,
    1,
    1,
    /* glsl */ `
    float side=mod(id,2.)*2.-1.,k=floor(id/2.);
    vec3 at_=k<18.?vec3(side*(street+1.2+5.*k),1.5,5.6):vec3(side*(street-.35),3.5,-8.-6.1*(k-18.));
    float d=distance(at_,cameraPosition);
    vec4 eye=viewMatrix*vec4(at_,1.);
    float r=k<18.?.75:.62;
    eye.xy+=(position.xy*2.)*r*(1.+.004*d);
    p=(inverse(viewMatrix)*eye).xyz;
    paint=mix(vec3(1.,.66,.3),dye[2],.2);
    alpha=(1.-veil(at_))*smoothstep(1.5,6.,d)*(1.-.97*max(current(at_).x,k<18.?0.:gloom()*(1.-inTown)));
  `,
    {
      code: townGLSL,
      material: additive,
      order: 6,
      fragment: `
    float r=2.*length(st-.5);
    gl_FragColor=vec4(paint*(1.5*exp(-r*r*70.)+.25*exp(-r*6.))*smoothstep(1.,.6,r),alpha);`,
    },
  );
}
