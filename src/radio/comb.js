import { BEATS_GLSL, beatRows } from './fliers-gl.js';
import * as T from 'three';
import { uniform, color } from '../world.js';
import { clamp, mix, smooth, wrap } from '../random.js';
import { studio, sheet, batch, scatter, backdrop, additive } from './stage.js';
import { omens } from './dream.js';
import { horizon } from './foresight.js';
import { shared, seen, animal, fleet, masonry, air, strands } from './comb-glsl.js';
import { buttresses } from './comb-vault.js';
import { writing, oarGLSL, oarFragment } from './comb-words.js';

// A comb jelly is a living prism: a ray of white light goes in and a rainbow
// comes out. Fish of glass can only be seen where the rainbow falls on them. When
// the music calls, the picture rises through the surface of the sea into a black
// sky, and whatever crosses the line turns out to be something that flies: the
// jelly with its eight combs is a cathedral of eight ribs, hanging in the air and
// lit from inside by the same ray, its tentacles are lines of lamps, fish are
// dark birds round the spire.
const others = 12;
const hours = [
  [0x03040c, 0x140a30, 0xc2481c],
  [0x02060b, 0x06202c, 0x2f9a90],
  [0x060309, 0x240b22, 0xb02238],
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
    halo: uniform(new T.Vector2()),
    dusk: uniform(skies[hour]),
    style: uniform(Math.floor(3 * wrap(0.35 * d[2] + w.rng(), 1))),
    lee: uniform(1),
    // The clock of the little ones' rise: it stands while the sea does not.
    littles: uniform(0),
    // The shoal comes once, some time after the first light.
    school: uniform(0),
  });
  const play = new Play(w, still);

  // Before anything that gives the words room is built.
  const hand = d[9] + 0.4 * d[5] < 0 ? -1 : 1;
  const script = writing(w, { code: animal, fragmentCode: seen, beat: models.nets['comb-beat'], hand });
  backdrop(w, shared + air);
  const stone = { code: animal + 'varying vec3 normal_;', fragmentCode: seen + masonry };
  const nave = sheet(w, others + 1, 96, 64, fleet, {
    ...stone,
    order: -3,
    fragment: 'if(scr.y<lineAt(scr.x))discard;gl_FragColor=vec4(built(),1.);',
  });
  const iron = batch(
    w,
    buttresses(),
    others + 1,
    /* glsl */ `
    creature(${others}-idx);
    paint=vec3(part,kin,flare(kin));
    normal_=hang(normal)-origin;
    p=hang(position);
    see(p);
  `,
    {
      order: -2,
      code: animal + 'attribute float part;varying vec3 normal_;',
      fragmentCode: seen + masonry,
      fragment: /* glsl */ `
    if(scr.y<lineAt(scr.x))discard;
    vec3 n=normalize(normal_),to=normalize(vec3(-cos(ray.x),-sin(ray.x),.35));
    vec3 c=vec3(.03,.03,.038)*(.3+4.*pow(sat(dot(n,to)),1.5)*(kind.x<.5?ray.y:.25))+dusk[2]*.05*sat(.3-n.y);
    if(paint.x>1.5)c=mix(stained(n),vec3(1.,.7,.4),.5)*(.35+.6*paint.z)*(.35+.65*bell(n.z*.9+.2));
    gl_FragColor=vec4(mix(c,dusk[1]*.5+dusk[2]*.06,.86*smoothstep(12.,52.,scr.z)),1.);
  `,
    },
  );
  // The great one again, upside down in the black water, broken by the swell.
  const under = sheet(
    w,
    1,
    96,
    64,
    /* glsl */ `
    ${fleet.replace('creature(12-idx)', 'creature(0)')}
    float foot=-.735*scr.z/projectionMatrix[1][1];
    p.y=2.*foot-p.y;
    at=p;
    see(p);
  `,
    {
      ...stone,
      material: glass,
      order: -4,
      fragment: /* glsl */ `
      float far=surf.y-scr.y;
      if(far<0.||scr.y<lineAt(scr.x))discard;
      float z=1./(far+.03),rip=noise(vec2(scr.x*z*1.6,z*2.2+1.1*swift));
      float in_=surf.z*bell((surf.y+.62)*9.)*(.25+.5*smoothstep(.3,.75,rip))*exp(-1.6*far)*smoothstep(0.,.04,far);
      gl_FragColor=vec4(built()*in_,in_);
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
      fragmentCode: shared + 'varying vec3 scr;',
      fragment: /* glsl */ `
      vec2 q=scr.xy/scr.z,d=paint.xy;
      float r=length(d),x;
      float a=atan(d.y,d.x);
      float fine=noise(vec2(a*64.,.2*swift)),broad=noise(vec2(a*21.+3.,.17*swift));
      stray=.3*(broad-.5)+.2*(fine-.5);
      vec3 c=splitAt(d,x);
      // Fine rays, and the dark lines that every spectrum of a star has.
      float line_=x*19.+.6,wide_=fwidth(line_),n_=floor(line_);
      float dark=smoothstep(.02+wide_,.05+3.*wide_,abs(fract(line_)-.2-.6*fract(n_*.618)));
      c*=1.-(1.-dark)*smoothstep(.2,.05,wide_)*(.15+.4*fract(n_*.37));
      // Bright threads with the dark of the sea between them.
      float woven=.12+1.75*fine*fine+.9*smoothstep(.5,.85,noise(vec2(a*150.,.2*swift)));
      c*=woven*(.2+1.45*broad)*(.75+.5*noise(vec2(a*17.+8.,r*.55-.5*swift)))*(.7+.5*noise(vec2(x*30.+.2*swift,r*1.4-1.1*swift)));
      c*=1.55*exp(-.2*r)*smoothstep(.2,1.3,r);
      // Where all the threads meet it glows and does not glare.
      c/=1.+.45*max(c.r,max(c.g,c.b));
      vec2 way=vec2(cos(ray.x),sin(ray.x)),off_=vec2(-way.y,way.x);
      float along=-dot(d,way),off=dot(d,off_);
      float hit=0.;
      for(int k=0;k<4;k++)hit+=.25*heard(k,max(0.,.3-along*.03));
      float beam=.34*bell(off*5.)+.2*bell(off*1.7)*(.45+1.1*noise(vec2(off*9.,along*.7+2.*swift)));
      beam+=1.05*bell(off*15.);
      beam*=smoothstep(-.2,.9,along)*smoothstep(0.,4.,along-10.+15.*ray.z)*(.5+.75*hit)*exp(-.03*along);
      // In the animal it goes on as a thin line and begins to come apart: the
      // body stays to be seen.
      float inside_=smoothstep(1.4,1.,r/heroAt.w)*(1.-surf.z);
      vec3 white=mix(vec3(1.,.96,.88),vec3(.35)+spectral(.5-lee*off*3.2)*1.1,inside_*smoothstep(1.2,.1,along));
      beam*=1.-.88*inside_*(1.-.3*bell(off*17.));
      // It lights the water where it goes in.
      beam+=.35*bell(1.3*r)*exp(-1.8*max(0.,ray.z-.9))*smoothstep(.6,1.1,ray.z);
      vec3 bloom=vec3(0.);
      // Which way out of the animal: 0 with the light, in radians.
      float off2=mod(a-fan.x+pi,tau)-pi;
      if(boom.w>0.){
        // White fronts run down the ray to the animal, faster and faster; the
        // last one gets there on the stroke.
        float cone=bell(off*2.2)*smoothstep(0.,1.,along);
        for(int k=0;k<2;k++){
          float q=fract(.5*float(k)+1.5*(1.-wind.w*wind.w)),o=(r-1.2-7.5*q)/.3;
          bloom+=vec3(.75,.9,1.)*(bell(2.6*o)+.4*bell(1.1*(o-.8)))*cone*smoothstep(1.,.75,q)*boom.w*(1.-sat(3.*foretold.y))*.4;
        }
      }
      if(halo.x>0.){
        for(int k=0;k<2;k++){
          float q=fract(.5*float(k)+1.5*(1.-wind.w*wind.w)),o=(r-1.2-7.5*q-halo.y)/.3;
          // Each is a whole ring round the animal, as ice in the air draws one
          // round the moon: red and sharp within, cold and long without, and
          // brightest where the ray goes through it.
          float ring=smoothstep(-1.5,-.5,o)*exp(-.95*max(0.,o+.4));
          float shine_=.62+.5*noise(vec2(a*46.,.2*swift+float(k)*7.))+.75*bell(off*1.1)*smoothstep(1.5,3.,r);
          bloom+=(jewel(.5*(o+1.4))+vec3(.05,.08,.14))*ring*halo.x*smoothstep(1.,.75,q)*smoothstep(.02,.2,q)*.34*shine_;
        }
      }
      // Seconds since the arms began to leave.
      float leaving=max(0.,(wind.z-.5)/8.-2.7);
      if(boom.x>0.){
        // The plates of a comb are a grating. The white line goes straight on and
        // on both sides of it stand the orders of the spectrum, violet next to it
        // and red outside, each wider and fainter than the one before.
        float orders=min(3.,floor(.5*(boom.y+1.))),b=abs(off2);
        // They stay by the way the light goes: under it there is less room, for
        // nothing falls steeper than the ray itself.
        float falls=lee<0.?-fan.x:fan.x+pi;
        float first=(off2*lee>0.?clamp(1.12-falls,.34,.8):.86)/(1.72*orders);
        // The arms grow out with the blow and then creep on.
        float grown=(wind.z-.5)/8.,front=1.4+7.2*grown+1.5*grown*grown;
        // Then each one's tail runs out after its front, every one at its own
        // pace, long and soft and drawn into streaks that go with it.
        float own=off2<0.?1.:2.;
        float tail=leaving*(1.3+1.05*leaving)*(.8+.4*fract(own*.618+.3));
        float streak=noise(vec2(a*34.,(r-2.6*tail)*.5))+.5*noise(vec2(a*90.,(r-3.4*tail)*.8));
        float long_=1.2+3.4*sat(leaving);
        float out_=smoothstep(front,front-3.6,r)*smoothstep(.7+tail,.7+tail+long_,r+long_*.55*(streak-.75)*sat(2.*leaving));
        float rays=.22+1.7*fine*fine*(.6+.8*noise(vec2(a*190.+own,r*.4-1.5*swift)))+.5*broad;
        vec3 parted=vec3(0.);
        // From the second on they lie over one another, and run together.
        for(int k=1;k<4;k++){
          float m=float(k),x=1.-(b-first*m)/(.72*first*m);
          if(m<=orders)parted+=1.2*jewel(x+.45*stray)*smoothstep(-.03,.25,x)*smoothstep(1.04,.75,x)/(.5+.5*m*m);
        }
        bloom+=parted*out_*exp(-.15*r)*boom.x*rays*1.3;
        // Every return of the passage sends one more front after them.
        float ahead=smoothstep(1.35,.7,b);
        for(int k=0;k<3;k++){
          float o=(r-(wind.z-2.4-1.6*float(k))*.62)/.22;
          if(float(k)<boom.z)bloom+=(.35+spectral(.5-.4*o))*bell(1.3*o)*boom.x*smoothstep(1.,2.,r)*exp(-.12*r)*.3*ahead;
        }
      }
      vec3 all=bloom+c+white*beam*ray.y*(wind.x>0.?1.+.3*wind.x:1.);
      all*=(1.-.6*ray.w);
      // Over the water there is little in the air to show it: a thin ray, and the
      // colors hang as a curtain of cold fire.
      float dry=smoothstep(-.002,.002,q.y-lineAt(q.x));
      if(dry>0.){
        float fold=noise(vec2(a*26.+.8*sin(r*.9-.4*swift),.25*swift))*noise(vec2(a*7.-.2*swift,r*.5));
        vec3 thin=bloom*.5+c*(.2+1.9*fold)*.6+white*beam*ray.y*.55;
        all=mix(all,thin,dry);
      }
      gl_FragColor=vec4(all,1.);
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
        // On wet skin the ray is a net of thin bright lines, not a patch.
        float net=pow(1.-abs(2.*noise(vec2(st.x*46.+.3*swift,y*15.-.25*swift))-1.),5.)*(.4+.9*noise(vec2(st.x*110.,y*34.+.4*swift)));
        float glint=.75*pow(sun,420.)+.5*net*pow(sun,34.);
        float in2=sat(dot(d,to.xy)),out2=sat(dot(d,vec2(cos(fan.x),sin(fan.x))));
        c+=ray.y*smoothstep(.5,1.2,ray.z)*(vec3(1.,.96,.9)*(glint+.13*pow(in2,5.)*edge));
        c+=splitAt(d*2.2,x)*pow(out2,2.)*(.25+edge)*.55;
      }else{
        float band=bell(s*11.)*smoothstep(.04,.16,y)*smoothstep(.82,.7,y);
        float r=36.*y;
        float plate=.45+.55*(.5+.5*cos(tau*r))/(.5+1.7*fwidth(r));
        c+=spectral(fract(1.1*y-.3*swift+.3*kind.x))*band*plate*(.35+1.1*sq(heard(int(floor(g*1.5)),1.2*y)));
        c+=.5*pow(sun,60.)*lamp;
      }
      c+=caught*(.15+1.2*edge+.5*vein+.5*canal);
      // Close under the surface the water behind it is bright: there the body is
      // seen by what it takes away.
      float lit_=smoothstep(1.45,.7,abs(surf.x));
      c*=1.-lit_*(.3+.25*nv);
      gl_FragColor=vec4(c*close*alpha*in_,(.05+.22*edge+lit_*(.26+.12*vein))*alpha*in_*close);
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
    vec3 q=oarAt(c0,down,side,out1,.012,swing,broad,.05*(.6+.4*sin(pi*k)));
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
    // Against the bright water under the surface they would glare.
    alpha*=1.-.4*smoothstep(1.45,.7,abs(surf.x));
    normal_=vec3(x,y,note);
    see(p);
  `,
    {
      code: animal + oarGLSL + 'varying vec3 normal_;',
      material: additive,
      order: 3,
      fragmentCode: clear.fragmentCode,
      fragment: /* glsl */ `
      ${oarFragment}
      float close=smoothstep(.3,1.,distance(at,cameraPosition));
      gl_FragColor=vec4(paint*tip*(.55+.7*hair)*ends*close*wet(),alpha*.75);
    `,
    },
  );
  strands(w, others, glass);
  script.build();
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
  const steep = 0.95 + 0.16 * d[8];
  u.lee.value = hand;
  let aside = 0;
  w.updates.push(() => {
    const t = w.time,
      v = w.movement.pose,
      k = still ? 0.3 : 1;
    const { struck, near, line, horizon, sky, out } = play;
    u.littles.value = play.littles;
    u.school.value = smooth(0, 1, play.school);
    // Another evening every time.
    u.dusk.value = skies[(hour + play.omen.value.z) % 3];
    const calm = 1 - sky;
    // Half in and half out it hangs upright.
    const half = smooth(1.6, 0.5, Math.abs(line)) * (1 - sky);
    const loose = calm * (1 - 0.8 * half);
    // While a row is written from its crown the animal swims aside to give it water.
    const words = w.inscription;
    const wanted = words.live || words.due ? clamp((words.push ?? 0) - 0.7, 0.55, 3) : 0;
    aside += clamp(wanted - aside, -0.02, 0.025);
    u.heroAt.value.set(
      hand * (0.95 * calm + 0.8 * sky + aside * calm) + 0.25 * k * Math.sin(0.23 * t),
      mix(0.55 + 0.16 * k * Math.sin(0.53 * t) + 0.12 * v[5], 0.05, half) * (1 - sky),
      0,
      mix(1.42 + 0.06 * v[4], 1.15, sky),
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
    // On the stroke it stays folded, the white line in the middle of the orders,
    // and parts again when they have gone.
    const held = play.tide.power * (1 - smooth(3.4, 5.4, play.tide.age));
    const spread = (1.02 + 0.08 * v[10]) * open * (1 - 0.97 * Math.max(play.tide.fold, smooth(0, 0.6, play.tide.wind), held));
    u.fan.value.set(hand > 0 ? -Math.PI + aim : -aim, spread, 0.95 * lit, 4.4);
    u.surf.value.set(line, horizon, sky, lit * smooth(0.2, 3, struck));
    const { wind, size, arms, rings, age } = play.tide;
    // A silence on its heels must not take the payoff back.
    // The arms go out of the picture, their trailing end last; only then off.
    const left = age < 6 ? (1 - smooth(5, 5.6, age)) * play.tide.power * (1 - play.tide.coming) : 0;
    const boom = smooth(0, 0.8, age) * left;
    u.wind.value.set(wind * size, boom, 8 * age + 0.5, play.tide.near);
    u.halo.value.set(play.tide.halo * size, play.tide.blown);
    u.boom.value.set(clamp(age / 0.95, 0, 1) * left * size, arms, rings, play.tide.coming * size);
    for (const o of [nave, iron]) o.visible = line < 1.25;
    under.visible = sky > 0 && line < 1.25;
    for (const o of [body, inside, oars, dust]) o.visible = line > -1.25;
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
    script();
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
    this.near = this.sky = this.out = this.school = 0;
    this.line = this.horizon = 1.5;
    this.still = still;
    this.littles = 0;
    this.omen = omens(w, {
      rest: 34,
      first: 27,
      rise: 4,
      hold: 14,
      fall: 4,
      // Not while a title is being written.
      ready: () => this.struck > 6 && this.near < 0.02 && !w.inscription?.live && !w.inscription?.due,
    });
    // What the sea makes of the coming moment.
    // The rings last a little longer than the waiting: the stroke blows them out.
    this.tide = { halo: 0, blown: 0, wind: 0, fold: 0, coming: 0, near: 0, size: 1, arms: 3, rings: 0, age: 9, power: 0 };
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
    if (f.until < horizon || tide.coming > tide.halo) {
      tide.halo += clamp(tide.coming - tide.halo, -1.4 * dt, 1.4 * dt);
      tide.blown = 0;
    } else {
      tide.halo = Math.max(0, tide.halo - 1.4 * dt);
      tide.blown += dt * (2 + 5 * tide.blown);
    }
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
    if (this.struck > 3) this.school = Math.min(1, this.school + dt / 3.5);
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
      this.sky = 0;
      this.out = Math.max(0, this.out - dt / 2);
      return;
    }
    // Down to the middle, a while half and half, up into the air, and back.
    const down = smooth(0, 4.2, age),
      up = smooth(8.6, 11.6, age),
      back = smooth(18, 21.8, age);
    const drift = 0.05 * Math.sin(0.8 * age);
    this.line = mix(mix(mix(1.5, 0.02 + drift, down), -1.5, up), 1.5, back);
    this.horizon = mix(mix(mix(1.5, 0.02 + drift, down), -0.62, up), 1.5, back);
    this.sky = up * (1 - smooth(18, 20.6, age));
    // The ray goes out on the way back; but a star needs it.
    const wanted = this.w.foresight.until < horizon + 1 || (this.tide.age < 6 && this.tide.power > 0);
    this.out = clamp(this.out + (age > 16 && age < 21 && !wanted ? dt : -dt) / 2, 0, 1);
    if (age > 20.5 && this.out >= 1) {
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

// A shoal swims round the animal, dark until the light finds its flanks; in the
// air it has wings.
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
    // The school parts round the great one, in the water and in the air.
    // Room is made as we see it, so that those in front flow round its outline.
    float deep=(8.45-p.z)/(8.45-heroAt.z),room=1.45*heroAt.w;
    vec3 from_=vec3(p.xy/deep-heroAt.xy-vec2(0.,.4*heroAt.w),(p.z-heroAt.z)*(p.z>heroAt.z?.12:1.));
    float near_=length(from_);
    if(near_<2.*room)p+=normalize(from_+vec3(0.,0.,.12*room))*(room+near_*near_/(4.*room)-near_)*vec3(deep,deep,1.);
    // Only those that will be birds leave the water. The others stay under the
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
    // A bird beats as a recorded dove does, slower, and sets its wings between
    // whiles. The body rises and sinks with the stroke.
    float glide=smoothstep(.45,.8,sin(.9*swift+id*1.7));
    vec3 beat_=beatOf(0,(.95+.45*dice.z)*swift+fract(id*.618));
    vec2 stroke=mix(beat_.xy,vec2(.12),glide);
    float big=(.17+.1*dice.w)*mix(1.,.8,bird);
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
    caught=splitAt(seen,lane)*smoothstep(.7,1.5,length(seen))*exp(-.05*length(seen));
    paint.z=bird;
    kind=vec2(id,stroke.x);
    lag=stroke.y;
    // They keep out of our face.
    alpha=smoothstep(2.4,3.4,p.z>0.?8.45-p.z:9.)*school;
  `,
    {
      order: 0,
      code: animal + 'uniform float school;' + road + BEATS_GLSL + 'varying float lag;',
      material: glass,
      fragmentCode: seen + 'varying float lag;',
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
        // A solid thing: a dark back, a flank like a mirror, a pale belly. What is
        // too small to see is left out.
        float near_=smoothstep(.2,.07,px),up=q.y/max(h,.1);
        vec2 cell=vec2(x*13.+.5*floor(q.y*9.),q.y*9.);
        float scale_=1.-.35*near_*smoothstep(.3,.5,length(fract(cell)-.5));
        float flank=smoothstep(.55,.0,up)*smoothstep(-1.15,-.5,up),shine=bell((up-.02)*3.4);
        vec3 lit=caught+.18*dot(caught,vec3(.4));
        vec3 c=lit*(.1+scale_*(.75*flank+1.5*shine*(.7+.3*sin(x*3.+kind.x+2.*swift))));
        c+=vec3(.006,.016,.036)+vec3(.02,.065,.12)*(.25+.75*day())*(.8*smoothstep(.1,.95,up)+.35*shine);
        float eye=length((q-vec2(.66,.1))*vec2(1.,.55));
        c*=1.-near_*body*(.9*smoothstep(.1+px,.1-px,eye)+.45*bell((x-.38+.25*q.y*q.y)*18.)*step(-.5,x));
        gl_FragColor=vec4(c*in_,in_)*alpha*wet();
      }else{
        // A bird, black against the light: a slim body and two long bent wings.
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
        vec3 c=vec3(.004,.005,.01)+dusk[2]*.06*(1.-body)*shade+(caught*.9+vec3(.02,.03,.055))*smoothstep(.1,.6,q.y+.4*span*shade);
        gl_FragColor=vec4(c*in_,in_)*alpha*(1.-wet());
      }
    `,
    },
  );
}
