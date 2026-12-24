import { BEATS_GLSL, beatRows } from './fliers-gl.js';
import * as T from 'three';
import { uniform, color } from '../world.js';
import { clamp, mix, smooth, wrap } from '../random.js';
import { studio, sheet, batch, scatter, backdrop, additive } from './stage.js';
import { omens } from './dream.js';
import { horizon } from './foresight.js';
import { shared, seen, animal, fleet, cloth, air, strands } from './comb-glsl.js';
import { gondola } from './comb-gondola.js';
import { cutout, cutGLSL } from './comb-words.js';

// A comb jelly is a living prism: a ray of white light goes in and a rainbow
// comes out. Fish of glass can only be seen where the rainbow falls on them. When
// the music calls, the picture rises through the surface of the sea, and whatever
// crosses it turns out to be something that flies: the jelly with its eight
// striped seams is a balloon, its tentacles are strings of flags, fish are gulls.
const others = 12;
const hours = [
  [0x0a1440, 0x57337c, 0xff9a78],
  [0x071233, 0x23558f, 0xffb68c],
  [0x160a3a, 0x7a2f6c, 0xffa552],
];
const glass = {
  transparent: true,
  blending: T.CustomBlending,
  blendSrc: T.OneFactor,
  blendDst: T.OneMinusSrcAlphaFactor,
  depthWrite: false,
};

// The song as it was, one column to a band. The pulses that run down the combs
// and out along the rainbow are read from this strip.
function recording(w) {
  const { meter, uniforms: u } = w;
  const strip = new T.DataTexture(meter.history, 12, 128, T.RedFormat, T.FloatType);
  strip.needsUpdate = true;
  u.roll = uniform(strip);
  u.rollAt = uniform(127);
  w.simulations.push(() => (strip.needsUpdate = true));
  w.updates.push((_, fraction) => (u.rollAt.value = meter.head - 1 + fraction + 128));
  w.dispose = () => strip.dispose();
}

export function comb(models, seed) {
  const w = studio(models, seed, 'comb', { bloom: 0.15, exposure: 1 });
  w.palette([0x2161ee, 0x3fd7ff, 0xff5a7a], [0x5b36df, 0x35dcf0, 0xff8a4e], [0x0e74e2, 0xb676ff, 0xffa06a]);
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const u = w.uniforms,
    d = w.design;
  recording(w);
  beatRows(w, ['dove'], seed);
  const four = () => uniform(new T.Vector4());
  const hour = Math.floor(3 * wrap(0.35 * d[6] + w.rng(), 1)),
    skies = hours.map((set) => set.map((c) => color(c)));
  Object.assign(u, {
    heroAt: four(),
    heroFrame: uniform(new T.Matrix3()),
    // The way the light goes, its strength, seconds since it came, how near we are.
    ray: four(),
    // The middle of the rainbow, its width, its strength, how fast notes travel in it.
    fan: four(),
    // The line of the water on the glass, the horizon, 1 in the air, daylight in the sea.
    surf: four(),
    wind: four(),
    boom: four(),
    dusk: uniform(skies[hour]),
    style: uniform(Math.floor(3 * wrap(0.35 * d[2] + w.rng(), 1))),
    lee: uniform(1),
    // The clock of the little ones' rise: it stands while the sea does not.
    littles: uniform(0),
  });
  const play = new Play(w, still);

  // Before anything that gives the words room is built.
  const writing = cutout(w);
  backdrop(w, shared + air);
  const silk = sheet(w, others + 1, 96, 56, fleet, {
    order: -3,
    code: animal + 'varying vec3 normal_;',
    fragmentCode: seen + cloth,
    fragment: 'gl_FragColor=vec4(silk(),1.);',
  });
  const cars = batch(
    w,
    gondola(),
    others + 1,
    /* glsl */ `
    creature(${others}-idx);
    paint=vec3(part,kin,flare(kin));
    face=normal;
    vec3 q=position;
    if(part>3.5)q.y=-1.62+(q.y+1.62)*(.5+1.7*paint.z);
    p=hang(q);
    see(p);
  `,
    {
      order: -2,
      code: animal + 'attribute float part;varying vec3 face;',
      fragmentCode: seen + 'varying vec3 face;',
      fragment: /* glsl */ `
    if(scr.y<lineAt(scr.x))discard;
    vec3 n=normalize(face);
    vec3 base=vec3(.26,.13,.05)*(.55+.6*step(.5,fract(st.x*22.+.5*floor(st.y*9.)))*step(.25,fract(st.y*9.)));
    if(paint.x>1.5)base=vec3(.06,.035,.03);
    if(paint.x>2.5)base=mix(vec3(.5,.06,.05),vec3(.05,.12,.3),step(.5,fract(paint.x*2.+paint.y*.37)));
    vec3 c=base*(dusk[1]*.9+dusk[2]*(.35+.4*sat(n.z+.3*n.x))+vec3(1.,.6,.25)*(.2+1.6*paint.z)*sat(.4+n.y));
    if(paint.x>3.5)c=mix(vec3(1.5,.5,.1),vec3(1.6,1.3,.8),paint.z)*(.7+paint.z);
    gl_FragColor=vec4(c,1.);
  `,
    },
  );

  // The ray and what becomes of it.
  const light = sheet(
    w,
    1,
    1,
    1,
    /* glsl */ `
    p=vec3((st.x*2.-1.)*17.+heroAt.x,(st.y*2.-1.)*13.+heroAt.y,heroAt.z-.3);
    paint=vec3(p.xy-heroAt.xy,0.);
    // This one reaches behind the camera, so its place is worked out for each pixel.
    see(p);
    scr.xy*=scr.z;
  `,
    {
      order: -1,
      code: animal,
      material: additive,
      fragmentCode: shared + 'varying vec3 scr;' + cutGLSL,
      fragment: /* glsl */ `
      vec2 q=scr.xy/scr.z,d=paint.xy;
      float r=length(d),x;
      vec3 c=splitAt(d,x);
      float a=atan(d.y,d.x);
      c*=(.72+.5*noise(vec2(a*60.,.3*swift)))*(.75+.4*noise(vec2(x*30.+.2*swift,r*1.4-1.1*swift)));
      c*=exp(-.085*r)*smoothstep(.2,1.3,r);
      vec2 way=vec2(cos(ray.x),sin(ray.x));
      float along=-dot(d,way),off=dot(d,vec2(-way.y,way.x));
      float hit=0.;
      for(int k=0;k<4;k++)hit+=.25*heard(k,max(0.,.3-along*.03));
      float beam=.5*bell(off*5.)+.22*bell(off*1.7)*(.6+.8*noise(vec2(off*9.,along*.7+2.*swift)));
      beam+=1.3*bell(off*15.);
      beam*=smoothstep(-.2,.9,along)*smoothstep(0.,4.,along-10.+15.*ray.z)*(.5+.9*hit)*exp(-.03*along);
      // It lights the water where it goes in.
      beam+=.9*bell(1.3*r)*exp(-1.8*max(0.,ray.z-.9))*smoothstep(.6,1.1,ray.z);
      vec3 bloom=vec3(0.);
      if(boom.w>0.){
        // Rings of color run in to the animal, faster and faster; the last one
        // gets there on the stroke.
        for(int k=0;k<2;k++){
          float q=fract(.5*float(k)+1.5*(1.-wind.w*wind.w)),o=(r-1.2-7.5*q)/.3;
          bloom+=spectral(.5-.5*o)*bell(1.4*o)*smoothstep(1.,.75,q)*boom.w*.2*(1.-sat(3.*foretold.y));
        }
      }
      // Seconds since the arms began to leave.
      float leaving=max(0.,(wind.z-.5)/8.-2.7),gone=smoothstep(0.,2.3,leaving);
      if(boom.x>0.){
        float wide=tau/boom.y,b=mod(a+.5*lee+.012*wind.z,wide)-.5*wide;
        float x=.5+b/(.66*wide);
        // The arms leap out with the blow and then creep on.
        float front=wind.z+6.*(1.-exp(-3.*(wind.z-1.)));
        // Then each arm's tail runs out after its front, every one at its own
        // pace, long and soft and drawn into streaks that go with it.
        float own=floor((a+.5*lee+.012*wind.z)/wide);
        float tail=leaving*(1.3+1.05*leaving)*(.8+.4*fract(own*.618+.3));
        float streak=noise(vec2(a*34.,(r-2.6*tail)*.5))+.5*noise(vec2(a*90.,(r-3.4*tail)*.8));
        float long_=1.2+3.4*sat(leaving);
        float out_=smoothstep(front,front-1.8,r)*smoothstep(.7+tail,.7+tail+long_,r+long_*.55*(streak-.75)*sat(2.*leaving));
        bloom+=spectral(x)*smoothstep(-.02,.14,x)*smoothstep(1.02,.86,x)*out_*exp(-.1*r)*boom.x*.66
          *(.82+.18*noise(vec2(a*40.,r-4.*swift)));
        // Every return of the passage sends one more ring after them.
        for(int k=0;k<3;k++){
          float o=(r-(wind.z-2.4-1.6*float(k))*.62)/.22;
          if(float(k)<boom.z)bloom+=spectral(.5-.4*o)*bell(1.3*o)*boom.x*smoothstep(1.,2.,r)*exp(-.1*r)*.42;
        }
      }
      // The first fan goes in while they are out.
      if(boom.x>0.)c*=1.-.8*boom.x*(1.-gone);
      gl_FragColor=vec4((bloom+c+vec3(1.,.96,.88)*beam*ray.y*(wind.x>0.?1.+.5*wind.x:1.))*cutout(d)*(1.-.6*ray.w)*smoothstep(.002,-.002,q.y-lineAt(q.x)),1.);
    `,
    },
  );
  shoal(w);
  const clear = { material: glass, fragmentCode: seen + 'varying vec3 normal_;' };
  // What can be seen inside: the throat, wound like a ribbon, and the canals.
  const inside = sheet(
    w,
    others + 1,
    28,
    30,
    /* glsl */ `
    creature(${others}-idx);
    float a=st.x*tau,v=1.-st.y;
    float r=(.05+.2*sin(pi*pow(v,.7)))*(1.+.12*sin(5.*a+9.*v-1.3*drift));
    p=vec3(1.25*r*cos(a),mix(.9,-.52,v),.55*r*sin(a));
    float e=.02,r2=(.05+.2*sin(pi*pow(sat(v+e),.7)));
    normal_=turned(normalize(vec3(cos(a)/1.25,(r2-r)/e*.7,sin(a)/.55)));
    p=carry(p);
    paint=mix(dye[2],dye[1],.25+.5*v);
    alpha=dim;
    see(p);
  `,
    {
      ...clear,
      code: animal + 'varying vec3 normal_;',
      order: 1,
      fragment: /* glsl */ `
      vec3 n=normalize(normal_),v=normalize(cameraPosition-at);
      float edge=pow(1.-abs(dot(n,v)),1.6);
      float fold=.5+.5*sin(40.*st.x+9.*sin(6.*st.y)+3.*swift*.3);
      vec3 c=paint*(.1+.5*edge+.16*fold*fold)*(.5+.5*day());
      c+=paint*.7*bell(9.*(st.y-fract(.23*swift)))*(.2+.8*mass.x);
      gl_FragColor=vec4(c*wet()*alpha,.12*edge*wet()*alpha);
    `,
    },
  );
  const body = sheet(w, others + 1, 112, 64, fleet, {
    ...clear,
    code: animal + 'varying vec3 normal_;',
    order: 2,
    fragment: /* glsl */ `
      float in_=wet();
      if(in_<=0.)discard;
      vec3 v=normalize(cameraPosition-at),n=normalize(normal_);
      float close=smoothstep(.1,1.1,distance(at,cameraPosition));
      float nv=abs(dot(n,v)),edge=pow(1.-nv,2.2),y=1.-st.y;
      float g=st.x*8.,s=abs(fract(g)-.5);
      bool big=kind.x<.5;
      // Skin like clear jelly: a soft rim, freckles, a canal on both sides of a comb.
      vec2 q=vec2(s*3.2+.17*floor(g),y*7.5);
      q+=.5*vec2(noise(q*2.+3.),noise(q.yx*2.));
      float vein=pow(1.-abs(2.*noise(q*1.7)-1.),12.)*smoothstep(.02,.2,y);
      float canal=bell((s-.15)*34.)*smoothstep(.05,.2,y)*smoothstep(.86,.6,y);
      float pearl=smoothstep(.86,.98,noise(vec2(st.x*170.,y*80.)));
      float film=nv*1.5+.5*noise(vec2(st.x*20.,y*5.+.2*swift))+.1*wash.x;
      vec3 oil=.5+.5*cos(tau*(film+vec3(0.,.33,.67)));
      float lamp=.55+.45*day();
      vec3 c=paint*(.03+.62*edge+.2*pow(1.-nv,6.))*lamp;
      c+=oil*(.01+.13*edge)*lamp;
      c+=mix(paint,dye[2],.5)*(.13*vein+.2*canal*(.4+heard(int(floor(g*1.5)),y*1.2)))*lamp;
      c+=vec3(.7,.9,1.)*pearl*.06*lamp;
      // The seam of the lips.
      c+=mix(dye[1],vec3(1.),.35)*(.42*bell((y-.84)*42.)+.12*bell((y-.84)*12.));
      // Light in the jelly: white where it goes in, colored where it leaves.
      vec3 to=normalize(vec3(-cos(ray.x),-sin(ray.x),.55));
      float sun=sat(dot(n,normalize(v+to)));
      if(big){
        vec2 d=normalize(at.xy-heroAt.xy+1e-4);
        float x;
        float in2=sat(dot(d,to.xy)),out2=sat(dot(d,vec2(cos(fan.x),sin(fan.x))));
        c+=ray.y*smoothstep(.5,1.2,ray.z)*(vec3(1.,.96,.9)*(1.6*pow(sun,90.)+.16*pow(sun,8.)+.25*pow(in2,5.)*(.3+edge)));
        c+=splitAt(d*2.2,x)*pow(out2,2.)*(.25+edge)*.9;
      }else{
        float band=bell(s*11.)*smoothstep(.04,.16,y)*smoothstep(.82,.7,y);
        float r=36.*y;
        float plate=.45+.55*(.5+.5*cos(tau*r))/(.5+1.7*fwidth(r));
        c+=spectral(fract(1.1*y-.3*swift+.3*kind.x))*band*plate*(.35+1.1*sq(heard(int(floor(g*1.5)),1.2*y)));
        c+=.5*pow(sun,60.)*lamp;
      }
      c+=caught*(.15+1.2*edge+.5*vein+.5*canal);
      gl_FragColor=vec4(c*close*alpha*in_,(.05+.22*edge)*alpha*in_*close);
    `,
  });
  // The plates of the big one are there one by one: eight rows of oars, each oar
  // a brush of hairs that is thin enough to split the light.
  const plates = 96;
  const oars = sheet(
    w,
    8 * plates,
    6,
    3,
    /* glsl */ `
    int row=idx/${plates},j=idx%${plates};
    vec4 own=A;
    creature(0);
    float k=(float(j)+.5)/${plates}.,v=.06+.68*k;
    float a=tau*(float(row)+.5)/8.;
    vec3 c0=jelly(a,v),down=normalize(jelly(a,v+.012)-c0);
    vec3 side=normalize(jelly(a+.02,v)-c0),out1=normalize(cross(side,down));
    if(dot(out1,vec3(c0.x,.2,c0.z))<0.)out1=-out1;
    float note=smoothstep(.2,.85,heard(int(float(row)*1.5),1.5*k));
    // One oar after another, from the crown down.
    float phase=tau*(k*4.5-.62*swift)+.25*own.x+.5*float(row);
    float swing=.5+.55*sin(phase)+.3*note*sin(phase+.7);
    float broad=.066*smoothstep(0.,.16,k)*smoothstep(1.,.8,k)+.012;
    float x=st.x*2.-1.,y=1.-st.y;
    vec3 way=down*cos(swing)+out1*sin(swing);
    // Hairs bend.
    vec3 q=c0+out1*.012+side*x*broad*(1.+.2*y)+(way*y-down*.35*y*y*x*x)*.05*(.6+.4*sin(pi*k));
    p=carry(q);
    vec3 v0=normalize(cameraPosition-p),sun=normalize(vec3(-cos(ray.x),-sin(ray.x),.55));
    vec3 along=turned(way);
    float wave=pow(.5+.5*sin(phase+.6),3.);
    paint=spectral(fract(.9*k-.21*swift+.35*dot(along,v0+sun)+.06*float(row)+.1*wash.x));
    paint=mix(paint,vec3(1.,.97,.93),.25*note*wave);
    alpha=(.16+1.15*wave*(.35+.65*day())+.8*note*note)*dim;
    if(wind.x>0.){
      float edge=1.-.9*wind.x;
      alpha*=1.-.85*wind.x*smoothstep(edge-.02,edge+.06,k);
      float crest=bell((k-edge)*11.)*wind.x;
      paint=mix(paint,spectral(fract(float(row)/8.+.6*wind.x)),crest);
      alpha+=1.6*crest*dim;
    }
    if(wind.y>0.){
      float crest=bell((k-wind.z*.13)*6.)*wind.y;
      paint=mix(paint,spectral(fract(float(row)/8.+k)),crest);
      alpha+=1.3*crest*dim;
    }
    normal_=vec3(x,y,note);
    see(p);
  `,
    {
      code: animal + 'varying vec3 normal_;',
      material: additive,
      order: 3,
      fragmentCode: clear.fragmentCode,
      fragment: /* glsl */ `
      float hair=.5+.5*cos(normal_.x*50.+3.*sin(normal_.x*9.));
      float tip=.35+.9*normal_.y;
      float ends=1.-smoothstep(.55,1.,abs(normal_.x));
      float close=smoothstep(.3,1.,distance(at,cameraPosition));
      gl_FragColor=vec4(paint*tip*(.55+.7*hair)*ends*close*wet(),alpha*.75);
    `,
    },
  );
  strands(w, others, glass);
  // Dust of the sea, and sparks that go out with the colors.
  const dust = scatter(
    w,
    4200,
    /* glsl */ `
    float k=fract(id*.0742+swift*.017+.051*C.y);
    p=vec3(17.*(fract(id*.85192)-.5),k*12.-6.,-11.+15.*fract(id*.17361));
    p+=.7*A.xyz+.4*D.xyz;
    if(idx<1500){
      float a=fan.x+fan.y*(fract(id*.61803)-.5)*.96,age=fract(id*.7549+.13*swift);
      p=vec3(heroAt.xy+(1.+9.*age)*vec2(cos(a),sin(a))+.2*A.xy,heroAt.z+1.6*(fract(id*.4142)-.5)*age);
    }
    // The whole sea is drawn towards it and thrown out again.
    if(wind.x>0.||foretold.y>0.)p.xy+=(p.xy-heroAt.xy)*(.28*foretold.y-.55*wind.x*(.5+.5*fract(id*.2917)));
    see(p);
    float x;
    vec3 lit=splitAt(p.xy-heroAt.xy,x)*smoothstep(1.,2.,length(p.xy-heroAt.xy));
    size=(.014+.03*pow(fract(id*.734),7.))*(1.+.4*F.z);
    paint=vec3(.3,.6,.9)*(.12+.3*day())+1.6*lit;
    alpha=falloff(k)*(.35+.3*D.z)*step(scr.y,surf.x)*smoothstep(8.2,6.,p.z);
  `,
    { points: true, code: animal, order: 6 },
  );
  // The skin of the water, in front of everything.
  const skin = sheet(w, 1, 1, 1, 'p=position;see(vec3(0.));', {
    order: 9,
    material: { ...glass, depthTest: false },
    code: animal,
    fragmentCode: shared + 'varying vec3 scr;',
    fragment: /* glsl */ `
      vec2 q=(st*2.-1.)*vec2(scr.z,1.);
      float d=q.y-lineAt(q.x);
      float thick=.5+.5*noise(vec2(q.x*5.+.6*swift,.3*swift));
      vec3 c=mix(vec3(.5,.9,1.),dusk[2],.35)*(.75*bell(d*190.)+.3*thick*bell((d+.02)*46.));
      gl_FragColor=vec4(c,.35*bell((d+.012)*60.));
    `,
  });
  skin.material.vertexShader = skin.material.vertexShader.replace(
    'gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);',
    'gl_Position=vec4(st*2.-1.,0.,1.);scr.z=projectionMatrix[1][1]/projectionMatrix[0][0];',
  );

  const euler = new T.Euler(),
    turn = new T.Quaternion(),
    basis = new T.Matrix4();
  const hand = d[9] + 0.4 * d[5] < 0 ? -1 : 1;
  const steep = 0.95 + 0.16 * d[8];
  u.lee.value = hand;
  w.updates.push(() => {
    const t = w.time,
      v = w.movement.pose,
      k = still ? 0.3 : 1;
    const { struck, near, line, horizon, sky, out } = play;
    u.littles.value = play.littles;
    // Another evening every time.
    u.dusk.value = skies[(hour + play.omen.value.z) % 3];
    const calm = 1 - sky;
    // Half in and half out it hangs upright.
    const half = smooth(1.6, 0.5, Math.abs(line)) * (1 - sky);
    const loose = calm * (1 - 0.8 * half);
    u.heroAt.value.set(
      hand * (0.95 * calm - 0.55 * sky) + 0.25 * k * Math.sin(0.23 * t),
      mix(0.55 + 0.16 * k * Math.sin(0.53 * t) + 0.12 * v[5], 0.05, half) + 0.62 * sky,
      0,
      mix(1.42 + 0.06 * v[4], 1.02, sky),
    );
    euler.set(
      loose * (0.16 * Math.sin(0.31 * t) + 0.08 * v[5]),
      0.16 * t + 0.4 * v[8],
      loose * (hand * 0.26 + 0.12 * Math.sin(0.27 * t)) + 0.05 * sky * Math.sin(0.7 * t),
      'ZXY',
    );
    u.heroFrame.value.setFromMatrix4(basis.makeRotationFromQuaternion(turn.setFromEuler(euler)));
    const lit = struck < 0 ? 0 : 1 - out;
    const sway = 0.07 * k * Math.sin(0.19 * t);
    u.ray.value.set(hand > 0 ? -Math.PI + steep + sway : -steep + sway, lit, struck, near);
    // White first; then the colors part.
    const open = struck < 0.3 ? 0 : 0.05 + 0.95 * smooth(0.5, 2.4, struck);
    const aim = 0.42 + 0.3 * k * Math.sin(0.24 * Math.max(0, struck)) + 0.06 * v[9];
    // It folds its rainbow into one white thread while it waits.
    // On the stroke it stays folded until the star is out, or it would blink back.
    const held = play.tide.power * (1 - smooth(0.5, 1.8, play.tide.age));
    const spread = (1.02 + 0.08 * v[10]) * open * (1 - 0.97 * Math.max(play.tide.fold, smooth(0, 0.6, play.tide.wind), held));
    // While something is cut into it the fan swings up until its edge is level.
    const room = u.wordsTake.value,
      swung = mix(aim, Math.min(aim, 0.38 * spread), smooth(0, 1, room.z * room.x * (1 - room.y)));
    u.fan.value.set(hand > 0 ? -Math.PI + swung : -swung, spread, 0.95 * lit, 4.4);
    u.surf.value.set(line, horizon, sky, lit * smooth(0.2, 3, struck));
    const { wind, size, arms, rings, age } = play.tide;
    // A silence on its heels must not take the payoff back.
    // The arms go out of the picture, their trailing end last; only then off.
    const boom = age < 6 ? smooth(0, 0.8, age) * (1 - smooth(5, 5.6, age)) * play.tide.power * (1 - play.tide.coming) : 0;
    u.wind.value.set(wind * size, boom, 8 * age + 0.5, play.tide.near);
    u.boom.value.set(boom * size, arms, rings, play.tide.coming * size);
    for (const o of [silk, cars]) o.visible = line < 1.25;
    for (const o of [body, inside, oars, light, dust]) o.visible = line > -1.25;
    skin.visible = Math.abs(line) < 1.25;
    // Along the combs, close, and back.
    const x = u.heroAt.value.x,
      e = smooth(0, 1, near);
    const slow = Math.sin(0.17 * t);
    w.view(
      [
        mix(k * (0.6 * slow + 0.3 * v[4]) * (1 - half), x + hand * (2.0 - 0.5 * slow), e),
        mix(0.35 * v[5] * loose, 1.35 + 0.3 * slow, e),
        mix(8.45 + 0.4 * v[6], 3.3, e),
      ],
      [mix(0.25 * v[5] * loose, x - hand * 0.55, e), mix(0, 0.42, e), 0],
      42,
      1.3,
    );
    writing();
  });
  w.hero = () => {
    const { x, y, z, w: s } = u.heroAt.value;
    return { at: [x, y + 0.1 * s, z], radius: 1.02 * s, turn: euler.z };
  };
  return w;
}

// The order of the evening. Beats bring on what is due.
class Play {
  constructor(w, still) {
    this.air = w.air;
    this.wait = 3.4;
    this.struck = -1;
    this.near = this.sky = this.out = 0;
    this.line = this.horizon = 1.5;
    this.still = still;
    this.littles = 0;
    this.omen = omens(w, {
      // Not while a title is cut into the rainbow.
      ready: () => !w.inscription?.live && !w.inscription?.due,
      rest: 34,
      first: 27,
      rise: 4,
      hold: 14,
      fall: 4,
      ready: () => this.struck > 6 && this.near < 0.02,
    });
    // What the sea makes of the coming moment.
    this.tide = { wind: 0, fold: 0, coming: 0, near: 0, size: 1, arms: 3, rings: 0, age: 9, power: 0 };
    this.plan = { arms: 3, rings: 0, seen: 0 };
    this.struckBefore = 0;
    this.stars = new Map();
    this.w = w;
    w.simulations.push((dt) => this.step(dt));
  }
  draw(dt) {
    const f = this.w.foresight,
      { tide, plan } = this;
    // A new stream numbers its themes anew.
    if (f.epoch !== this.epoch) {
      this.epoch = f.epoch;
      this.stars.clear();
    }
    tide.size = f.calm ? 0.3 : 1;
    tide.age += dt;
    tide.coming = clamp(f.signal[0] / Math.max(0.6, f.force), 0, 1);
    tide.wind = Math.max(tide.coming, clamp(0.8 * f.pause[0], 0, 1), f.pause[1]);
    if (f.until < horizon) tide.near = 1 - f.until / horizon;
    // The rainbow folds by the clock, so that the thread is there well ahead.
    const fold = f.until < horizon ? smooth(0, 0.5, 1 - f.until / horizon) : 0;
    tide.fold += (fold - tide.fold) * Math.min(1, dt * (fold > tide.fold ? 8 : 2));
    if (tide.fold < 0.001) tide.fold = 0;
    if (f.struck !== this.struckBefore) {
      this.struckBefore = f.struck;
      // A promise that came too late only gets a little of it.
      tide.power = 0.25 + 0.75 * smooth(0.25, 0.7, plan.seen);
      tide.arms = plan.arms;
      tide.rings = plan.rings;
      tide.age = 0;
      plan.seen = 0;
    } else if (f.until < horizon) {
      // Each passage has its own star, and the great moment one arm for every comb.
      // A passage that comes back opens the same star again, even the great one.
      const before = f.times > 0 ? this.stars.get(f.theme) : 0;
      plan.arms = before || (f.grand ? 8 : [2, 3, 5][f.pick('comb', 3)]);
      if (f.theme) this.stars.set(f.theme, plan.arms);
      plan.rings = Math.min(3, f.times + (f.grand ? 1 : 0));
      plan.seen = Math.max(plan.seen, tide.wind);
      // The light has to be there to be drawn in.
      if (this.struck < 0) this.struck = 0;
    } else plan.seen = 0; // withdrawn: nothing is owed to it
  }
  step(dt) {
    if (this.line >= 1.5) this.littles += dt;
    this.draw(dt);
    const beat = this.air.beats !== this.beats;
    this.beats = this.air.beats;
    if (this.struck >= 0) this.struck += dt;
    else if (this.age < 0 || this.age === undefined) {
      this.wait -= dt;
      if (this.wait < 0 && (beat || this.wait < -1.6)) this.struck = 0;
    }
    const age = (this.age = this.omen.value.y);
    // The star needs room: no close look while it is coming or out.
    const busy = this.w.foresight.until < 9 || (this.tide.age < 4.5 && this.tide.power > 0);
    const goal =
      age < 0 && !this.still && !busy && !this.w.inscription?.live && !this.w.inscription?.due ? smooth(12.5, 16, this.struck) * (1 - smooth(20.5, 24, this.struck)) : 0;
    this.near += clamp(goal - this.near, -dt * 0.5, dt * 0.5);
    if (age < 0) {
      this.line = this.horizon = 1.5;
      this.sky = this.out = 0;
      return;
    }
    // Down to the middle, a while half and half, up into the air, and back.
    const down = smooth(0, 4.2, age),
      up = smooth(8.6, 11.6, age),
      back = smooth(18, 21.8, age);
    const drift = 0.05 * Math.sin(0.8 * age);
    this.line = mix(mix(mix(1.5, 0.02 + drift, down), -1.5, up), 1.5, back);
    this.horizon = mix(mix(mix(1.5, 0.02 + drift, down), -0.56, up), 1.5, back);
    this.sky = up * (1 - smooth(18, 20.6, age));
    this.out = smooth(16, 18, age);
    if (age > 21) {
      this.struck = -1;
      this.wait = 2.6;
    }
  }
}

const road = /* glsl */ `
vec3 road(float s){
  float rise=max(surf.z,smoothstep(1.3,.2,abs(surf.x)));
  vec3 p=vec3(4.5*cos(s),-.5+.8*sin(2.*s+.5),2.*sin(s)-.4);
  return p+rise*vec3(.7*cos(s),1.3*sin(s+.4)+.3,-.8)+surf.z*vec3(0.,1.1,-1.);
}
`;

// A shoal swims round the animal. Under water it is made of glass; in the air it
// has wings.
function shoal(w) {
  sheet(
    w,
    460,
    5,
    1,
    /* glsl */ `
    vec4 own=A,more=E;
    vec4 dice=fract(id*vec4(.618034,.754878,.569840,.438579));
    float slot=dice.x*2.5+.12*own.x;
    float s=.34*swift-slot;
    vec3 c0=road(s),c1=road(s+.06);
    vec3 off=(dice.yzw-.5)*vec3(.9,1.15,1.5)+.22*own.yzw;
    off+=.12*sin(vec3(1.1,1.4,.9)*swift+id);
    p=c0+off*(1.+.7*surf.z);
    if(wind.x>0.||foretold.y>0.)p+=(heroAt.xyz-p)*(.5*wind.x-.25*foretold.y)*(1.-surf.z);
    // The school parts round the great one, as jelly and as balloon.
    // Room is made as we see it, so that those in front flow round its outline.
    float deep=(8.45-p.z)/(8.45-heroAt.z),room=1.45*heroAt.w;
    vec3 from_=vec3(p.xy/deep-heroAt.xy-vec2(0.,.4*heroAt.w),(p.z-heroAt.z)*(p.z>heroAt.z?.12:1.));
    float near_=length(from_);
    if(near_<2.*room)p+=normalize(from_+vec3(0.,0.,.12*room))*(room+near_*near_/(4.*room)-near_)*vec3(deep,deep,1.);
    // Only those that will be gulls leave the water. The others stay under the
    // line, and go down with it.
    if(dice.y<=.72){
      see(p);
      float cap=lineAt(scr.x)-.07-.3*dice.z,low=.5*(scr.y+cap-sqrt(sq(scr.y-cap)+.006));
      p.y+=(low-scr.y)*scr.z/projectionMatrix[1][1];
    }
    // The middle of the fish gives way, so that it is never pulled out of shape.
    p=aside(p,.2);
    vec3 way=c1-c0;
    float long_=length(way);
    vec2 ahead=normalize(way.xy+vec2(1e-3,.04*sin(2.*swift+id)));
    see(p);
    float bird=smoothstep(-.03,.05,scr.y-lineAt(scr.x));
    // A gull beats as a recorded dove does, slower, and sets its wings between
    // whiles. The body rises and sinks with the stroke.
    float glide=smoothstep(.45,.8,sin(.9*swift+id*1.7));
    vec3 beat_=beatOf(0,(.95+.45*dice.z)*swift+fract(id*.618));
    vec2 stroke=mix(beat_.xy,vec2(.12),glide);
    float big=(.17+.1*dice.w)*mix(1.,1.45,bird);
    // Seen end on it is short.
    float narrow=mix(.45,1.,length(way.xy)/long_);
    vec2 q=vec2(st.x*2.-1.,st.y*2.-1.);
    float wag=(1.-bird)*.16*sq(st.x-1.)*sin(9.*swift+id*3.);
    paint=vec3(q,.0);
    q=vec2(q.x*narrow,q.y*mix(.42,.8,bird)+wag);
    q.y+=bird*.14*beat_.z*(1.-glide);
    vec2 up_=vec2(-ahead.y,ahead.x)*(ahead.x<0.?-1.:1.);
    p.xy+=big*(q.x*ahead+q.y*up_);
    vec2 seen=p.xy*8.45/(8.45-p.z)-heroAt.xy;
    float lane;
    caught=splitAt(seen,lane)*smoothstep(1.4,2.2,length(seen))*exp(-.05*length(seen));
    paint.z=bird;
    kind=vec2(id,stroke.x);
    lag=stroke.y;
    // They keep out of our face.
    alpha=smoothstep(2.4,3.4,p.z>0.?8.45-p.z:9.)*smoothstep(3.,6.5,ray.z);
  `,
    {
      order: 0,
      code: animal + road + BEATS_GLSL + 'varying float lag;',
      material: glass,
      fragmentCode: seen + cutGLSL + 'varying float lag;',
      fragment: /* glsl */ `
      vec2 q=paint.xy;
      float px=1.5*fwidth(q.x);
      if(paint.z<.5){
        // Nose at 1, tail at -1.
        float x=q.x,h=.62*pow(sat((1.-x)*.62),.55)*smoothstep(-.78,.25,x)+.07;
        float body=smoothstep(px*1.6,-px*1.6,abs(q.y)-h)*step(-.72,x);
        float t=sat((-.55-x)/.45);
        float tail=smoothstep(px*1.6,-px*1.6,abs(abs(q.y)-.62*t)-.2*(1.-.75*t)-.04)*step(x,-.55)*step(-.99,x);
        float fin=smoothstep(px,-px,abs(q.y-.62)-.17*sat(1.-abs(x-.05)*2.6))*step(abs(x-.05),.38);
        float in_=max(body,max(tail,.7*fin));
        if(in_<.01)discard;
        vec2 cell=vec2(x*13.+.5*floor(q.y*9.),q.y*9.);
        float scale_=.6+.55*smoothstep(.2,.5,length(fract(cell)-.5));
        float back=.45+.55*smoothstep(-.6,.5,q.y);
        float shine=bell((q.y-.12)*7.)*(.5+.5*sin(x*3.+kind.x+2.*swift));
        vec3 c=caught*(1.2*scale_*back+1.6*shine)+vec3(.012,.03,.06)*(.4+.6*day())*(back+shine);
        float eye=length((q-vec2(.66,.1))*vec2(1.,.55));
        c=mix(c,vec3(0.),smoothstep(.1+px,.1,eye)*body);
        c+=(caught*1.5+.03)*smoothstep(.045+px,.045,length((q-vec2(.69,.17))*vec2(1.,.55)))*body;
        c*=smoothstep(.0,.12,abs(x-.38+.25*q.y*q.y)+.4*step(x,-.5));
        // A fish in the way of the letters is in their shadow too.
        vec3 ray_=at-cameraPosition;
        float cut=min(1.,cutout(cameraPosition.xy+ray_.xy*(heroAt.z-.3-cameraPosition.z)/ray_.z-heroAt.xy));
        gl_FragColor=vec4(c*in_,.8*in_*sat(.25+2.*dot(caught,vec3(.4))))*alpha*wet()*cut;
      }else{
        // A gull: a slim body and two long bent wings.
        float flap=kind.y,x=q.x;
        float body=smoothstep(px,-px,abs(q.y+.05+.05*x)-.1*sqrt(sat((x+.6)*(.8-x)*1.9)))*smoothstep(-.62,-.5,x)*step(x,.8);
        float span=0.,shade=0.;
        for(int k=0;k<2;k++){
          float far=float(k),lift=.7*flap+.2-.12*far,tip=.7*lag+.2-.12*far;
          vec2 a=vec2(.16-.1*far,.0),b=a+vec2(.1-.05*far,.36*lift),e=b+vec2(-.52-.08*far,.34*tip-.06*(1.-tip));
          vec2 pa=q-a,ba=b-a;
          float h=sat(dot(pa,ba)/dot(ba,ba)),l=length(pa-ba*h)-mix(.13,.085,h);
          pa=q-b;ba=e-b;
          float h2=sat(dot(pa,ba)/dot(ba,ba)),l2=length(pa-ba*h2)-.085*pow(1.-h2,.75);
          float in2=smoothstep(px,-px,min(l,l2));
          if(in2>span){span=in2;shade=.3*far+.55*smoothstep(.55,1.,h2)*step(l2,l);}
        }
        float in_=max(body,span)*smoothstep(.99,.9,max(abs(q.x),abs(q.y)));
        if(in_<.01)discard;
        vec3 c=mix(vec3(.95,.86,.84),dusk[2],.35)*(.45+.5*smoothstep(-.2,.25,q.y));
        c*=1.-shade*(1.-body);
        c=mix(c,vec3(1.,.5,.1),step(.68,x));
        gl_FragColor=vec4(c*in_,in_)*alpha*(1.-wet());
      }
    `,
    },
  );
}
