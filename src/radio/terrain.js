import * as T from 'three';
import { valley } from './encounters.js';
import { attachHistory, history } from './history.js';
import { uniform } from '../world.js';
import { clamp, mix } from '../random.js';
import { studio, backdrop, scatter, sheet, batch, additive, linePerch } from './stage.js';
import { omens } from './dream.js';
import { onSky } from './subject.js';
import { coupe, palm, kinds } from './coupe.js';
import { Range, before, eye, mouth, neck, spacing, steps } from './giant.js';
import { Journey, ways, waysGLSL } from './terrain-ways.js';

// Night drive into the sun. What the car plays runs ahead of it: every row of
// the land is the spectrum of one moment, thrown down the valley.
const far = 112;

const land = /* glsl */ `
uniform vec4 road;     // distance driven, sideways, heading, jump
uniform vec4 horizon;  // longitude, altitude, radius of the sun, transit
uniform vec4 veiled;   // moon x, moon y, darkness of the eclipse, 0
uniform float sleeper;
const float FAR=${far.toFixed(1)},ME=7.4,WIDE=2.35;
float bendAt(float s){return 9.*sin(.0115*s)+3.6*sin(.027*s+1.3);}
float slopeAt(float s){return .1035*cos(.0115*s)+.0972*cos(.027*s+1.3);}
// The road in the frame of the car: straight ahead of it, then it bends away.
float roadX(float d){return bendAt(road.x+d)-bendAt(road.x)-slopeAt(road.x)*d*exp(-.012*d);}
float roadY(float d){
  float s=road.x+d;
  return .5*(sin(.047*s)-sin(.047*road.x))+.42*sin(.021*s)-.42*sin(.021*road.x)-.012*d;
}
vec3 haze(){return (dye[2]*.62+dye[1]*.2)*(1.-.86*veiled.z);}
vec3 misty(vec3 c,float d){return mix(c,haze(),1.-exp(-sq(d*.0155)));}
${waysGLSL}
`;

const sunCode = /* glsl */ `
// It goes down behind the sleeper.
vec2 sunPlace(){return horizon.xy+vec2(0.,.137-.03*sleeper);}
float solar(){return .142+horizon.z;}
// Cut into twelve slices, one for each band, bass at the bottom. A slice is as
// long as its band is loud. rgb and how much of the sky it covers.
vec4 sunAt(vec2 uv,float pixel){
  vec2 q=(uv-sunPlace())/solar();
  float px=pixel/solar();
  if(abs(q.x)>1.35||abs(q.y)>1.1)return vec4(0.);
  float chord=sqrt(max(0.,1.-q.y*q.y));
  float row=(q.y+1.)*7.4;
  int band=int(clamp(row,0.,11.));
  float level=lightBand(band)*.35+beat(band)*.65;
  float free=1.-smoothstep(-.55,.25,q.y);
  float reach=chord*mix(1.,.55+.6*level,free);
  float side=1.-smoothstep(reach-px,reach+px,abs(q.x));
  float f=abs(fract(row)-.5),gap=.36*(1.-smoothstep(-.1,.45,q.y))*(1.-.52*(q.y+1.));
  float cut=1.-smoothstep(.5-gap-7.4*px,.5-gap+7.4*px,f)*step(.004,gap);
  vec3 c=mix(dye[2]*1.55,vec3(1.75,1.2,.36),smoothstep(-.7,.85,q.y));
  return vec4(c*(.88+.35*level*free),side*cut*step(abs(q.y),1.));
}
vec3 heaven(vec2 uv,float pixel){
  float dark=veiled.z;
  vec2 q=(uv-sunPlace())/solar();
  float d=length(q);
  float h=max(uv.y,0.);
  vec3 c=mix(haze(),dye[1]*.3*(1.-.7*dark),smoothstep(0.,.17,h));
  c=mix(c,vec3(.004,.004,.02)+dye[1]*.05,smoothstep(.1,.5,h));
  c+=dye[2]*(.34*exp(-1.25*max(0.,d-1.))+.05*lightLevel.x)*(1.-.8*dark);
  vec4 sun=sunAt(uv,pixel);
  c=mix(c,sun.rgb,sun.a);
  if(horizon.w!=0.){
    vec2 m=q-veiled.xy;
    float r=length(m),px=pixel/solar();
    float edge=dot(m/max(r,.001),-normalize(veiled.xy+1e-4));
    // Totality: the corona is the spectrum, bass above and below.
    float a=atan(abs(m.x),m.y)/pi*11.;
    int i=int(a);
    float level=mix(beat(i),beat(i+1),smoothstep(0.,1.,fract(a)));
    float ray=.5+.5*noise(vec2(atan(m.y,m.x)*9.,1.));
    float out1=max(0.,r-1.);
    c+=dark*(vec3(1.,.93,.86)*exp(-9.*out1)*1.1+mix(dye[2],vec3(1.),.3)*exp(-out1*mix(6.,1.7,level*ray))*(.25+.8*level*ray));
    vec3 body=vec3(.004,.003,.016)+dye[1]*.02+mix(dye[0],vec3(1.2,.9,.6),.4)*bell((r-.985)*30.)*sat(.25+edge)*.7;
    c=mix(c,body,1.-smoothstep(1.02-px,1.02+px,r));
  }
  return c;
}
`;

export function terrain(models, seed) {
  const w = studio(models, seed, 'terrain', { bloom: 0.16 });
  attachHistory(w);
  w.palette(
    [0xab6bff, 0x2934c3, 0x1fdfd8],
    [0x1fe9ff, 0x4d24b9, 0xff2d77],
    [0x589df8, 0x6714a3, 0xfc4293],
    [0x2effd5, 0x1455da, 0xff7349],
  );
  const plan = valley(w.design);
  const range = new Range(seed, plan.city ? 0.42 : 0.8);
  const u = w.uniforms;
  // The body lies toward the wider side of the picture.
  const hand = plan.longitude < 0 ? 1 : -1;
  Object.assign(u, {
    road: uniform(new T.Vector4()),
    veiled: uniform(new T.Vector4()),
    horizon: uniform(
      new T.Vector4(plan.longitude, plan.altitude, 0.6 * plan.radius, plan.moon ? plan.side : 0),
    ),
    inhabited: uniform(plan.city),
    sleeper: uniform(0),
    ridge: uniform(range.map),
    hand: uniform(hand),
    gaze: uniform(0),
  });
  const omen = omens(w, { rest: 35, first: 16, rise: 4, hold: 12, fall: 4 });
  const quiet = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const drive = new Drive(quiet);
  const start = 400 * w.design[4];
  const journey = new Journey(
    Math.floor(4 * clamp(0.5 + 0.42 * w.design[9] + 0.2 * w.design[6], 0, 0.999)),
    start,
  );
  const gone = () => (quiet ? 6 : 12.5) * w.time + start;
  w.simulations.push((dt) => {
    range.step(dt, w.meter.drive * 1.25);
    drive.step(dt, w);
    journey.step(dt, gone(), omen.value.y >= 0 && omen.value.y < 18.5);
  });

  sky(w);
  ground(w);
  hills(w);
  snore(w, hand);
  roadside(w);
  ways(w, journey, { relief, land });
  car(w);

  w.updates.push((_, k) => {
    const v = w.movement.pose,
      t = w.time;
    const { x, heading, jump, sung } = drive.read(k);
    u.cleared.value = journey.read(k);
    u.road.value.set(gone(), x, heading, jump);
    let dark = 0;
    if (plan.moon) {
      // First contact comes in the first half minute.
      const a = 0.085 * t + 0.45 * w.design[7] - 1.9;
      const mx = plan.side * 2.9 * Math.sin(a),
        my = 0.34 * Math.sin(1.7 * a);
      dark = clamp(1.12 - 1.25 * Math.hypot(mx, my)) ** 1.5;
      u.veiled.value.set(mx, my, dark, 0);
    }
    const shown = omen.value.x;
    range.read(shown, 0.5 + 0.5 * Math.sin(1.05 * u.clock.value), shown > 0.9 ? sung : 0);
    u.sleeper.value = shown;
    // He opens one eye when the hills have become quiet, and closes it again.
    const age = omen.value.y;
    u.gaze.value = age < 0 ? 0 : clamp((age - 8.5) * 1.6) * clamp((13.5 - age) * 1.6);
    // High over the sea, low between walls.
    const { sea, tunnel, city } = journey.place;
    w.view(
      [
        0.62 * x + 0.25 * v[4] + 1.1 * hand * sea,
        2.75 + 0.28 * v[5] * (1 - tunnel) + 0.35 * jump * (1 - tunnel) + 1.5 * sea - 0.75 * (tunnel + city),
        9.5 + 0.4 * v[6] + 1.4 * sea,
      ],
      [
        0.3 * x + 0.9 * v[4] * (1 - tunnel) + 1.6 * heading,
        1.7 + 0.2 * v[7] + 0.9 * city + 0.5 * tunnel - 0.5 * sea,
        -20,
      ],
      47,
      1.34,
    );
    w.camera.rotateZ(-0.35 * heading);
    w.camera.updateMatrixWorld();
  });
  // The title is a range of hills on the horizon, in front of the sun.
  const horizon = linePerch([-18, 1.1, -20], [18, 1.1, -20], [0, 5.4, 0]);
  w.perch = (k) => (journey.near('tunnel', 40) ? null : horizon(k));
  w.hero = () =>
    onSky(w, plan.longitude, plan.altitude + 0.137 - 0.03 * omen.value.x, 0.142 + 0.6 * plan.radius);
  const { dispose } = w;
  w.dispose = () => {
    range.map.dispose();
    dispose();
  };
  return w;
}

// Where the car is on its road.
class Drive {
  constructor(quiet) {
    this.quiet = quiet;
    this.x = this.goal = 0;
    this.speed = 0;
    this.lift = 0;
    this.fall = 0;
    this.sung = 0;
    this.accents = 0;
    this.last = { x: 0, heading: 0, jump: 0, sung: 0 };
    this.now = { ...this.last };
  }
  step(dt, w) {
    const { meter } = w,
      { punch, accents } = meter.response;
    this.last = { ...this.now };
    // It wanders over the lane with the phrase, on a soft spring.
    const goal = 1.05 * w.movement.pose[8] + 0.6 * Math.sin(0.31 * w.time);
    this.speed += dt * (3.2 * (goal - this.x) - 2.6 * this.speed);
    this.x += dt * this.speed;
    // A peak in the music is a crest in the road.
    if (accents !== this.accents && this.lift === 0 && !this.quiet) this.fall = 4.3;
    this.accents = accents;
    this.fall -= 9.4 * dt;
    this.lift = Math.max(0, this.lift + this.fall * dt);
    if (!this.lift) this.fall = 0;
    this.sung = mix(this.sung, clamp(1.5 * punch[1] + 0.3 * meter.attacks[5]), -Math.expm1(-dt * 14));
    this.now = { x: this.x, heading: 0.14 * this.speed, jump: this.lift, sung: this.sung };
  }
  read(k) {
    const { last, now } = this;
    return Object.fromEntries(Object.keys(now).map((key) => [key, mix(last[key], now[key], k)]));
  }
}

function sky(w) {
  backdrop(
    w,
    land +
      sunCode +
      /* glsl */ `
    uniform bool inhabited;
    vec3 skyline(vec2 uv,vec3 sky,float pixel) {
      // The Circuit network lays out the buildings. Every window belongs to a
      // band, higher floors to louder moments.
      for(int i=0;i<2;i++){
        float layer=float(i);
        float freq=64.-16.*layer;
        float block=freq*uv.x+salt+31.*layer;
        float n=floor(block),u=fract(block)-.5;
        int cell=int(n+199.*layer)&1023;
        vec4 tower=texelFetch(neuralA,fieldCell(field3,cell),0);
        vec4 panes=texelFetch(neuralB,fieldCell(field3,cell),0);
        float base=-.06;
        float downtown=.55+.75*bell(2.6*(uv.x+horizon.x*.8));
        float roof=base+(.095+.03*tower.x+.09*pow(sat(.5+.51*tower.z),3.))*downtown*(.78+.22*layer);
        float width=.42+.07*tower.w;
        roof+=.03*step(.45,tower.x)*step(abs(u),.05);
        roof+=.018*step(.2,tower.y)*step(abs(u),.24);
        float edge=min((width-abs(u))/freq,roof-uv.y);
        float facade=smoothstep(-pixel,pixel,edge);
        float row=(uv.y-base)*230.;
        vec2 pane=vec2(fract(4.*u),fract(row));
        float window=smoothstep(.14,.3,pane.x)*smoothstep(.9,.7,pane.x)*smoothstep(.2,.35,pane.y)*smoothstep(.95,.8,pane.y);
        window*=1.-smoothstep(.0011,.0022,pixel*.7);
        float level=beat(int(mod(n,12.)));
        float lit=hash21(vec2(n*3.+floor(4.*u),floor(row)));
        float high=(uv.y-base)/max(.01,roof-base);
        float on=step(.8-.25*mass.y,lit)+step(.35,lit)*smoothstep(high-.04,high+.02,level*1.15);
        vec3 color=mix(vec3(.02,.01,.06),haze()*.45,.35-.25*layer);
        color+=mix(mix(dye[0],vec3(1.,.8,.5),.35),dye[2],.5+.46*panes.w)*window*on*.75;
        color+=.35*dye[0]*bell((roof-uv.y)*900.);
        color=mix(color,haze(),smoothstep(.05,-.05,uv.y)*.75);
        sky=mix(sky,color,facade);
      }
      return sky;
    }
    vec3 sky(vec3 ray,vec2 xy){
      vec2 uv=ray.xy/max(.12,-ray.z);
      float pixel=max(.00027,fwidth(uv.y)*.66);
      vec3 c=heaven(uv,pixel);
      // Thin bars of cloud, lit from below.
      vec4 wind=fieldAt(neuralB,field2,8,vec2(uv.x*1.4+.006*swift,uv.y*9.));
      float cloud=smoothstep(.56,.8,fbm(vec2(uv.x*2.6+.012*swift+salt,uv.y*30.+wind.x)))*bell((uv.y-.24)*7.);
      vec4 sun=sunAt(uv,pixel);
      float clear=horizon.w==0.?1.:smoothstep(1.,1.06,length((uv-sunPlace())/solar()-veiled.xy));
      c=mix(c,dye[1]*.12+dye[2]*.34*(1.-.7*veiled.z),cloud*.55*(1.-sun.a*clear));
      if(inhabited&&uv.y<.24)c=skyline(uv,c,pixel);
      return c;
    }`,
  );
  scatter(
    w,
    3000,
    /* glsl */ `
    vec2 q=vec2(fract(id*.712)-.5,fract(id*.3749));
    p=vec3(q.x*300.,2.+q.y*88.,-120.)+vec3(.9*D.xy,0.);
    float hot=pow(fract(id*.618),7.);
    size=(.1+.42*hot)*(.8+.5*lightBand(idx));
    paint=mix(mix(dye[0],vec3(1.),.6),vec3(1.,.8,.6),step(.8,fract(id*.37)));
    vec3 sight=normalize(p-cameraPosition);
    vec2 uv=sight.xy/max(.12,-sight.z);
    float d=length((uv-horizon.xy-vec2(0.,.137))/(.142+horizon.z));
    alpha=(.35+.65*hot)*mix(smoothstep(.16,.42,uv.y),smoothstep(.02,.1,uv.y),veiled.z)*smoothstep(1.02,1.3,d);
  `,
    { points: true, code: land, order: -50 },
  );
}

// st.x runs across, dense at the road. st.y runs away from the camera.
const relief =
  history +
  land +
  /* glsl */ `

  float lateral(float u){float a=2.*u-1.;return sign(a)*(abs(a)*7.+62.*pow(abs(a),3.2));}
  float awayAt(float v){return -3.+7.*v+FAR*pow(v,1.9);}
  vec3 place(float side,float d,out float energy){
    float out1=max(0.,abs(side)-WIDE-.35);
    float rise=1.-exp(-.16*out1);
    vec2 g=vec2(side,road.x+d);
    vec4 rock=fieldAt(neuralA,field1,16,g*.052);
    vec4 flow=fieldAt(neuralB,field2,8,g*.031);
    // The two sides differ in their rock, and mirror one another in the sound.
    float band=clamp(out1*.42,0.,11.);
    float swell=movingHistory(band,clamp(d-4.,0.,FAR)*1.12,energy);
    float crag=abs(noise(g*.33+3.)*2.-1.);
    float h=rise*(1.1+.9*rock.z+.75*flow.x+1.5*crag*sat(.09*out1)+.05*out1);
    float ahead=smoothstep(1.,16.,d);
    h+=rise*swell*(1.1+3.6*sat(.13*out1))*(.45+.75*ahead)*(1.+.3*rock.x);
    // Toward the horizon the walls sink, and more when somebody sleeps there.
    h*=1.-(.4+.46*sleeper)*smoothstep(14.,75.,d);
    // Somebody lies there: everything in front of him bows.
    h*=1.-.72*sleeper*smoothstep(3.,24.,d);
    float s=road.x+d,sea=seaAt(s),town=cityAt(s);
    h=max(h,0.)*(1.-sea)*(1.-town);
    // The mountain that the tunnel goes through.
    float rock1=boredAt(s)*smoothstep(BORE+.35,BORE+.7,abs(side));
    h*=1.-boredAt(s)*step(abs(side),BORE+.35);
    h=mix(h,max(h,(11.5+2.4*rock.z+3.*crag+3.*smoothstep(3.,12.,out1)-.17*out1)*smoothstep(112.,74.,d)),rock1);
    energy*=step(.001,out1)*(1.-sea)*(1.-.75*town);
    float y=roadY(d)+h-.02;
    // Off the bridge it goes straight down to the water.
    y=mix(y,min(y,-7.),sea*smoothstep(0.,.3,out1));
    return vec3(roadX(d)+side*(1.+1.4*sea*smoothstep(10.,69.,abs(side))),y,8.-d);
  }
`;

function ground(w) {
  sheet(
    w,
    1,
    170,
    230,
    /* glsl */ `
    float side=lateral(st.x),d=awayAt(st.y),energy;
    p=place(side,d,energy);
    where=vec3(side,road.x+d,d);
    alpha=energy;
  `,
    {
      code: relief + 'varying vec3 where;',
      fragmentCode:
        relief +
        sunCode +
        /* glsl */ `
      varying vec3 where;
      float neon(float x,float width){
        float f=max(fwidth(x),1e-4),a=abs(fract(x+.5)-.5);
        return mix(sat((width-a)/f+.5),2.*width,smoothstep(.25,.8,f));
      }
      vec3 asphalt(float side,float s,float d){
        vec3 v=normalize(at-cameraPosition);
        // Rain on the road: a little rough, so what it mirrors is drawn down.
        vec2 g=vec2(side*5.,s*.23);
        float puddle=smoothstep(.2,.8,fbm(vec2(side*.5,s*.09)));
        vec2 n=(vec2(noise(g*2.3),noise(g*2.3+9.))-.5)*mix(.075,.018,puddle);
        vec2 uv=vec2(v.x,-v.y)/max(.05,-v.z)+vec2(n.x,abs(n.y)*2.6);
        vec3 mirror=heaven(uv,.004+.01*(1.-puddle));
        // In the tunnel and in town it mirrors the lamps instead.
        float roof=boredAt(s),street=cityAt(s)*(1.-cleared);
        vec3 lamps=ramp(.5+.5*sin(s*.21),.3)*(.25+.6*bell((fract(s/14.4+n.y*2.)-.5)*5.))*(.4+.8*punch.x);
        mirror=mix(mirror,lamps,max(roof,.35*street));
        float fres=.12+.88*pow(1.-sat(-v.y),6.);
        vec3 c=vec3(.006,.005,.014)+mirror*vec3(1.05,.72,.82)*fres*mix(.5,.85,puddle);
        // Head lights reach past the car.
        vec2 lamp=vec2(side-road.y,d-ME-3.5);
        float beam=smoothstep(0.,2.,lamp.y)*exp(-.1*max(0.,lamp.y))*bell(abs(abs(lamp.x)-.55-.02*lamp.y)*(1.5/(1.+.09*max(0.,lamp.y))));
        c+=vec3(1.,.86,.62)*beam*.2;
        // Under the car: its shadow, and the light it carries there.
        vec2 under=vec2(side-road.y,d-ME-.1);
        c*=1.-.9*smoothstep(1.35,.7,abs(under.x))*smoothstep(2.8,1.9,abs(under.y));
        c+=dye[0]*(.3+.7*punch.x)*bell(max(0.,abs(under.x)-.8)*1.8)*bell(max(0.,abs(under.y)-1.7)*1.5)*.55;
        c+=vec3(1.,.04,.09)*bell(under.x*.75)*bell((under.y+3.1)*.8)*(.1+.4*punch.x);
        float f=max(fwidth(side),.001);
        float edge=sat((.045-abs(abs(side)-WIDE+.16))/f+.5);
        float dash=sat((.05-abs(side))/f+.5)*smoothstep(.0,.05,.5-abs(fract(s/5.)-.5)*1.-.24);
        c+=mix(dye[0],vec3(1.),.25)*edge*1.25+vec3(1.,.93,.8)*dash*.9;
        return c;
      }
      vec3 water(float side,float s,float d){
        vec3 v=normalize(at-cameraPosition);
        // Swell, and ripples that a distance irons out.
        vec2 q=vec2(at.x*.6,s*.34);
        float fine=1./(1.+.03*d);
        vec2 n=vec2(noise(q*1.1+.6*clock)-.5,noise(q*1.1-.5*clock+7.)-.5)*.16+vec2(noise(q*3.7+1.1*clock)-.5,noise(q*3.7-clock)-.5)*.1*fine;
        vec2 uv=vec2(v.x,-v.y)/max(.05,-v.z)+vec2(n.x,abs(n.y)*1.9);
        vec3 c=vec3(.002,.006,.02)+dye[1]*.03+heaven(uv,.012)*(.24+.7*pow(1.-sat(-v.y),4.));
        // The net of the land goes on under the water, thinner.
        float net=max(neon(side/2.9+n.x*2.,.012),neon(s/3.8+n.y*2.,.014));
        c+=dye[0]*net*(.12+.25*punch.y)*fine;
        c+=mix(dye[0],vec3(1.),.5)*smoothstep(.8,.97,noise(q*vec2(5.,9.)+1.4*clock))*(.1+.5*glintHit.z)*fine;
        return c;
      }`,
      fragment: /* glsl */ `
    float side=where.x,s=where.y,d=where.z;
    vec3 c;
    if(abs(side)<WIDE)c=asphalt(side,s,d);
    else if(seaAt(s)>.5)c=water(side,s,d);
    else{
      vec3 n=normalize(cross(dFdx(at),dFdy(at)));
      if(n.y<0.)n=-n;
      vec3 sun=normalize(vec3(horizon.x,.2,-1.));
      float lit=sat(dot(n,sun)*1.4+.1);
      vec3 fill=vec3(.005,.004,.018)+dye[1]*.05*n.y+dye[2]*.16*lit*(1.-veiled.z);
      float wide=.018+.012*alpha;
      float grid=max(neon(side/1.45+.12,wide),neon(s/1.9,wide*1.1));
      float glow=max(bell((abs(fract(side/1.45+.62)-.5))*8.),bell((abs(fract(s/1.9+.5)-.5))*8.));
      vec3 ink=mix(dye[0],mix(dye[2],vec3(1.,.9,.8),.35*alpha),sat(1.5*alpha-.1+.05*at.y));
      float sound=.32+1.5*alpha*alpha+.12*punch.y;
      c=fill+ink*(grid*sound*1.05+glow*(.035+.16*alpha*alpha));
    }
    gl_FragColor=vec4(misty(c,max(0.,d-6.)),1.);
  `,
    },
  );
}

// The far range, drawn in lines like the pulses of a star. Hidden in it is
// somebody asleep.
function hills(w) {
  sheet(
    w,
    1,
    420,
    44,
    /* glsl */ `
    float x=st.x*${((steps - 2) * spacing).toFixed(1)}/${spacing},z=2.*st.y-1.;
    int i=int(x);
    float h=mix(texelFetch(ridge,ivec2(i,0),0).r,texelFetch(ridge,ivec2(i+1,0),0).r,fract(x));
    float reach=x*${spacing}-${before}.;
    float round1=sqrt(max(0.,1.-z*z));
    float rough=1.-sleeper;
    h*=mix(round1,round1*(.75+.5*noise(vec2(reach*.17,z*2.2))),rough);
    p=vec3(lies(reach),-3.6+h,-112.+z*15.);
    mark=vec3(reach,z,h);
    alpha=h;
  `,
    {
      code: land + lies + 'uniform highp sampler2D ridge;varying vec3 mark;',
      fragmentCode: land + 'uniform float gaze;varying vec3 mark;',
      fragment: /* glsl */ `
    float row=mark.y*17.;
    float f=fwidth(row),a=abs(fract(row+.5)-.5);
    float line=mix(sat((.075-a)/max(f,1e-4)+.5),.15,smoothstep(.3,.9,f));
    float col=mark.x*.5;
    float g=fwidth(col),b=abs(fract(col+.5)-.5);
    line=max(line,.45*mix(sat((.03-b)/max(g,1e-4)+.5),.06,smoothstep(.2,.7,g)));
    vec3 n=normalize(cross(dFdx(at),dFdy(at)));
    float rim=pow(1.-abs(dot(n,normalize(cameraPosition-at))),3.);
    float note=beat(int(clamp((mark.x+78.)*.055,0.,11.)));
    vec3 c=vec3(.012,.006,.035)+dye[1]*.07+haze()*.16*rim;
    vec3 ink=mix(dye[0],dye[2],sat(mark.z*.033));
    c+=ink*line*(.3+.55*note)*(1.-.45*sleeper);
    float man=sleeper*step(-1.,mark.x)*step(mark.x,121.);
    if(man>0.){
      // His face, seen from the side: where, and how high above the ground.
      vec2 q=vec2(mark.x,mark.z);
      float px=1.3*fwidth(mark.z)+.02;
      vec3 light=mix(dye[0],vec3(1.),.55);
      float pen=0.;
      // The hair: strokes from the brow to the back of the head.
      float hair=smoothstep(11.6,10.8,q.x+.35*(q.y-15.))*smoothstep(4.,8.,q.y+.9*q.x);
      pen+=hair*.55*smoothstep(.55,.95,sin(5.2*length((q-vec2(14.,3.))*vec2(1.,.8))));
      // An ear, a lid with lashes, the wing of the nose, the corner of the mouth.
      vec2 e=(q-vec2(11.4,9.6))*vec2(1.,.78);
      pen+=smoothstep(px,-px,abs(length(e)-1.9)-.17)*step(-1.5,e.y+.6*e.x)+smoothstep(px,-px,abs(length(e-vec2(.1,-.1))-.95)-.12)*step(-.2,e.x+e.y);
      e=q-vec2(${eye.toFixed(1)},15.);
      float lid=-.75+.32*e.x*e.x;
      float shut=smoothstep(px,-px,abs(e.y-lid)-.17)*step(abs(e.x),1.55);
      float lash=smoothstep(px,-px,abs(fract(e.x*1.5+.3*(e.y-lid))-.5)*.67-.09)*step(lid-1.,e.y)*step(e.y,lid)*step(abs(e.x),1.4);
      pen+=max(shut,lash*.8)*(1.-smoothstep(0.,.3,gaze));
      pen+=smoothstep(px,-px,abs(e.y-2.3+.13*sq(e.x-.3))-.24+.05*abs(e.x))*step(abs(e.x),1.9)*.8;
      e=q-vec2(19.1,18.9);
      pen+=smoothstep(px,-px,abs(length(e)-1.)-.13)*step(e.y,.45)*step(e.x,.6);
      e=q-vec2(${mouth.toFixed(1)},18.);
      pen+=smoothstep(px,-px,abs(e.x+.16*sq(e.y))-.14)*step(abs(e.y),1.7);
      // Sleeve and hand on the chest, and the hem of the coat.
      e=q-vec2(47.,9.);
      pen+=.7*smoothstep(px,-px,abs(e.y-.42*e.x+3.*bell(e.x*.12))-.16)*step(-9.,e.x)*step(e.x,16.);
      for(int i=0;i<4;i++)pen+=.6*smoothstep(px,-px,abs(q.x-59.5-1.7*float(i)-.1*(q.y-16.))-.12)*step(14.2+.4*float(i),q.y);
      pen+=.5*smoothstep(px,-px,abs(q.x-108.5+.3*(q.y-6.))-.16);
      c+=light*pen*man*1.05;
      // One line of light along all of him.
      c+=mix(dye[0],vec3(1.,.95,.9),.5)*smoothstep(3.4,1.4,abs(mark.y-.1)/fwidth(mark.y))*man*(1.+.7*note)*step(.5,mark.z);
      // An eye opens and looks at the car.
      if(gaze>0.){
        e=q-vec2(${eye.toFixed(1)},15.);
        float open=1.25*gaze*sqrt(max(0.,1.-e.x*e.x*.42));
        float ball=smoothstep(open+px,open-px,abs(e.y))*step(.05,open);
        vec3 iris=mix(vec3(1.,.95,.82),dye[0]*.25,smoothstep(.78,.66,length(e-vec2(.25,-.1))));
        iris=mix(iris,vec3(.0),smoothstep(.36,.28,length(e-vec2(.25,-.1))));
        c=mix(c,iris*1.5,ball);
        c+=light*smoothstep(px,-px,abs(abs(e.y)-open)-.12)*step(abs(e.x),1.55);
      }
    }
    c=mix(c,haze(),(.12+.72*smoothstep(4.5,-3.,at.y))*(1.-.5*sleeper*smoothstep(-3.,1.,at.y)));
    gl_FragColor=vec4(c,1.);
  `,
    },
  );
}
// Where a part of him is on the horizon. The face is in front of the sun.
const lies = /* glsl */ `
  uniform float hand;
  float lies(float reach){return horizon.x*122.+hand*(reach<${neck}.?reach-19.:${neck - 19}.+(reach-${neck}.)*.78);}
`;
// What comes out of his mouth when he breathes.
function snore(w, hand) {
  const mesh = scatter(
    w,
    4,
    /* glsl */ `
    float age=fract(.167*clock+id*.25);
    p=vec3(lies(${mouth}.)-hand*(2.+9.*age+3.*sin(5.*age+id)),23.+27.*age,-108.);
    size=(1.2+2.6*age)*(1.+.12*punch.x);
    angle=-(${hand}.)*(.15+.3*sin(4.*age+2.*id));
    paint=mix(mix(dye[0],vec3(1.),.4),dye[2],age)*1.7;
    alpha=smoothstep(.55,.9,sleeper)*smoothstep(0.,.12,age)*smoothstep(1.,.65,age);
  `.replaceAll('22.7.', '22.7'),
    {
      code: land + lies,
      fragment: /* glsl */ `
      vec2 q=abs(st)-vec2(.55,.6);
      float bars=max(abs(abs(st.y)-.6),q.x);
      float k=clamp(dot(st+vec2(.55,.6),vec2(1.1,1.2))/2.65,0.,1.);
      float slash=length(st+vec2(.55,.6)-k*vec2(1.1,1.2));
      float d=min(bars,slash);
      gl_FragColor=vec4(paint,(smoothstep(.1,.05,d)+.3*exp(-9.*max(d,0.)))*alpha*smoothstep(1.,.85,max(abs(st.x),abs(st.y))));
    `,
    },
  );
  w.updates.push(() => (mesh.visible = w.uniforms.sleeper.value > 0.5));
}

function roadside(w) {
  batch(
    w,
    palm(),
    26,
    /* glsl */ `
    float every=11.,n=floor(road.x/every)+floor(id/2.);
    float s=n*every+3.*hash21(vec2(n,3.)),d=s-road.x+1.,hand=mod(id,2.)*2.-1.;
    float grown=palmsAt(s)*smoothstep(112.,90.,d);
    float r=hash21(vec2(n,hand+5.)),tall=(4.3+2.6*r)*grown;
    vec3 q=position;
    float leaf=step(.5,uv.x);
    q.xz=turn(r*6.3)*q.xz;
    // The wind of the car, and a beat that shakes the leaves.
    q.x+=q.y*q.y*(.035*sin(1.3*clock+n)+.03*hand*bell((d-6.)*.2));
    q.y+=leaf*.03*length(q.xz)*sin(5.*clock+9.*uv.y+n)+leaf*.05*length(q.xz)*punch.x;
    p=vec3(roadX(d)+hand*(4.9+1.5*r),roadY(d)-.1,8.-d)+q*tall;
    if(grown<=0.)p=vec3(0.,-99.,0.);
    st=uv;
    alpha=d;
    paint=vec3(r,q.y,leaf);
  `,
    {
      code: land,
      fragmentCode: land,
      fragment: /* glsl */ `
    vec3 n=normalize(cross(dFdx(at),dFdy(at)));
    float back=pow(sat(1.-abs(n.z)),2.);
    vec3 c=vec3(.004,.003,.012)+dye[2]*.17*back*(1.-veiled.z);
    c+=dye[0]*.07*paint.z*smoothstep(1.2,2.,st.x)*(.4+punch.z);
    // The ring of light on the trunk moves up with the bass.
    if(paint.z<.5)c+=mix(dye[0],dye[2],st.y)*bell((fract(st.y*7.-1.5*clock)-.5)*7.)*(.1+.9*beat(int(st.y*11.)))*.55;
    gl_FragColor=vec4(misty(c,max(0.,alpha-6.)),1.);
  `,
    },
  );
  sheet(
    w,
    9,
    60,
    1,
    /* glsl */ `
    float every=17.,n=floor(road.x/every)+id,s=n*every+8.,d=s-road.x+1.;
    float there=gatesAt(s)*smoothstep(112.,85.,d);
    // A gate is a rising chord: it opens when the sound gets there.
    float energy;
    float level=movingHistory(mod(n*5.,12.),clamp(d-4.,0.,FAR)*1.12,energy);
    float a=pi*st.x,r=4.5+1.1*level,thin=.085+.06*energy;
    vec2 q=vec2(-cos(a),sin(a)*(1.02+.25*level));
    q=sign(q)*pow(abs(q),vec2(.72));
    p=vec3(roadX(d)+q.x*(r+position.y*2.*thin*2.6),roadY(d)-.1+q.y*(r+position.y*2.*thin*2.6)*.86,8.-d);
    if(there<=0.)p=vec3(0.,-99.,0.);
    paint=mix(ramp(fract(n*.31)),vec3(1.),.12)*there*(.35+1.2*energy)*smoothstep(1.,4.,d);
    alpha=d;
  `,
    {
      order: 5,
      code: relief,
      fragmentCode: land,
      material: additive,
      fragment: /* glsl */ `
    float x=abs(2.*st.y-1.);
    gl_FragColor=vec4(mix(paint,vec3(dot(paint,vec3(.33)))*1.6,bell(6.*x)*.6)*(bell(2.2*x)*.4+bell(6.*x))*exp(-sq(alpha*.0135)),1.);
  `,
    },
  );
}

function car(w) {
  batch(
    w,
    coupe(),
    1,
    /* glsl */ `
    float d=ME;
    vec3 q=position;
    nn=normal;
    // It leans out of the bend and lifts its nose on a kick.
    float body=step(kind,2.5)+step(3.5,kind);
    float roll=-.32*road.z*body,pitch=(.035*punch.x+.05*road.w)*body-.012;
    q.xy=turn(roll)*q.xy;nn.xy=turn(roll)*nn.xy;
    q.yz=turn(-pitch)*q.yz;nn.yz=turn(-pitch)*nn.yz;
    q.y+=.012*sin(23.*clock)*body;
    q.xz=turn(road.z*.85)*q.xz;nn.xz=turn(road.z*.85)*nn.xz;
    p=q*1.06+vec3(roadX(d)+road.y,roadY(d)+road.w,8.-d);
    k=kind;own=position;
  `,
    {
      code: land + 'attribute float kind;varying vec3 nn,own;varying float k;',
      fragmentCode:
        land +
        /* glsl */ `
      varying vec3 nn,own;varying float k;
      // What the paint mirrors: the sky ahead, the light that passes overhead.
      vec3 around(vec3 r){
        float up=r.y;
        vec3 c=mix(haze()*1.1,dye[1]*.3,smoothstep(0.,.35,up));
        c=mix(c,vec3(.01,.008,.035),smoothstep(.25,.8,up));
        c=mix(c,vec3(.004,.003,.012)+dye[0]*.05,smoothstep(.02,-.12,up));
        vec2 uv=r.xy/max(.08,-r.z)-horizon.xy-vec2(0.,.16);
        c+=vec3(1.6,.9,.5)*step(r.z,-.08)*smoothstep(.2,.12,length(uv))*(1.-veiled.z);
        c+=dye[0]*bell((r.x*r.x+up*up-.72)*9.)*.2*smoothstep(.1,.4,up);
        float lamp=fract(road.x*.06+.5*own.z);
        return c+vec3(1.,.9,.8)*bell((lamp-.5)*9.)*bell((up-.75)*5.)*.35*(.3+punch.x);
      }`,
      fragment: /* glsl */ `
    // The panels are pressed, not flat.
    vec3 n=normalize(nn+vec3(.3*own.x*abs(nn.y),0.,.12*abs(nn.y)*sin(3.*own.z))),v=normalize(cameraPosition-at),r=reflect(-v,n);
    float edge=pow(1.-sat(dot(n,v)),4.);
    int kind=int(k+.5);
    vec3 c;
    if(kind==${kinds.paint}){
      vec3 base=mix(dye[1]*.12,vec3(.02,.018,.04),.4);
      c=base*(.4+.8*sat(n.y))+around(r)*(.42+.58*edge);
      // Panel gaps and a line of light along the belt.
      c*=.35+.65*smoothstep(.004,.018,abs(own.z-.98))*smoothstep(.004,.018,abs(own.z+.62));
      c+=dye[0]*.8*bell((own.y-.6-.02*own.z)*60.)*step(.94,abs(own.x))*(.4+punch.y);
      // The trailing edge of the wing catches every light there is.
      c+=mix(dye[0],vec3(1.),.4)*bell((own.y-1.2)*90.)*step(2.1,own.z)*(.5+.6*punch.z);
      c+=dye[2]*.35*bell((own.y-.42)*90.)*step(2.19,own.z);
    }else if(kind==${kinds.glass}){
      c=vec3(.003,.003,.01)+around(r)*(.2+.8*edge);
      if(own.z>.35){float slat=fract(own.z*8.);c=mix(c*.15,c+around(r)*.45,smoothstep(.5,.62,slat));}
    }else if(kind==${kinds.tail}){
      // One long lamp behind louvres. It brakes on the kick.
      float y=(own.y-.6)/.27,x=abs(own.x)/.95;
      float slat=smoothstep(.12,.26,fract(y*5.))*smoothstep(.98,.84,fract(y*5.));
      float lens=smoothstep(.98,.95,x)*smoothstep(.02,.08,y)*smoothstep(1.,.9,y);
      float on=mix(.35,1.,smoothstep(.34,.4,x))*(.42+1.5*punch.x);
      c=mix(vec3(.004),mix(vec3(1.,.03,.05),vec3(1.,.42,.2),.45*bell((x-.75)*3.)*punch.x)*on*slat*1.4,lens);
    }else if(kind==${kinds.plate}){
      vec2 g=st*vec2(13.,3.);
      float ink=step(.5,hash21(floor(g)))*step(1.,g.x)*step(g.x,12.)*step(1.,g.y)*step(g.y,2.);
      c=mix(vec3(.8,.72,.55),vec3(.05,.03,.12),ink)*.5;
    }else if(kind==${kinds.lamp})c=vec3(.03)+dye[0]*.7*step(2.2,own.z)*(.3+1.4*punch.w);
    else c=vec3(.006,.005,.01)+around(r)*.05*edge+vec3(.3,.02,.04)*step(2.12,own.z)*.12;
    gl_FragColor=vec4(c,1.);
  `,
    },
  );
}
