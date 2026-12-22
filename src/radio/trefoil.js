import * as T from 'three';
import { studio, backdrop, batch, sheet, scatter } from './stage.js';
import { omens } from './dream.js';
import { uniform, shader, noCull } from '../world.js';
import { TAU, clamp, mix } from '../random.js';
import { Knot, samples } from './knot.js';
import { catLine, catGLSL, cats, joints } from './cat.js';

// A knot of enamel and gold over a dark polished floor. Now and then two gold
// slides run round it and pull it shut like a zip: the two strands were the
// halves of one Moebius band all the time. It may draw in to a plain ring
// and come out as another knot. Cats walk along it and never reach the end.
const ground = -3.12;
const smooth = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));

const hall = /* glsl */ `
  uniform highp sampler2D bandMap;
  uniform float glass;
  uniform vec4 zip,omen;
  const float GROUND=${ground.toFixed(2)};
  vec4 cell(int i,int row){return texelFetch(bandMap,ivec2(i&${samples - 1},row),0);}
  vec4 along(float u,int row){
    float s=fract(u)*${samples}.;
    int i=int(s);
    return mix(cell(i,row),cell(i+1,row),s-float(i));
  }
  // Twelve tall lamps stand behind the knot and twelve in front, one to a
  // voice. The same lamps light the wall, the floor and every reflection.
  vec3 room(vec3 d,float soft){
    float up=d.y;
    float back=.5-.5*d.z/(length(d.xz)+.001);
    vec3 c=dye[1]*mix(.02,.15,back)*exp(-3.2*abs(up+.02))+vec3(.002,.0025,.006);
    c+=mix(dye[2],dye[0],.5+.5*d.x)*.075*back*back*exp(-7.*abs(up+.03));
    float a=atan(d.x,-d.z)/tau*36.;
    int n=int(floor(a+.5)+36.)%12;
    float q=abs(fract(a+.5)-.5),r=length(d.xz)+.001;
    // Each lamp is as tall as its voice is loud, like the pipes of an organ.
    float loud=.6*lightBand(n)+.55*beat(n);
    float tall=.05+.2*loud+.02*sin(float(n)*2.4);
    float lamp=smoothstep(.05+soft,.034-.2*min(soft,.1),q)*(.035/(.035+soft));
    lamp*=smoothstep(-.02-soft,.0+soft,up)*smoothstep(tall+.003+soft,tall-.003-soft,up)*smoothstep(.1,.3,r);
    vec3 tint=mix(ramp(float(n)/11.),vec3(1.,.86,.7),.3);
    c+=mix(tint,vec3(1.,.96,.9),.5*bell(q*38.))*lamp*(.5+2.6*loud)*(.75+.5*bell(q*30.));
    c+=tint*.05*(.4+loud)*exp(-9.*q)*smoothstep(tall+.2,tall-.2,up)*smoothstep(-.1,.0,up)*back;
    // A ring of light hangs overhead.
    c+=vec3(1.,.93,.84)*(2.1+1.1*lightLevel.x)*bell((acos(clamp(up,-1.,1.))-.5)*(9.-24.*min(soft,.2)))*(1.-1.6*min(soft,.3));
    return c;
  }
  const vec3 keyWay=vec3(-.36,.84,.4);
  // The strands shade each other and themselves.
  vec2 shelter(vec3 p,vec3 n){
    float dim=0.,dark=0.;
    for(int i=0;i<40;i++){
      vec4 k=cell(i*${(samples / 40) | 0}+3,0);
      vec3 d=k.xyz-p;
      float l2=dot(d,d)+.02,r2=k.w*k.w*.8+.012;
      dim+=r2*max(0.,dot(d,n))/(l2*sqrt(l2))*smoothstep(.1,.5,l2);
      float t=dot(d,keyWay);
      float miss=l2-t*t;
      dark=max(dark,smoothstep(.2,.8,t)*exp(-miss/(r2*2.+.05*t)));
    }
    return vec2(exp(-1.5*dim),1.-.66*dark);
  }
  vec3 gold(vec3 n,vec3 v,vec2 open,float rough){
    vec3 r=reflect(-v,n);
    vec3 base=vec3(1.,.66,.28);
    vec3 c=base*(room(r,rough)*(.3+.7*open.x)+.09*open.x);
    c+=base*vec3(1.,.9,.7)*1.6*open.y*pow(sat(dot(n,normalize(v+keyWay))),60.);
    return c+base*.22*sat(dot(n,keyWay))*open.y;
  }
  // The floor is a mirror: everything on it is drawn once more, upside down.
  // Shade it from where the real one is seen.
  vec3 eyeFor(inout vec3 p){
    vec3 e=cameraPosition;
    if(glass>.5){p.y=2.*GROUND-p.y;e.y=2.*GROUND-e.y;}
    return normalize(e-p);
  }
`;

export function trefoil(models, seed) {
  const w = studio(models, seed, 'trefoil', { bloom: 0.12, exposure: 0.98 });
  const u = w.uniforms;
  w.palette(
    [0x08b8a4, 0x23126e, 0xf0435c],
    [0xd8203c, 0x3a1590, 0xffb03a],
    [0x2fb56a, 0x07407c, 0xf0436a],
    [0x3a5cf0, 0x3a0a5e, 0xffa81e],
  );
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const knot = new Knot();
  const map = new T.DataTexture(knot.data, samples, 3, T.RGBAFormat, T.FloatType);
  w.dispose = () => map.dispose();
  omens(w, { rest: 40, first: 15, rise: 2.6, hold: 9.4, fall: 2.8 });
  const trait = w.sample(0),
    cut = w.sample(2);
  Object.assign(u, {
    bandMap: uniform(map),
    glass: uniform(0),
    zip: uniform(new T.Vector4()),
    pace: uniform(0),
    toy: uniform(new T.Vector4()),
    engraving: uniform(
      new T.Vector4(
        2 + Math.floor(1.99 * clamp(0.5 + 0.5 * cut[0])),
        0.5 + 0.35 * cut[1],
        0.5 + 0.5 * cut[2],
        cut[3],
      ),
    ),
  });
  const line = conductor(w, knot, map, trait, still);

  backdrop(
    w,
    hall +
      /* glsl */ `
    vec3 sky(vec3 ray,vec2 xy){
      // Below the horizon the floor goes on, and it is a mirror.
      vec3 c=room(vec3(ray.x,abs(ray.y),ray.z),.004)*(ray.y<0.?.8:1.);
      float y=ray.y;
      // The wall has a slow grain, like silk with light on it.
      vec4 silk=fieldAt(neuralB,field2,8,vec2(ray.x*5.+.05*swift,y*3.)+salt);
      return c*(1.+.16*silk.x)+dye[0]*.012*sq(sat(.5+.5*silk.y))*bell(1.6*(y-.2));
    }
  `,
  );

  // Everything that has a reflection is drawn by the same programs twice.
  const twice = (mesh) => {
    const { vertexShader, fragmentShader, side } = mesh.material;
    const other = shader({ ...u, glass: uniform(1) }, vertexShader, fragmentShader, {
      side,
      forceSinglePass: true,
    });
    w.scene.add(noCull(mesh.geometry, other, mesh.renderOrder - 20));
  };
  const vary = 'varying vec3 face;varying vec4 lie;varying vec2 open;';
  const drop = 'if(glass>.5)p.y=2.*GROUND-p.y;';

  // The two faces. Coloured glass over metal that a rose engine has cut.
  twice(
    sheet(
      w,
      2,
      samples,
      10,
      /* glsl */ `
      int i=int(st.x*${samples}.+.5);
      float side=1.-2.*id,x=2.*st.y-1.;
      vec4 c=cell(i,0),e=cell(i,1),n=cell(i,2);
      float thick=.05*smoothstep(.02,.2,c.w);
      p=c.xyz+e.xyz*x*c.w+n.xyz*side*thick*(1.-.55*x*x);
      face=normalize(n.xyz*side+e.xyz*x*thick*1.1/max(c.w,.05));
      lie=vec4(st.x,x,c.w,side);
      open=shelter(p,face);
      ${drop}
    `,
      {
        code: hall + vary,
        fragmentCode: hall + vary + 'uniform vec4 engraving;',
        fragment: /* glsl */ `
      vec3 pos=at;
      vec3 v=eyeFor(pos);
      vec3 n=normalize(face);
      int k=int(lie.x*${samples}.);
      vec3 across=normalize(along(lie.x,1).xyz);
      vec3 onward=normalize(cross(n,across))*lie.w;
      float s=lie.x*24.,x=lie.y*lie.w;
      // Rose engine: fine waves, each a little later than the last.
      float lobes=12.*engraving.x;
      float wave=engraving.y*.5*sin(s*lobes*tau/24.*3.+(lie.w>0.?0.:pi*x));
      float ray=(x*(5.+4.*engraving.z)+wave)*tau*1.6;
      float fine=fwidth(ray);
      float cutIn=cos(ray)*smoothstep(2.4,.6,fine);
      float second=cos((s*18.+1.6*sin(x*5.))*tau)*smoothstep(1.6,.4,fwidth(s*18.*tau));
      vec3 metal=normalize(n+across*cutIn*.36+onward*second*.17);
      // Colour: the front keeps the first pigment, the back the third.
      vec4 cloud=fieldAt(neuralA,field1,16,vec2(s*.9,x*1.3)+salt+.1*swift);
      vec4 vein=fieldAt(neuralA,field3,8,vec2(s*1.7-.06*swift,x*.8));
      vec3 deep=lie.w>0.?mix(dye[0],dye[1],.24+.2*cloud.x):mix(dye[2],dye[1],.12+.2*cloud.x);
      deep=mix(deep,lie.w>0.?dye[2]:dye[0],.1*sat(vein.x));
      float nv=sat(dot(n,v));
      vec3 through=pow(deep+.02,vec3(.75+.55/(.35+nv)));
      vec3 c=through*(room(reflect(-v,metal),.09)*1.5+(.16+1.15*sat(dot(metal,keyWay))*open.y))*mix(.2,1.,open.x);
      c+=through*pow(sat(dot(metal,normalize(v+keyWay))),26.)*2.2*open.y;
      // The notes run along under the enamel, one ring of light to a beat.
      float lane=fract(lie.x*6.-.11*swift);
      int note=int(mod(floor(lie.x*96.),12.));
      float run=exp(-7.*lane)*smoothstep(0.,.02,lane);
      c+=deep*(run*(.5+2.4*punch.x)+.9*sq(beat(note))*(.5+.5*cutIn))*(.35+.65*open.x);
      // Inlay: a gold line inside each edge, and a stud for every note that
      // brightens when the note is heard.
      float px=fwidth(x)*1.2;
      float rule=smoothstep(.012+px,.006,abs(abs(x)-.84));
      float unit=lie.x*96.,h=(fract(unit)-.5)*.247;
      vec2 q=vec2(h,(abs(x)-.62)*lie.z);
      float stud=smoothstep(.034+px*lie.z,.026,abs(q.x)+abs(q.y));
      float inlay=max(rule,stud)*smoothstep(.1,.3,lie.z);
      c=mix(c,gold(n,v,open,.05),inlay);
      c+=mix(dye[2],vec3(1.,.8,.5),.6)*stud*(3.*sq(beat(note))+.6*pluck[note]);
      // Clear coat.
      float coat=.045+.75*pow(1.-nv,5.);
      c+=room(reflect(-v,n),.004)*coat*(.35+.65*open.x);
      c+=vec3(1.,.95,.88)*open.y*pow(sat(dot(n,normalize(v+keyWay))),420.)*1.6;
      gl_FragColor=vec4(c,1.);
    `,
      },
    ),
  );
  // The edges, and the ring that is left when the band draws in.
  twice(
    sheet(
      w,
      2,
      samples,
      12,
      /* glsl */ `
      int i=int(st.x*${samples}.+.5);
      vec4 c=cell(i,0),e=cell(i,1),n=cell(i,2);
      float a=st.y*tau,side=1.-2.*id;
      vec3 out3=e.xyz*side*cos(a)+n.xyz*sin(a);
      // The seam opens under a slide that is wider than the edge.
      float slide=smoothstep(.001,.12,n.w)*smoothstep(.75,.3,n.w)*(1.-omen.x)*zip.x;
      p=c.xyz+e.xyz*side*c.w+out3*(e.w*(1.+1.3*slide));
      face=out3;
      lie=vec4(st.x,side,slide,0.);
      open=shelter(p,out3);
      ${drop}
    `,
      {
        code: hall + vary,
        fragmentCode: hall + vary,
        fragment: /* glsl */ `
      vec3 pos=at;
      vec3 v=eyeFor(pos),n=normalize(face);
      vec3 c=gold(n,v,open,.06+.12*fwidth(n.x+n.y));
      float run=exp(-60.*abs(fract(lie.x*3.-.07*swift)-.5));
      c+=vec3(1.,.72,.36)*(run*(.5+2.5*punch.w)+lie.z*(.2+.6*punch.x));
      gl_FragColor=vec4(c,1.);
    `,
      },
    ),
  );
  // The walkers.
  twice(
    sheet(w, cats * joints, 9, 14, catGLSL.vertex + drop, {
      code: hall + vary + catGLSL.code,
      fragmentCode: hall + vary,
      fragment: catGLSL.fragment,
    }),
  );
  floor(w, vary);
  // Gold dust: it hangs in the lamp light, and flies off the slides.
  scatter(
    w,
    900,
    /* glsl */ `
    float free=step(260.,id);
    float life=fract(id*.61803+(.02+.03*fract(id*.37))*swift);
    p=vec3(9.*A.x+.8*sin(swift*.2+id),mix(GROUND+.2,4.4,life)+.3*B.x,4.*A.y-1.);
    size=.012+.012*sq(C.x);
    alpha=.35*falloff(life)*(.5+.8*lightBand(idx));
    paint=mix(vec3(1.,.8,.5),ramp(fract(id*.17)),.4);
    if(free<.5){
      float hand=mod(id,2.)*2.-1.,age=fract(id*.7548+1.4*clock);
      float where=zip.z+hand*(zip.y-.05*age)*.25+.5*mod(floor(id*.5),2.);
      vec4 c=along(where,0);
      p=c.xyz+1.1*age*(E.xyz*.6+vec3(0.,.2-1.2*age,0.));
      size=.02*(1.-age)+.006;
      alpha=zip.x*(1.-age)*1.4*step(.02,zip.y)*step(zip.y,.98);
      paint=vec3(1.,.7,.35)*1.6;
    }
  `,
    { code: hall },
  );
  pearl(w, vary, twice);
  whiskers(w, vary, twice);

  w.updates.push(() => {
    const t = w.time,
      v = w.movement.pose;
    const a = 0.34 * Math.sin(0.11 * t + v[4]) + 0.1 * v[5];
    const close = 9.35 + 0.35 * v[6] - 0.75 * line.near();
    w.view(
      [close * Math.sin(a), 1.15 + 0.5 * v[7] + 0.35 * Math.sin(0.13 * t), close * Math.cos(a)],
      [0.12 * v[8], -0.34, 0],
      42,
      1.2,
    );
  });
  w.hero = () => ({ at: [0, 0, 0], radius: 2.75, turn: line.turn() });
  return w;
}

// Black lacquer: it reflects more the flatter one looks at it, and takes the
// soft shadow of the knot.
function floor(w, vary) {
  sheet(
    w,
    1,
    90,
    60,
    /* glsl */ `
    p=vec3((st.x-.5)*150.,GROUND,8.-95.*st.y*st.y);
    // Finer in the middle, where the shadow is.
    p.x*=.12+.88*sq(2.*st.x-1.);
    float dark=0.;
    for(int i=0;i<64;i++){
      vec4 k=cell(i*8,0);
      vec3 d=k.xyz-p;
      vec2 off=d.xz-keyWay.xz/keyWay.y*d.y;
      float r2=.05+k.w*k.w*.35+.012*d.y;
      dark+=.3*k.w*exp(-dot(off,off)/r2);
    }
    open=vec2(1.-exp(-1.7*dark),0.);
  `,
    {
      order: -10,
      code: hall + vary,
      fragmentCode: hall + vary,
      material: { transparent: true, depthWrite: true },
      fragment: /* glsl */ `
    vec3 v=normalize(cameraPosition-at);
    vec3 d=reflect(-v,vec3(0.,1.,0.));
    float edge=pow(1.-sat(v.y),3.);
    vec4 grain=fieldAt(neuralB,field2,8,at.xz*vec2(.5,.9)+salt);
    float mirror=.2+.62*edge;
    float r=length(at.xz-vec2(1.2,-1.2));
    vec3 pool=mix(dye[1],dye[0],.25)*.13+vec3(.02);
    vec3 c=pool*exp(-.045*r*r)*(1.-.85*open.x)*(1.+.2*grain.x);
    c+=dye[0]*.05*punch.x*bell(2.2*(r-1.-6.*fract(.5*clock)))*exp(-.1*r);
    vec3 far=room(d,.03)*mirror;
    float haze=1.-exp(-sq(length(at-cameraPosition)/42.));
    // What is drawn below shows through by as much as the lacquer reflects.
    vec3 glow=c+far*.35;
    gl_FragColor=vec4(mix(glow,room(normalize(-v*vec3(1.,-1.,1.)),.012)*.8,haze),mix(1.-mirror,1.,haze));
  `,
    },
  );
}

// What the big cat plays with.
function pearl(w, vary, twice) {
  twice(
    batch(
      w,
      new T.SphereGeometry(1, 28, 20),
      3,
      /* glsl */ `
    float r=id<.5?.2:.17*smoothstep(.6,1.,omen.x);
    vec4 c=toy;
    if(id>.5){
      // The eyes, which follow the pearl and blink.
      c=vec4(eyes[int(id)-1],1.);
      p.y*=mix(.08,1.,smoothstep(.0,.05,abs(fract(.21*clock)-.5)));
    }
    face=normal;
    lie=vec4(id,p);
    p=c.xyz+p*r*smoothstep(.25,.8,omen.x);
    open=vec2(1.);
    if(glass>.5)p.y=2.*GROUND-p.y;
    if(omen.x<=0.)p=vec3(0.,-99.,0.);
  `,
      {
        code: hall + vary + 'uniform vec4 toy;uniform vec3 eyes[2];',
        fragmentCode: hall + vary + 'uniform vec4 toy;uniform vec3 eyes[2];',
        fragment: /* glsl */ `
    vec3 pos=at;
    vec3 v=eyeFor(pos),n=normalize(face);
    vec3 c;
    if(lie.x<.5){
      float nv=sat(dot(n,v));
      c=mix(vec3(.9,.84,.78),ramp(.5+.5*sin(5.*nv)),.25)*(.35+.6*sat(dot(n,keyWay)))+room(reflect(-v,n),.02)*.55;
      c+=vec3(1.,.7,.4)*toy.w;
    }else{
      vec2 look=normalize(toy.xy-eyes[int(lie.x+.5)-1].xy+1e-4)*.3;
      vec2 q=lie.yz-look*.8;
      float slit=length(q*vec2(2.6+2.*punch.x,1.1));
      c=mix(vec3(.01),mix(vec3(1.,.62,.08),dye[0],.3)*1.5,smoothstep(.42,.5,slit));
      c+=room(reflect(-v,n),.02)*.5;
    }
    gl_FragColor=vec4(c,1.);
  `,
      },
    ),
  );
}

// Whiskers of gold wire, and a nose. They belong to the face, so they tilt.
function whiskers(w, vary, twice) {
  twice(
    sheet(
      w,
      7,
      16,
      8,
      /* glsl */ `
    vec3 mid=mix(eyes[0],eyes[1],.5),ax=normalize(eyes[1]-eyes[0]),ay=vec3(-ax.y,ax.x,0.);
    float s=mod(id,2.)*2.-1.,k=floor(id*.5)-1.,t=st.x,a=st.y*tau;
    vec3 c=mid-ay*.34+ax*s*(.16+.62*t)+ay*(k*(.05+.24*t)-.16*t*t+.03*sin(2.*swift+k+s)*t);
    vec3 b=normalize(ay-ax*s*.3);
    face=cos(a)*b+sin(a)*vec3(0.,0.,1.);
    p=c+face*.013*(1.-.8*t);
    if(id>5.5){
      float r=sqrt(max(0.,1.-sq(2.*t-1.)));
      p=mid-ay*.27+ax*(2.*t-1.)*.085+face*r*.055;
    }
    p=mix(vec3(0.,-99.,0.),p,step(.55,omen.x));
    lie=vec4(id,t,0.,0.);
    open=vec2(1.);
    if(glass>.5)p.y=2.*GROUND-p.y;
  `,
      {
        code: hall + vary + 'uniform vec3 eyes[2];',
        fragmentCode: hall + vary,
        fragment: /* glsl */ `
    vec3 pos=at;
    vec3 v=eyeFor(pos),n=normalize(face);
    vec3 c=lie.x>5.5?mix(dye[2],vec3(1.,.4,.4),.4)*(.4+.6*sat(n.y))+room(reflect(-v,n),.03)*.4:gold(n,v,open,.1)+vec3(.2,.13,.05);
    gl_FragColor=vec4(c*smoothstep(.55,.85,omen.x),1.);
  `,
      },
    ),
  );
}

// Decides what the line does, thirty times a second, from the music.
function conductor(w, knot, map, trait, still) {
  const u = w.uniforms;
  const { rng } = w;
  u.eyes = uniform([new T.Vector3(), new T.Vector3()]);
  const plan = [3, rng() < 0.5 ? 5 : 1, 3, 3, rng() < 0.5 ? 1 : 5];
  let act = 0,
    age = 0,
    bed = 0,
    half = 3,
    chapter = 0;
  // open, wire, spin about the ring, breath, how far the cats have walked, act age
  const now = new Float64Array(8),
    last = new Float64Array(8);
  now[0] = last[0] = 1;
  const pace = still ? 0.5 : 1;
  let from = TAU * rng();
  // knot, closing, band, to wire, from wire, opening
  const lengths = [13.5, 4.2, 5.2, 1.7, 1.9, 4.6];
  w.simulations.push((dt) => {
    last.set(now);
    const { punch } = w.meter.response;
    const hit = 0.5 * punch[0] + 0.3 * punch[3] + 0.2 * punch[1];
    const omen = u.omen.value;
    const peak = hit - bed > 0.13;
    bed += (hit - bed) * -Math.expm1(-dt * 1.3);
    // The great cat needs the knot open. Everything else waits for it.
    if (omen.x > 0) {
      if (act === 1) act = 5;
      if (act !== 0 && act !== 5) act = 5;
    }
    const resting = act === 0 || act === 2;
    if (omen.x <= 0 || act === 5) age += dt * (resting ? 1 : pace);
    const long = lengths[act] * (chapter === 0 && act === 0 ? 0.62 : 1);
    if (age > long * (resting ? 1.35 : 1) || (resting && peak && age > 0.75 * long)) {
      age = 0;
      if (act === 0) act = 1;
      else if (act === 1) act = 2;
      else if (act === 2) {
        chapter++;
        act = plan[chapter % plan.length] === half ? 5 : 3;
      } else if (act === 3) {
        half = plan[chapter % plan.length];
        act = 4;
      } else if (act === 4) act = 5;
      else {
        act = 0;
        from = TAU * rng();
      }
    }
    const f = clamp(age / lengths[act]);
    now[0] = act === 0 ? 1 : act === 1 ? 1 - f : act === 5 ? Math.max(f, now[0]) : 0;
    now[1] = act === 3 ? smooth(f) : act === 4 ? 1 - smooth(f) : 0;
    const change = omen.x > 0 ? clamp(1 - Math.abs(omen.x - 0.5) * 2.4) : 0;
    now[1] = Math.max(now[1], smooth(change * 1.7));
    now[2] += dt * (0.1 + 0.32 * punch[0] + (act === 3 || act === 4 ? 1.7 * now[1] : 0)) * pace;
    now[3] += (0.55 * punch[0] - now[3]) * -Math.expm1(-dt * 9);
    now[4] += dt * (0.16 + 0.22 * w.meter.drive + 0.18 * punch[0]) * pace;
    now[5] = act === 1 || act === 5 ? Math.sin(Math.PI * f) ** 0.4 : 0;
    now[6] += dt * (0.13 + 0.12 * w.meter.drive) * pace;
    now[7] += (smooth(act === 0 || act === 5 ? 0 : 1) - now[7]) * -Math.expm1(-dt * 0.8);
  });
  const figure = new Float32Array(samples * 3);
  // The cat is bent out of a strip on edge, seen a little from the side.
  figure.across = () => [0.42, 0.24, 0.87];
  const start = TAU * rng();
  let turned = 0;
  w.updates.push((t, fraction) => {
    const k = (i) => mix(last[i], now[i], fraction);
    const omen = u.omen.value;
    const m = w.movement;
    const swing = k(6);
    turned = swing;
    // The knot tumbles slowly: it leans, and the lean goes round.
    const lean = 0.5 + 0.2 * trait[4] + 0.16 * Math.sin(0.7 * swing),
      way = 1.1 * swing + start;
    const [ca, sa, cb, sb, cc, sc] = [
      Math.cos(way),
      Math.sin(way),
      Math.cos(lean),
      Math.sin(lean),
      Math.cos(-0.6 * way),
      Math.sin(-0.6 * way),
    ];
    const turn = (x, y, z) => {
      const p = ca * x + sa * y,
        q = -sa * x + ca * y;
      const r = cb * q - sb * z,
        s = sb * q + cb * z;
      return [cc * p - sc * r, sc * p + cc * r, s];
    };
    let blend = 0;
    if (omen.x > 0) {
      catLine(figure, omen, w.meter.response.punch, u);
      blend = smooth((omen.x - 0.3) / 0.42);
    }
    knot.build({
      half,
      open: k(0),
      wire: k(1),
      from,
      spin: k(2),
      swell: 0.1 * k(3) + 0.05 * m.pose[9],
      breath: [0.07 * m.pose[8], 0.06 * m.response.wash[1], 0.05 * m.pose[10]],
      roll: 0.95 + 0.3 * trait[6],
      figure,
      blend,
      turn,
    });
    map.needsUpdate = true;
    u.pace.value = k(4);
    const seam = k(0);
    u.zip.value.set(k(5), seam, (from / TAU) * 0.5, k(1));
  });
  return { near: () => mix(last[7], now[7], 0.5), turn: () => 0.21 * turned };
}
