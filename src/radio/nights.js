import * as T from 'three';
import { studio, backdrop, scatter, sheet, batch, additive } from './stage.js';
import { watch, orbit } from './encounters.js';
import { heavens } from './sky.js';
import { figures, omens, dreamGLSL } from './dream.js';

// Fall into a fold of the curtain. Each depth slice samples a different
// point of the shared filament field. The water sees the same sky from a
// disturbed direction, including the ridgeline and the moving green edge.
export function polar(models, seed) {
  const w = studio(models, seed, 'polar', { bloom: 0.119, exposure: 0.97 });
  figures(w, ['firefox']);
  omens(w, { rest: 36, first: 12, rise: 1.4, hold: 10.5, fall: 2 });
  w.palette(
    [0x2059cb, 0x0ae39b, 0xc167f7],
    [0x2c28ad, 0x22edce, 0xfb60ac],
    [0x490fa4, 0x4bdd8d, 0x6089ff],
    [0x4c3897, 0x18d8ee, 0xf54ad5]
  );
  const moon = watch(w.design);
  w.uniforms.lunar = { value: new T.Vector4(moon.x, moon.y, moon.radius, moon.phase) };
  w.uniforms.arcShape = { value: new T.Vector2(moon.spread, moon.altitude) };
  backdrop(
    w,
    heavens +
      /* glsl */ `
    uniform vec4 lunar;
    uniform vec2 arcShape;
    vec3 moonlight(vec3 sky,vec2 uv) {
      if(lunar.z<=0.)return sky;
      vec2 p=(uv-lunar.xy)/lunar.z;
      float r=dot(p,p);
      float glow=exp(-.48*r)+.17*exp(-.074*r);
      sky+=vec3(.092,.147,.216)*glow;
      if(r<1.13){
        vec3 normal=vec3(p,sqrt(max(0.,1.-r)));
        vec3 light=normalize(vec3(-sign(lunar.x),.29,1.39*lunar.w));
        float phase=smoothstep(-.06,.12,dot(normal,light));
        float grain=fbm(p*3.12+salt)+.24*noise(p*37.);
        float maria=smoothstep(.43,.79,grain);
        vec3 lit=vec3(1.,.927,.762)*(.76+.49*maria+.17*grain);
        vec3 dark=vec3(.026,.032,.076)*(.92+.31*maria);
        sky=mix(sky,mix(dark,lit,phase),1.-smoothstep(.91,1.054,r));
      }
      return sky;
    }
    float ridge(float x,float z,float size) {
      vec2 q=vec2(4.73*x+salt,13.1*z+salt);
      float h=1.-abs(2.*noise(q)-1.);
      q.x*=2.4; h+=.48*(1.-abs(2.*noise(q)-1.));
      q.x*=2.8; h+=.18*noise(q);
      q.x*=2.1; h+=.093*noise(q);
      q.x*=2.7; h+=.050*noise(q);
      return .012+size*h;
    }
    float spruce(float x){
      float id=floor(x),h=hash21(vec2(salt,id));
      float r=abs(fract(x)-.5);
      return (.24+.76*h)*max(0.,1.-2.1*r+.16*noise(vec2(x*14.,id)));
    }
    vec3 lights(vec2 uv, vec4 ribbon, vec4 ice){
      float x=uv.x, y=uv.y;
      float time=swift*.19;
      // The bottom of each curtain lifts, the fabric fans, then
      // the long fine rays comb sideways. Keep the moon stationary.
      vec3 billow=chordAt(.5+.53*x,.58*x+.26*y);
      float sweep=sin(2.9*x+.69*salt+.62*time+.3*movement.y);
      float bend=.24*cos(6.1*x-salt*.74+.53*time)+.16*ribbon.w;
      vec3 sum=vec3(0.);
      float yaw=.5+.5*cos(salt*5.21);
      float clear=lunar.z>0.?bell(5.13*(x-lunar.x)):0.;
      // Distinct fundamental, upper octave and trailing fringe in every fold.
      for(int layer=0;layer<8;layer++){
        float z=float(layer)/7.;
        float k=x*arcShape.x*(1.04+.42*z)+.16*cos(time*.42+z*4.)+.28*z;
        float arc=sin(k*6.2+.81*time+.46*ribbon.x+salt)+.39*cos(k*12.7-time);
        float q=k+.041*billow.y*sin(3.7*z+4.*x)+.32*arc+.081*ribbon.y+.03*wash.z;
        float base=.196+arcShape.y+.211*z+.024*bend+.084*clear+.054*arc+.067*sweep+.037*cos(q*7.3+.57*salt-time)
          +.034*ribbon.x+.026*ice.z+.033*movement.x;
        float field=sin(2.6*q-time+.45*ice.z-3.7*z);
        float v=y-base-.029*billow.x*cos(2.76*z+x)-.011*strain().x*field;
        float lane=clamp(floor(6.+5.81*sin(2.16*k+.83*z+.24*salt)),0.,11.);
        float energy=lightBand(int(lane));
        float height=.084+.067*yaw+.143*energy+.047*lightLevel.y+.042*field;
        height+=.023*inflect.y*(.56+.44*field);
        float s=v/max(.082,height);
        float fine=x+.017*billow.z*sin(4.31*z+s)+.0045*strain().y*cos(4.3*z+q)+.046*s+.061*sin(4.36*k+.091*s-2.51*z)+.022*ribbon.y;
        float ray1=noise(vec2(109.*fine+5.7*time,6.3*z+.09*time+salt));
        float ray2=noise(vec2(421.*fine-6.1*time,11.2*z+salt));
        float beams=.17+.85*ray1*ray1+.25*ray2+.21*energy;
        float haze=exp(-1.86*abs(s))*smoothstep(-.19,.09,s);
        float foot=bell(s*12.5);
        float arch=.47+.27*field+.14*cos(q*3.7+2.41*z)+.17*ice.y;
        float strength=beams*(.13+.76*arch*arch+.13*lightLevel.y);
        vec3 color=mix(dye[1],dye[2],smoothstep(.01,1.04,s+.21*z+.15*ribbon.z+.15*wash.x+.184*inflect.x));
        color=mix(color,dye[0],.18*(1.-z)+(.19+.082*inflect.z)*smoothstep(.34,1.21,s));
        sum+=strength*(color*haze*(.89+.32*lightLevel.z)+.26*dye[1]*foot*(.82+.36*lightLevel.w));
      }
      return sum*(.976-.84*clear);
    }
    vec3 sky(vec3 ray,vec2 xy){
      vec2 q=ray.xy/max(.3,-ray.z);
      float t=swift*.12;
      float d=max(-q.y,0.);
      float sea=1.-smoothstep(-.003,.001,q.y);
      float line=(q.x+.027*cameraPosition.x);
      vec2 water=vec2(17.*q.x,32./(.63+d))+vec2(salt,.58*t);
      vec4 swell=fieldAt(neuralA,field3,8,water*.68);
      float ripple=noise(water*vec2(.59,8.6)+vec2(.47*t,1.5*t)+.63*swell.zw);
      float narrow=noise(water*vec2(1.5,23.)+swell.xy*.81-t);
      float stir=.24*swell.x+.52*(ripple-.47)+.29*(narrow-.5);
      vec2 uv=vec2(line,abs(q.y));
      uv+=sea*sqrt(d)*vec2(.066*stir,.22*stir+.021*swell.y);
      float x=uv.x,y=uv.y;
      vec4 curtain=fieldAt(neuralA,field1,16,vec2(5.21*x-.47*t+salt,.53*t+.43*y));
      vec4 stone=fieldAt(neuralB,field2,8,vec2(x*4.45+.19*t,2.2+t*.31)+salt);
      float dusk=exp(-7.22*max(y,0.));
      float halo=bell(2.2*(x+.18*sin(salt)));
      vec3 horizon=mix(vec3(.102,.039,.153),vec3(.32,.086,.04),.65*halo+.21*stone.z);
      vec3 sky=heavens(normalize(vec3(uv,-1.)))*(.71-.58*sea)+dye[0]*(.007+.063*dusk)+horizon*(dusk*dusk);
      sky=moonlight(sky,uv);
      sky+=lights(uv,curtain,stone)*smoothstep(.056,.129,y);
      float bank=.65*sq(x-.21*sin(salt));
      float far=ridge(x,2.,.074)+.091*bank+.016*noise(vec2(24.91*x+salt,salt));
      float mid=ridge(1.1*x,3.,.054)+.115*bank;
      float coast=.006+bank*(.103+.065*noise(vec2(7.1*x,salt)))+.006*noise(vec2(12.*x,salt));
      float shadow=fbm(vec2(8.*x-3.*y,7.*y+salt)+.34*stone.zw);
      float snow=noise(vec2(x*68.+24.*y,y*16.+salt)+.63*shadow);
      float vein=fbm(vec2(x*25.-y*10.,y*5.+salt)+.78*snow);
      vec3 rock=mix(vec3(.014,.025,.067),vec3(.084,.15,.28),shadow);
      vec3 cap=mix(vec3(.16,.21,.39),dye[1],.13+.057*stone.y);
      // Terrain creases come from the fixed ridge. Only reflected light
      // travels with the music so the islands stay still in the camera.
      float facet=fbm(vec2(59.*x+21.*y+2.*shadow,74.*y+4.*vein)+salt);
      float ridgeLight=smoothstep(.32,.641,facet+.55*(vein-.5));
      rock*=.67+.56*ridgeLight;
      rock+=cap*(.66+.41*ridgeLight)*smoothstep(.46,.63,vein+.19*shadow)*smoothstep(far-.071,far+.031,y);
      sky=mix(rock,sky,smoothstep(far-.0014,far+.0008,y));
      vec3 shale=mix(vec3(.005,.012,.028),vec3(.029,.057,.111),vein);
      shale+=cap*(.12+.45*smoothstep(.44,.71,snow*.59+vein*.32+.23*shadow))*smoothstep(mid-.047,mid+.008,y);
      sky=mix(shale,sky,smoothstep(mid-.001,mid+.0007,y));
      float forest=coast+spruce(x*112.+salt)*(.007+.027*bank);
      sky=mix(vec3(.002,.004,.011)+.002*shadow,sky,smoothstep(forest-.001,forest+.001,y));
      float path=bell((x-.11*cos(t+salt))*2.9);
      vec3 reflection=sky*vec3(.39,.42,.54)*(.62+.51*ripple+.16*swell.w)*exp(-1.57*d)
        +vec3(.004,.013,.031)+.008*dye[1]*path;
      float crest=smoothstep(.77,.98,narrow+.27*stir);
      reflection+=crest*(dye[1]+vec3(.13,.18,.25))*(.046+.14*path+.051*lightLevel.z)*smoothstep(.01,.09,d);
      float shimmer=bell((x-lunar.x)/(lunar.z+.014+.21*d));
      reflection+=vec3(1.,.82,.61)*shimmer*crest*step(.001,lunar.z)*(.15+.049*lunar.w)*smoothstep(.03,.17,d);
      return mix(sky,reflection,sea)+.0014*(hash21(xy*659.4)-.5);
    }
  `
  );
  // Ice crystals over the water. Far points remain dim behind the curtain.
  scatter(
    w,
    1600,
    `
    float age=fract(id*.61347+swift*(.038+.011*sin(id)));
    p=vec3(12.*A.x+4.*C.w+1.41*age,1.94-4.84*age+.54*E.y,-5.3+2.7*B.x+1.2*E.x);
    size=.0054+.0057*sq(sat(.47+.33*C.z))+.0038*lightBand(idx);
    paint=mix(dye[1],vec3(.82,.91,1.),.71+.26*F.x);
    alpha=(.059+.23*sq(B.z)+.092*glintHit.z)*falloff(age);
  `,
    { points: true }
  );
  w.updates.push(() => {
    const t = w.time,
      v = w.movement.pose;
    w.view(
      [0.53 * Math.sin(0.081 * t), 0, 0.13 * v[6]],
      [0.63 * v[4] + 0.37 * Math.sin(0.11 * t), 0.64 + 0.14 * v[5] + 0.061 * v[8], -6.1],
      48 + 3.1 * v[6],
      1.12
    );
  });
  foxfire(w);
  return w;
}

// The Finnish word for the northern lights is revontulet, fox fires. An
// arctic fox runs along the shore, brushes the snow with its tail, and the
// sparks fly up and become aurora. The body is a generator. Its four legs are
// swung from hip and shoulder so that it can gallop.
function foxfire(w) {
  const gait = /* glsl */ `
    float stride(){return 8.6*omen.y;}
    // Where the fox is after t seconds, a little faster on the bass.
    float course(float t){return -5.3+.79*t;}
    const float far=-5.3;
    vec2 gallop(vec2 q){
      float s=stride();
      // The spine folds and stretches, the tail streams out behind.
      q.y+=.055*sin(s)*(1.-sq((q.x-.05)/.55))*step(abs(q.x-.05),.55);
      float tail=max(0.,-.34-q.x);
      q.y+=tail*(.24*sin(s-4.2*tail-.6)-.1)+.03*sin(2.*s-9.*tail)*smoothstep(0.,.3,tail);
      q=turn(.085*sin(s+.9))*q;
      return q+vec2(0.,.045*(1.-cos(s)));
    }
    vec2 paw(float leg,float t,float side){
      bool front=leg<1.5;
      float s=stride()+(front?.0:2.35)+(mod(leg,2.)<.5?0.:.62);
      vec2 hip=front?vec2(.33,-.06):vec2(-.24,-.05);
      float swing=(front?.95:.9)*sin(s)+(front?.12:-.12);
      float bend=(front?-1.:1.15)*sat(.18+.95*max(0.,cos(s)));
      vec2 upper=vec2(sin(swing),-cos(swing))*.21;
      vec2 lower=vec2(sin(swing+bend),-cos(swing+bend))*.2;
      vec2 v=t<.5?upper*t*2.:upper+lower*(t*2.-1.);
      vec2 way=normalize(t<.5?upper:lower);
      return gallop(hip)+v+vec2(way.y,-way.x)*side*mix(.075,.018,smoothstep(0.,.75,t));
    }
  `;
  const code = dreamGLSL + gait;
  scatter(
    w,
    12800,
    /* glsl */ `
    if(omen.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,99.);}
    else{
      // Every fourth point belongs to the image in the water.
      float turned=idx%4==3?1.:0., hot=fract(id*.61803), n=floor(id/48.);
      int part=(idx/4)%12;
      vec2 q; float fur=0.;
      if(part<10){
        q=dream(0,latent(0,id*.29,1.1*clock));
        // More than half of the points are the coat, a soft light inside.
        if(part>3){
          fur=1.;
          float middle=q.x<-.34?.17:mix(.02,.3,smoothstep(.2,.7,q.x));
          q.y=mix(middle,q.y,sqrt(fract(id*.7548)));
        }
        q=gallop(q);
      }else q=paw(mod(n,4.),fract(id*.7548),2.*hot-1.);
      float s=.86;
      vec2 v=vec2(course(omen.y),.425*s+.012)+q*s;
      // Snow lights up along its back.
      float lit=smoothstep(-.3,.5,q.y);
      p=vec3(cameraPosition.x+v.x,v.y,far);
      if(turned>.5){
        p.y=-.9*v.y;
        p.x+=.05*sin(31.*v.y-2.6*clock)+.03*sin(73.*v.y+3.7*clock);
      }
      float here=smoothstep(.4*hot,.4*hot+.5,omen.x);
      p.xy+=(1.-here)*vec2(-.5*hot,1.1*fract(id*.381));
      size=mix(.0085+.008*hot*hot,.021+.016*hot,fur);
      paint=mix(mix(dye[1],vec3(.9,.97,1.),.72),dye[2],.4*(1.-lit)*step(.5,hot))*(1.05+.7*step(.93,hot));
      // The brush is the brightest part, it is what lights the sky.
      float brush=smoothstep(-.4,-.8,q.x);
      paint=mix(paint,mix(dye[1],dye[2],.5*brush+.3*hot)*(1.+.9*brush),.8*fur);
      alpha=here*mix(.9,.2,fur)*mix(1.,.26*(.6+.8*fract(id*.23)),turned);
    }
  `,
    { points: true, order: 6, code }
  );
  // What the brush throws up. A spark rises from where the tail was, draws
  // out into a ray, and turns from the colour of the hem to that of the top.
  scatter(
    w,
    1500,
    /* glsl */ `
    if(omen.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,99.);}
    else{
      float hot=fract(id*.61803);
      float born=u*11.6+.35*hot, age=omen.y-born;
      float life=age/(2.6+2.2*fract(id*.7548));
      if(age<0.||life>1.){size=0.;alpha=0.;p=vec3(0.,0.,99.);}
      else{
        float s=8.6*born, kick=.5+.5*sin(s-2.6);
        vec2 from=vec2(course(born)-.74+.1*hot,.62+.13*sin(s-2.4)-.24*fract(id*.569));
        float up=age*(.2+.34*hot)+.26*age*age*(.3+hot);
        p=vec3(cameraPosition.x+from.x-.12*age+.07*sin(2.*age+id),from.y+up*(.45+.6*kick),far-.05);
        p.x+=.14*sin(1.7*p.y+.9*clock)*life;
        float ray=smoothstep(.08,.6,life);
        size=mix(.012,.03,ray)*(.7+.6*hot);
        shape=mix(vec2(1.),vec2(.75,13.),ray);
        paint=mix(mix(dye[1],vec3(1.),.5*(1.-ray)),dye[2],smoothstep(1.1,2.6,p.y));
        alpha=(1.-life)*smoothstep(0.,.04,life)*mix(.95,.26+.3*kick,ray)*smoothstep(0.,.3,omen.x);
      }
    }
  `,
    {
      order: 5,
      code,
      fragment: `
    float r2=dot(st,st);
    gl_FragColor=vec4(paint,alpha*exp(-r2*4.6)*smoothstep(1.,.7,r2));
  `,
    }
  );
}

// Look almost along the surface. Field lines start below the crust so
// foreground loops re-enter the star and those on the far side disappear
// behind it. Different spectral bands pull on different pairs of feet.
const star = /* glsl */ `
  uniform vec4 stellar;
  vec3 primary(){return vec3(-stellar.x*stellar.y,stellar.z,0.);}
  const float radius=2.87;
  vec3 magnetic(float longitude,float latitude){
    longitude+=stellar.w;
    vec2 v=vec2(stellar.x*cos(longitude),sin(longitude))*cos(latitude);
    return vec3(v,sin(latitude));
  }
`;
// The field lines of a star fold like wings. At a peak a luna moth of plasma
// opens out of the arches, flutters out into the dark, and turns back, as a moth
// must, into the flame.
function moth(w) {
  figures(w, ['moth']);
  omens(w, { rest: 34, first: 12, rise: 2.2, hold: 8, fall: 2.2 });
  scatter(
    w,
    7000,
    /* glsl */ `
    if(omen.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,99.);}
    else{
      float hot=fract(id*.61803),lag=fract(id*.7548),t=omen.y;
      float here=smoothstep(.5*lag,.5*lag+.5,t/3.2);
      float burn=smoothstep(8.4+.8*lag,11.4+.6*lag,t);
      vec2 q=dream(0,latent(0,id,.9*clock));
      // Two antennae, too fine for the network.
      if(idx<180){float k=fract(id*.3819);q=vec2((mod(id,2.)*2.-1.)*(.03+.27*k*k+.03*hot*sin(pi*k)),.38+.44*k-.1*k*k);}
      // Wings beat about the body, the tails follow late.
      float beatOf=t*5.2+.5*sin(t*1.3);
      float flap=.62+.5*sin(beatOf+.9*min(0.,q.y+.2));
      float span=abs(q.x);
      vec3 wing=vec3(q.x*cos(flap),q.y+.05*sin(beatOf*.5)*span,span*sin(flap)*.9);
      // Its way: out of the limb, a loop in the dark, and back to the light.
      float side=stellar.x;
      vec3 star_=primary();
      vec2 away=normalize(vec2(side*1.,.42));
      float u=clamp(t/11.6,0.,1.);
      float reach=radius*.72+3.3*sin(pi*min(1.,u*1.04))-.9*smoothstep(.75,1.,u);
      float swing=.27*sin(tau*u*1.1-.5)+.12*(u-.5);
      vec2 path=turn(side*swing)*away*reach;
      path+=.13*vec2(sin(3.1*t),cos(2.3*t)+.8*sin(beatOf));
      vec3 at=vec3(star_.xy+path,1.5);
      // Whatever the size of the star, it turns back before the edge of the
      // picture, and sooner below: its tails hang down to where the controls are.
      vec4 seen=projectionMatrix*viewMatrix*vec4(at,1.);
      vec2 off=seen.xy/seen.w,rim=vec2(.76,off.y<0.?.26:.6);
      off=(rim*tanh(off/rim)-off)*seen.w/vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
      off*=smoothstep(.3,.8,length(seen.xy/seen.w/rim));
      at+=off.x*vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0])
        +off.y*vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
      // It flies head first and rolls a little.
      float lean_=side*(-.62+1.25*u)+.16*sin(1.9*t);
      wing.xy=turn(lean_)*wing.xy;
      wing.yz=turn(-.34)*wing.yz;
      vec3 body=at+wing*mix(1.02,.35,burn*burn);
      // Before that these grains climb the loops.
      float a=side*(.2+.9*lag)+.8*hot;
      vec3 loop=star_+magnetic(.1+1.3*lag,.3+.3*sin(id))*(radius+.9*sin(pi*fract(id*.31+.1*t)));
      p=mix(loop,body,here);
      p=mix(p,star_+normalize(p-star_)*radius*1.02,burn*burn*.7);
      p+=.5*burn*vec3(sin(id*3.+2.*t),cos(id*5.+2.*t),0.)*lag;
      float vein=smoothstep(.0,.9,span);
      paint=mix(ramp(.5+.5*vein+.2*hot),vec3(.78,1.,.62),.4+.2*vein);
      paint=mix(paint,vec3(1.,1.,.92),.5*hot*hot*hot);
      size=(.013+.018*hot*hot)*(1.+1.2*glintHit.w+1.4*burn);
      alpha=(.2+.5*hot)*omen.x*mix(.4,1.,here)*(1.-burn*.8);
    }
  `,
    { points: true, order: 8, code: star + dreamGLSL }
  );
}

export function magnetar(models, seed) {
  const w = studio(models, seed, 'magnetar', { bloom: 0.14, exposure: 0.945 });
  w.palette(
    [0xd41236, 0xff5926, 0xffdc7b],
    [0x7b1fbe, 0x2ea4ff, 0x88ffee],
    [0xe00945, 0xff7033, 0xffdf98],
    [0x4d159d, 0xff378b, 0xffbd7c]
  );
  const system = orbit(w.design);
  w.uniforms.stellar = { value: new T.Vector4(system.side, system.x, system.y, system.tilt) };
  backdrop(
    w,
    heavens +
      star +
      /* glsl */ `
    vec3 sky(vec3 ray,vec2 xy){
      vec3 v=primary()-cameraPosition;
      float gap=length(v-ray*dot(v,ray))-radius;
      vec2 k=normalize((ray*dot(v,ray)-v).xy+vec2(1.e-7))*vec2(stellar.x,1.);
      vec4 magneticField=fieldAt(neuralA,field1,16,k*6.97+.11*swift+salt);
      float theta=atan(k.y,k.x);
      float beam=bell(3.74*(theta-.727-stellar.w-.063*magneticField.y));
      vec2 cloud=turn(.89)*xy;
      float haze=fbm(cloud*vec2(1.23,4.78)+.056*swift+salt+.51*magneticField.xy);
      float corona=exp(-1.37*max(.0,gap));
      // A slow deflection after the strike lifts the streamers above
      // their footpoints. Cooler patches settle behind hot ones.
      vec2 trail=vec2(wash.y+.62*reverb.x,reverb.z+.56*wash.w);
      float rays=noise(77.*k+magneticField.xy*.41-gap*.43-.5*swift+.38*trail);
      float jet=pow(.44*haze+.84*rays,3.)*(.26+.85*beam);
      vec3 medium=dye[0]*(.48*haze+.12*jet)+dye[1]*.081;
      return heavens(ray)*1.24+dye[0]*.036*sq(haze)+medium*corona
        +dye[1]*jet*(.32+.15*lightLevel.x)*exp(-.88*max(0.,gap))
        +mix(dye[1],dye[2],.58)*(.32+.31*rays)*exp(-10.*max(0.,gap));
    }
  `
  );
  batch(w, new T.SphereGeometry(1, 128, 72), 1, 'p=primary()+radius*p;', {
    code: star,
    material: { side: T.FrontSide },
    // A single planar map pulls whole bands of fire into streaks as the
    // limb rolls into view. Project from opposite poles and overlap in
    // a narrow belt where both maps have a well-conditioned tangent.
    fragmentCode:
      star +
      /* glsl */ `
    vec3 photosphere(vec2 q,float limb){
      vec4 flux=fieldAt(neuralB,field1,16,8.31*q+salt+.09*swift);
      vec4 ridge=fieldAt(neuralA,field2,8,3.73*q+.085*swift);
      vec4 boil=fieldAt(neuralB,field3,8,12.3*q+.124*swift);
      float churn=.19*swift;
      vec2 p=q*7.+.44*ridge.xy+.21*flux.xw+salt;
      float swirl=fbm(p*.67+churn);
      p+=vec2(.82*swirl,-.61*swirl)+.041*strain().zy*ridge.zy;
      vec2 conv=vec2(fbm(p+churn),fbm(p.yx-1.21*churn));
      float belts=fbm((p+conv)*vec2(2.4,6.2)+boil.xy*.35-.41*churn);
      float hot=fbm(7.2*p+4.61*conv+1.56*belts+churn);
      float cells=noise(p*64.3+12.1*conv+3.15*belts+1.7*boil.x);
      float grain=pow(.82*hot+.32*cells,3.);
      float spot=smoothstep(.65,.98,swirl+.13*ridge.x-.11*flux.y);
      float filament=bell(12.6*(belts-.56+.07*boil.y+.049*wash.z));
      float temperature=sat(.66*belts+.51*hot+.29*(cells-.5)+.18*flux.z-.72*spot+.1*lightLevel.x+.076*reverb.y*flux.w+.055*wash.z*(hot-spot));
      vec3 base=mix(vec3(.012,.003,.019),dye[0]*.73,smoothstep(.01,.62,temperature));
      vec3 fire=mix(base,dye[1],smoothstep(.27,.85,temperature));
      fire=mix(fire,dye[2],smoothstep(.63,1.03,temperature+.29*grain));
      fire*=.22+1.18*sq(temperature)+.84*grain+.19*lightLevel.x;
      fire+=dye[2]*(filament*(.11+.71*grain)*(1.-spot)+limb*(.78+1.67*hot));
      return fire;
    }
    `,
    fragment: /* glsl */ `
      vec3 n=normalize(at-primary()),v=normalize(cameraPosition-at);
      float limb=pow(sat(1.-dot(n,v)),3.);
      n.xz=turn(.047*swift+.11*movement.w)*n.xz;
      n.xy=turn(.63)*n.xy;
      float band=smoothstep(-.31,.31,n.z);
      vec3 fire=vec3(0.);
      if(band>0.) fire+=band*photosphere(n.xy*1.51/(1.+n.z),limb);
      if(band<1.) fire+=(1.-band)*photosphere(turn(.72)*n.xy*1.51/(1.-n.z)+8.3,limb);
      gl_FragColor=vec4(fire,1.);
    `,
  });
  const loops =
    star +
    /* glsl */ `
  vec3 coronaPoint(float t,float lane,float f,float reed,float strand,vec3 distortion,float root,float pitchAngle,float amplitude){
    float lit=sin(pi*t);
    vec3 tug=chordAt(t,lane/12.);
    float r=radius-.12+lit*(.21*strain().x+.29*tug.x+.088*tug.z*sin(4.*pi*t))+lit*(.81+.37*f+.21*reed)*amplitude;
    float phi=root+(.079+.172*f+.083*A.y)*cos(pi*t)+.116*lit*sin(7.4*t+lane+.38*swift)
        +lit*(.029*strand+.013*distortion.x+.037*sin(14.1*t+1.16*swift+f*2.7));
    float latitude=pitchAngle+.138*tug.y*lit+.31*cos(pi*t+1.81*f+lane)+.035*distortion.y;
    return primary()+magnetic(phi,latitude)*r;
  }
  `;
  sheet(
    w,
    12 * 37,
    64,
    1,
    /* glsl */ `
    int band=idx/37;
    float t=st.x, lane=float(band), f=mod(id,37.)/36.;
    float reed=clamp(A.z,-1.,1.);
    vec3 distortion=C.xyz;
    float strand=B.w;
    decode(138+band);
    float root=-.08+.168*lane+.116*A.x+.073*movement.w;
    float pulse=.5+.5*cos(.36*swift+lane*1.76+.72*salt);
    float pitchAngle=.41+.32*B.y+.19*E.x+.19*cos(.17*swift+lane);
    float amplitude=.44+1.02*pulse+.29*A.w+.16*mass.x+.19*lightLevel.x+.13*beat(band)+.35*lightBand(band);
    vec3 path=coronaPoint(t,lane,f,reed,strand,distortion,root,pitchAngle,amplitude);
    vec3 next=coronaPoint(t+.002,lane,f,reed,strand,distortion,root,pitchAngle,amplitude);
    vec3 across=cross(path-cameraPosition,next-path);
    across*=inversesqrt(max(1.e-15,dot(across,across)));
    p=path+across*((st.y-.5)*(.019+.015*f));
    float crest=bell(10.*(t+.21-1.42*fract(.239*swift+.69*lane+.19*f)));
    float charge=.5+.5*cos(11.3*t-1.71*swift+lane+.69*strand);
    paint=ramp(.24+.37*pulse+.21*D.y+.14*charge+.35*crest+.11*inflect.z);
    alpha=(.068+.252*charge+.28*crest+.17*lightLevel.z)*(.53+.52*pulse+.33*lightBand(band));
  `,
    {
      code: loops,
      order: 1,
      material: additive,
      fragment: 'gl_FragColor=vec4(paint,alpha*bell(3.82*(st.y-.5)));',
    }
  );
  scatter(
    w,
    10500,
    /* glsl */ `
    float phase=fract(id*.618034+swift*(.121+.042*sin(id)));
    float theta=.21+.84*A.x+.81*B.y+.31*E.x+.36*phase;
    float r=radius+phase*(.52+1.78*phase+.92*A.w+.48*mass.y)+.19*B.x;
    p=primary()+magnetic(theta+.061*phase*sin(17.*phase+id),.17+.29*C.z+.38*D.y)*r;
    paint=ramp(.64+.27*E.w+.13*glintHit.w+.15*F.z);
    alpha=(.49+.47*C.w+.31*lightBand(idx))*falloff(phase);
    size=.009+.016*sq(.45+.37*A.y);
  `,
    { points: true, code: star, order: 3 }
  );
  // Moonlets in transit. Their light direction follows the star, including
  // the narrow orange crescent on the innermost one.
  batch(
    w,
    new T.SphereGeometry(1, 48, 28),
    system.satellites,
    /* glsl */ `
    float r=idx==0?.394+.091*C.x:idx==1?.124:.071;
    float a=.12*swift+id*2.41+salt;
    vec3 body=vec3(stellar.x*(2.53+.73*id+.61*cos(a)+.3*A.w),
      .07-.9*id+.36*sin(a)+.16*movement.y+.45*stellar.w,.26+.15*B.z);
    p=body+p*r; paint=body;
  `,
    {
      material: { side: T.FrontSide },
      code: star,
      fragmentCode: star,
      fragment: /* glsl */ `
      vec3 v=normalize(cameraPosition-at),n=normalize(at-paint);
      float h=fbm(4.4*n.xy+.37*n.z+vec2(swift*.03,salt))+.2*noise(24.*n.xy);
      float sun=sat(dot(n,normalize(primary()-at)));
      float limb=pow(sat(1.-dot(v,n)),3.);
      vec3 c=vec3(.003,.004,.011)*(.54+1.15*h)+dye[1]*sun*sun*(.1+.25*h);
      c+=dye[2]*limb*sun*(.81+.14*lightLevel.x);
      gl_FragColor=vec4(c,1.);
    `,
    }
  );
  w.updates.push(() => {
    const v = w.movement.pose,
      t = w.time;
    w.view(
      [0.44 * Math.sin(0.071 * t) + 0.19 * v[6], 0.36 * v[5], 7.47 + 0.32 * v[7] + system.distance],
      [0.31 * v[4], 0.27 + 0.17 * v[5] + 0.13 * Math.sin(0.083 * t), 0],
      43 + 3.7 * v[6],
      1.23
    );
    w.camera.rotateZ(system.angle + 0.087 * Math.sin(0.115 * t + 0.53 * v[9]));
    w.camera.updateMatrixWorld();
  });
  moth(w);
  return w;
}
