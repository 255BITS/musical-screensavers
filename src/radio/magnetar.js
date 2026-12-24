import * as T from 'three';
import { studio, backdrop, scatter, sheet, batch, additive } from './stage.js';
import { orbit } from './encounters.js';
import { heavens } from './sky.js';
import { gradual } from '../gradual.js';
import { eggGLSL, harp, planet } from './magnetar-egg.js';
import { life } from './magnetar-life.js';
import { spotsGLSL, starspots } from './magnetar-words.js';
import { dust, flames, worlds } from './magnetar-mother.js';
import { crumbs, eggShell, shell, starShell } from './magnetar-shell.js';
import { brushGLSL, moonGLSL } from './magnetar-touch.js';
import { Contact, contactGLSL } from './contact.js';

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

export const magnetar = gradual(function* (models, seed) {
  const w = studio(models, seed, 'magnetar', { bloom: 0.14, exposure: 0.945 });
  const [, body] = w.palette(
    [0xd41236, 0xff5926, 0xffdc7b],
    [0x7b1fbe, 0x2ea4ff, 0x88ffee],
    [0xe00945, 0xff7033, 0xffdf98],
    [0x4d159d, 0xff378b, 0xffbd7c],
  );
  // What hatches here is a young star. It burns in the color that the old one lacks.
  const young = {
    0x2ea4ff: [0xffe9a8, 0xff8c1c, 0xc9155f],
    0xff378b: [0xd6fff2, 0x18d9bd, 0x1a4fe0],
  }[body] ?? [0xcdf7ff, 0x2a9dff, 0x4a22d8];
  w.uniforms.ember = { value: young.map((c) => new T.Color(c)) };
  const system = orbit(w.design);
  w.uniforms.stellar = { value: new T.Vector4(system.side, system.x, system.y, system.tilt) };
  w.uniforms.burst = { value: new T.Vector4() };
  w.touch = new Contact(models, seed, w.uniforms);
  const { trail, bird, giant, broken, ahead, vision } = yield* life(w, system);
  yield;
  backdrop(
    w,
    heavens +
      star +
      /* glsl */ `
    uniform vec4 burst;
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
      // Without the star the light is around the bird.
      float mid=max(0.,gap+radius),still_=1.-smoothstep(0.,.5,burst.y);
      vec3 blaze=mix(dye[1],dye[2],.4)*(.2*burst.y+1.9*burst.y*(1.-burst.y))*exp(-.34*mid)*(.7+.6*rays);
      return heavens(ray)*1.24+blaze+still_*(dye[0]*.036*sq(haze)+medium*corona
        +dye[1]*jet*(.32+.15*lightLevel.x)*exp(-.88*max(0.,gap))
        +mix(dye[1],dye[2],.58)*(.32+.31*rays)*exp(-10.*max(0.,gap)));
    }
  `,
  );
  // A single planar map pulls whole bands of fire into streaks as the
  // limb rolls into view. Project from opposite poles and overlap in
  // a narrow belt where both maps have a well-conditioned tangent.
  const surface =
    star +
    eggGLSL +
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
    vec3 starfire(vec3 n,float limb){
      n.xz=turn(.047*swift+.11*movement.w)*n.xz;
      n.xy=turn(.63)*n.xy;
      float band=smoothstep(-.31,.31,n.z);
      vec3 fire=vec3(0.);
      if(band>0.) fire+=band*photosphere(n.xy*1.51/(1.+n.z),limb);
      if(band<1.) fire+=(1.-band)*photosphere(turn(.72)*n.xy*1.51/(1.-n.z)+8.3,limb);
      return fire;
    }
    `;
  const ball = batch(w, new T.SphereGeometry(1, 128, 72), 1, 'p=primary()+radius*p;', {
    code: star,
    material: { side: T.FrontSide },
    fragmentCode: surface + spotsGLSL + 'uniform vec4 torch;',
    fragment: /* glsl */ `
      vec3 n=normalize(at-primary()),v=normalize(cameraPosition-at);
      float limb=pow(sat(1.-dot(n,v)),3.);
      vec3 fire=starfire(n,limb);
      // Where the bird burned the whole surface rings.
      if(flight.y>=0.){
        float far=acos(clamp(dot(normalize(at-primary()),normalize(vec3(0.,.25,1.))),-1.,1.));
        float t=flight.y,ring=bell(3.6*(far-1.15*t));
        float wave=ring*(.6+.4*cos(26.*(far-1.15*t)))*exp(-.8*t)+exp(-far*far*5.-2.*t);
        fire=mix(fire,mix(ember[1],ember[0],sat(wave)*.6)*(.5+.8*fire.g),sat(wave*.85));
      }
      // The bird puts its own light on the surface that it passes.
      vec3 near=torch.xyz-at;
      float close_=torch.w/(1.+.16*sq(dot(near,near)));
      fire=fire*(1.-.6*sat(close_))+ember[1]*sat(close_)*(.25+.9*fire.g);
      fire=spots(fire,n);
      gl_FragColor=vec4(fire,1.);
    `,
  });
  // While the shell closes around her she turns into the star that will be in it.
  const heart = batch(
    w,
    new T.SphereGeometry(1, 96, 56),
    1,
    'p=primary()+vec3(0.,-.5,1.3)*(1.-core)+radius*.9*core*p;',
    {
      code: star + 'uniform float core;',
      material: { side: T.FrontSide },
      fragmentCode: surface + 'uniform float core;',
      fragment: /* glsl */ `
      vec3 n=normalize(at-primary()-vec3(0.,-.5,1.3)*(1.-core)),v=normalize(cameraPosition-at);
      float limb=pow(sat(1.-dot(n,v)),2.);
      vec3 fire=starfire(n,limb);
      gl_FragColor=vec4(fire*(1.2+.5*(1.-core))+mix(dye[2],vec3(1.),.4)*(limb*.8+.35*(1.-core)),1.);
    `,
    },
  );
  const loops =
    star +
    contactGLSL +
    brushGLSL +
    /* glsl */ `
  uniform vec4 burst,grip;
  uniform float touchNow;
  vec3 coronaPoint(float t,float lane,float f,float reed,float strand,vec3 distortion,float root,float pitchAngle,float amplitude){
    // Lying down they sink into the fire; they rise from it again.
    float lie=smoothstep(0.,1.,sat(grip.w*1.4-.4*fract(lane*.618+.31*f)));
    float lit=sin(pi*t);
    vec3 tug=chordAt(t,lane/12.);
    float r=radius-.12+lie*(lit*(.21*strain().x+.29*tug.x+.088*tug.z*sin(4.*pi*t))+lit*(.81+.37*f+.21*reed)*amplitude);
    float phi=root+(.079+.172*f+.083*A.y)*cos(pi*t)+.116*lit*sin(7.4*t+lane+.38*swift)
        +lit*(.029*strand+.013*distortion.x+.037*sin(14.1*t+1.16*swift+f*2.7));
    float latitude=pitchAngle+.138*tug.y*lit+.31*cos(pi*t+1.81*f+lane)+.035*distortion.y;
    vec3 at_=primary()+magnetic(phi,latitude)*r;
    // The bird shoves them aside, and they ring where it has been.
    vec3 h=touched(at_,touchNow);
    at_+=magnetic(phi,latitude)*(h.x+h.y)*.8*lit*lie;
    return parted(at_,lit*lie);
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
    // The nearest limb is left to the lines that hold the planet.
    float root=.78+.135*lane+.1*A.x+.073*movement.w;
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
    alpha=(.068+.252*charge+.28*crest+.17*lightLevel.z)*(.53+.52*pulse+.33*lightBand(band))*smoothstep(0.,.07,grip.w);
    // What the bird touches takes fire.
    float near=brushed(path),hot=sat(near*1.4-.1+.2*touched(path,touchNow).z);
    paint=mix(paint,mix(ember[2],ember[1],hot)*1.25,sat(1.8*hot));
    // The bird stays in front of the fire that it raises.
    alpha*=(1.+.15*hot)*(1.-.55*near)*(1.-.95*through_);
  `,
    {
      code: loops + 'uniform vec3 ember[3];',
      order: 1,
      material: additive,
      fragment: 'gl_FragColor=vec4(paint,alpha*bell(3.82*(st.y-.5)));',
    },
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
    { points: true, code: star, order: 3 },
  );
  // Moonlets in transit. Their light direction follows the star.
  batch(
    w,
    new T.SphereGeometry(1, 48, 28),
    Math.max(1, system.satellites - 1),
    /* glsl */ `
    float r=idx==0?.124:.071;
    vec3 body=moonAt(id+1.,A.w,B.z);
    p=body+p*r; paint=body;
    // How near it is to the lines, which light it where they go round it.
    vec3 from=primary(),span=egg.xyz-from,off=body-from-span*clamp(dot(body-from,span)/dot(span,span),0.,1.);
    alpha=(1.-smoothstep(.35,1.1,length(off.xy)))*smoothstep(.6,1.,grip.x);
  `,
    {
      material: { side: T.FrontSide },
      code: star + moonGLSL + 'uniform vec3 ember[3];uniform vec4 egg,grip;',
      fragmentCode: star,
      fragment: /* glsl */ `
      vec3 v=normalize(cameraPosition-at),n=normalize(at-paint);
      float h=fbm(4.4*n.xy+.37*n.z+vec2(swift*.03,salt))+.2*noise(24.*n.xy);
      float sun=sat(dot(n,normalize(primary()-at)));
      float limb=pow(sat(1.-dot(v,n)),3.);
      vec3 c=vec3(.003,.004,.011)*(.54+1.15*h)+dye[1]*sun*sun*(.1+.25*h);
      c+=dye[2]*limb*sun*(.81+.14*lightLevel.x)+mix(dye[1],dye[2],.4)*limb*alpha*.75;
      gl_FragColor=vec4(c,1.);
    `,
    },
  );
  harp(w, star, Math.max(1, system.satellites - 1));
  planet(w, star);
  yield;
  eggShell(w, shell(26, 5, { across: 28, rings: 3, thick: 0.13, wild: 1.3 }), star);
  yield;
  const pieces = starShell(w, shell(42, 11, { thick: 0.13, wild: 1.7 }), { star, surface }),
    bits = crumbs(w, star);
  yield;
  flames(w, giant);
  flames(w, bird);
  const air = dust(w, star);
  worlds(w, star);
  // The star is whole, or it is in pieces.
  w.updates.push(() => {
    ball.visible = !(pieces.visible = broken());
    heart.visible = w.uniforms.core.value > 0 && broken();
    bits.visible = air.visible = w.uniforms.burst.value.y > 0;
  });
  yield;
  embers(w, trail);
  starspots(
    w,
    () => broken() || w.uniforms.burst.value.w > 0 || (w.uniforms.wordsTake.value.z <= 0 && vision()),
    ahead,
  );
  w.hero = () => ({ at: [-system.side * system.x, system.y, 0], radius: 2.87, turn: 0.03 * w.time });
  return w;
});

// Sparks that stay a while where they fell, and all the fire at the end.
function embers(w, trail) {
  // The air around the bird glows.
  scatter(
    w,
    1,
    /* glsl */ `
    vec3 q=torch.xyz;
    p=q-.6*normalize(cameraPosition-q);
    size=2.7*wake[0].w+.001;
    paint=mix(ember[1],ember[2],.25);
    alpha=.3*min(1.4,torch.w);
  `,
    {
      code: eggGLSL + `uniform vec4 wake[${trail}],torch;`,
      order: 3,
      fragment: 'float r2=dot(st,st);gl_FragColor=vec4(paint,alpha*exp(-r2*3.6)*smoothstep(1.,.6,r2));',
    },
  );
  scatter(
    w,
    1500,
    /* glsl */ `
    float hot=fract(id*.618),lag=fract(id*.7548),a=id*2.39996,b=acos(1.-2.*fract(id*.5698));
    vec3 round=vec3(sin(b)*cos(a),cos(b),sin(b)*sin(a));
    paint=mix(ember[1],ember[0],hot);
    if(flight.w>.001){
      // From the outline of the bird into one point.
      float t=sat(flight.w*1.5-.5*lag);
      vec4 q=wake[0];
      vec3 from=vec3(1.7*round.x,.9*round.y,.25*round.z)*q.w;
      float turning=5.*t*t;
      from.xy=turn(turning)*from.xy*(1.-t)*(1.-t);
      p=q.xyz+vec3(0.,.2*t,.1)+from;
      size=.014+.05*hot*hot;
      paint=mix(paint,vec3(1.,.95,.85),.5*t);
      alpha=flight.w*.85;
    }else if(flight.z<=0.){p=vec3(0.,0.,99.);size=0.;alpha=0.;}
    else{
      float g=lag*lag*${trail - 1}.;
      int i=int(g);
      vec4 q=mix(wake[i],wake[min(i+1,${trail - 1})],fract(g));
      p=q.xyz+(round*vec3(1.,1.,.4)-vec3(0.,.6*lag,0.))*(.1+.8*lag)*hot*q.w;
      size=(.01+.024*hot*hot)*(1.-.5*lag);
      alpha=flight.z*(1.-lag)*(.3+.6*sin(id+7.*clock)*sin(id+7.*clock));
    }
  `,
    { code: eggGLSL + `uniform vec4 wake[${trail}];`, order: 6 },
  );
}
