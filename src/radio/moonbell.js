import * as T from 'three';
import { studio, sheet, scatter, additive } from './stage.js';
import { uniform } from '../world.js';
import { mix, smooth } from '../random.js';
import { water, normals } from './ocean.js';
import { omens } from './dream.js';
import { rowsOf } from './subject.js';
import { gradual } from '../gradual.js';
import { Dancer, figure, maiden } from './moonbell-dancer.js';

// One moon jelly. Its bell is a gown, and a dancer rises out of its crown and
// waltzes. Then the outer veil of the gown closes round her into a globe, the
// moon, and she dances in it through all its phases, until it opens as a jelly. On a rare night all the other
// jellies come and dance in a ring around her.
const plan = [
  ['jelly', 6],
  ['gown', 21],
  ['moon', 12],
];
function acts(w) {
  const u = w.uniforms;
  omens(w, { rest: 40, first: 17, rise: 4, hold: 13, fall: 4.5 });
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const dancer = new Dancer(w.design[8] < 0 ? -1 : 1);
  Object.assign(u, {
    form: uniform(new T.Vector4(0, 0, 0, 9)),
    whirl: uniform(new T.Vector4()),
    phase: uniform(0),
    joints: uniform(dancer.points),
    carriage: uniform(new T.Vector2()),
  });
  const now = { gown: 0, moon: 0, corps: 0, flare: 0, twist: 0, beat: 9, sky: 0 };
  const last = { ...now };
  const play = { act: 0, age: 0 };
  const toward = (key, goal, rate) => {
    now[key] += Math.max(-rate, Math.min(rate, goal - now[key]));
  };
  w.simulations.push((dt, air) => {
    Object.assign(last, now);
    play.age += dt;
    now.beat = air.justBeat && now.beat > 0.5 ? 0 : now.beat + dt;
    if (!now.beat) last.beat = 0;
    const { x: rare, y: since } = u.omen.value;
    const called = since >= 0;
    let [act, least] = plan[play.act];
    // The ring needs somebody in the middle.
    if (called && act !== 'gown') {
      play.act = 1;
      play.age = 0;
      act = 'gown';
    }
    if (!called && (play.age > least + 3 || (play.age > least && air.justBeat))) {
      play.act = (play.act + 1) % plan.length;
      play.age = 0;
      [act] = plan[play.act];
      if (act === 'gown') dancer.begin();
    }
    const pace = dt / (still ? 6 : 3.8);
    toward('gown', act === 'jelly' ? 0 : 1, pace);
    toward('moon', act === 'moon' ? 1 : 0, pace * 0.8);
    now.corps = rare;
    now.sky = act === 'moon' || now.moon > 0 ? now.sky + dt : 0;
    dancer.step(dt, air.justBeat, air.level, still);
    const flying = Math.max(dancer.lift, smooth(0.5, 4.4, Math.abs(dancer.rate)));
    now.flare += (flying - now.flare) * -Math.expm1(-dt * 3.2);
    now.twist += (0.17 * dancer.rate - now.twist) * -Math.expm1(-dt * 2.6);
  });
  return {
    show(fraction) {
      const at = (key) => mix(last[key], now[key], fraction);
      const ease = (x) => smooth(0, 1, x);
      u.form.value.set(ease(at('gown')), ease(at('moon')), ease(at('corps')), at('beat'));
      const angle = dancer.pose(fraction);
      u.whirl.value.set(angle, at('flare'), at('twist'), 0);
      u.carriage.value.set(
        dancer.now[36],
        0.16 * Math.sin(0.9 * w.time) + 0.1 * dancer.now[0] + 0.1 * dancer.now[9],
      );
      u.phase.value = at('sky');
    },
  };
}

const moonGLSL = /* glsl */ `
varying vec2 silk;
varying vec3 globe_;
uniform float phase;
// Gray seas, bright craters with rays, and a shadow that goes over it all.
vec3 moonlight(vec3 q,vec3 n,vec3 v){
  // We look at the far wall of the globe, as if it were the near side of a moon.
  n=normalize(vec3(q.xy,abs(q.z)));
  vec3 m=n;
  m.xz=turn(.05*phase)*m.xz;
  vec2 p=m.xy*2.1+m.z*vec2(.7,-.4);
  float seas=smoothstep(.45,.56,fbm(p*1.15+3.1)+.14*fbm(p*6.));
  float grain=fbm(p*17.)-.5;
  float light=1.05-.68*seas+.3*grain;
  float relief=0.;
  for(int i=0;i<16;i++){
    float k=float(i),z=1.-2.*(k+.5)/16.,s=sqrt(1.-z*z),t=2.39996*k+1.3;
    vec3 c=vec3(s*cos(t),z,s*sin(t));
    float size=.05+.13*pow(fract(k*.618),3.);
    float d=length(m-c)/size;
    if(d<5.){
      float a=atan(dot(m-c,normalize(cross(c,vec3(.1,1.,.2)))),m.y-c.y);
      light+=.26*bell(3.*(d-1.))-.16*smoothstep(1.,.6,d);
      light+=.16*step(.12,size)*smoothstep(5.,1.,d)*smoothstep(.9,1.5,d)*pow(.5+.5*sin(11.*a+k),4.);
      relief+=(d-1.)*bell(2.4*(d-1.))*.4;
    }
  }
  // From a thin crescent to the full moon and on to the other side.
  float turned=mix(-2.75,1.9,smoothstep(0.,15.,phase));
  vec3 sun=normalize(vec3(sin(turned),.22,cos(turned)));
  float day=smoothstep(-.06,.3,dot(n,sun)+relief*.12+.07*grain);
  vec3 c=mix(vec3(1.,.95,.84),vec3(.8,.9,1.),seas)*light*day*(.82+.18*lightLevel.x);
  float rim=pow(1.-n.z,3.);
  return c*.5+dye[0]*.012*(1.-day)+dye[1]*rim*(.1+.3*day);
}
`;

export const moonbell = gradual(function* (models, seed) {
  const w = studio(models, seed, 'moonbell', { bloom: 0.133, exposure: 0.91 });
  w.palette([0x3067ef, 0x36f7e7, 0xff9977], [0x6043f8, 0x33ffe1, 0xff9d56], [0x1d76f7, 0xec98ff, 0xff5c7e]);
  water(w, true, true);
  const u = w.uniforms;
  const scene = acts(w);
  const parts = yield* maiden();
  yield;

  // A macro view through the bell. The four horseshoes and the radial
  // canals are beneath the glass, with their own parallax and refraction.
  const bellPose = /* glsl */ `
    uniform vec4 form,whirl; // gown, moon, corps, seconds since a beat / angle, flare, twist
    float gown,moon,petticoat;
    float flex,breath,size,seat;
    mat2 pitchBell,spinBell,swingBell;
    vec3 center;
    bool maid=false; // what stays with the dancer when the globe closes round her
    void animal(int n){
      readFields(24+n*61);
      float i=float(n);
      seat=.381*i;
      breath=1.71*swift+.55*sin(.68*swift+2.3*A.y)+i*4.117;
      flex=.5+.5*cos(breath+.34*sin(breath));
      size=2.33+.29*movement.y+.16*A.w;
      center=vec3(.87*sin(swift*.29)+.73*lens.x,.43+.29*cos(.54*swift)+.16*sin(breath),.37*C.z);
      gown=form.x;moon=form.y;petticoat=0.;
      float slope=.66+.42*sin(.23*swift+1.2*B.y)+.29*movement.x+.14*wash.y;
      if(n>0){
        size=(.71+.47*B.w+.55*fract(.186*i));
        float a=i*2.39+.24*A.x;
        center=vec3(cos(a)*9.74,sin(.67*a+.121*swift)*6.1,-6.-i*1.55)+1.24*F.xyz;
        slope+=1.36*D.y;
        // The others stay away from the moon. Once in a while they come as well,
        // and dance in a ring around her.
        gown=form.z;moon=0.;
        float round_=tau*(i-1.)/6.+.32*whirl.x;
        size*=1.-.45*form.y;
        center=mix(center,vec3(4.3*sin(round_),-.35+.5*cos(round_)+.12*sin(2.*whirl.x+i),2.8*cos(round_)-3.3),gown);
        size=mix(size,1.2,gown);
      }else{
        center=mix(center,vec3(.35*sin(.31*swift),.62+.16*sin(.62*swift),0.),gown);
        center=mix(center,vec3(.3*sin(.2*swift),.25+.1*sin(.5*swift),0.),moon);
        size=mix(mix(size,1.98,gown),2.25,moon);
        if(maid&&moon>0.){
          size=mix(1.98,1.36,moon);
          center=mix(vec3(.35*sin(.31*swift),.62+.16*sin(.62*swift),0.),center+vec3(0.,.3,.1),moon);
          moon=0.;
        }
      }
      slope=mix(mix(slope,.5*pi-.05*sin(1.3*swift),gown),.35,moon);
      pitchBell=turn(-slope);
      swingBell=turn(.05*gown*sin(.8*swift+i));
      spinBell=turn(mix(swift*.153+.65*lens.w+.7*C.y,.05*swift,moon)*(1.-gown)+whirl.x*gown);
    }
    // The rim rolls up on one side of a scallop and down on the
    // other. The trailing filaments sample the same deformed edge.
    float foldPhase(float a){
      return 8.*a+.48*breath+.83*strain().z;
    }
    float edgeR(float a){
      return 1.+.031*sin(foldPhase(a))+.014*cos(16.*a+breath)+.009*sin(37.*a-.87*swift);
    }
    float span(float q){return 1.-q*q*(.131*flex+.062*punch.x+.029*C.x);}
    vec3 shell(float a,float u){
      float r=sin(u*1.68)*span(u)*mix(1.,edgeR(a),u*u);
      // Dish in from crown to scalloped rim. Threads sample this same
      // shell at their roots, so a strong bass line cannot pull them off.
      vec4 squeeze=excitationAt(0.,u*.59);
      float drawIn=.124*shareOf(squeeze,seat)+.054*squeeze.r;
      r*=1.-drawIn*u;
      float z=(.48+.164*flex+.08*punch.x+drawIn)*cos(1.68*u);
      z+=.046*u*u*sin(foldPhase(a)-.05*breath)+.021*sin(5.*a+swift)*u;
      vec3 bell=vec3(r*cos(a),r*sin(a),z);
      if(gown<=0.&&moon<=0.)return bell;
      // The gown falls from the waist in folds. In a turn it flies out, and its
      // hem comes after.
      float full=mix(.8,1.13,whirl.y),long_=mix(1.02,.56,whirl.y);
      full*=1.+.05*(1.-flex)-.2*petticoat*(1.-.3*u);
      float at0=a-whirl.z*u*u;
      float pleat=sin(9.*at0+1.3*sin(3.*at0+.6*swift))+.45*sin(17.*at0-swift);
      float dome=sin(1.5*u);
      float g=.08+(full-.08)*mix(.24*smoothstep(0.,.2,u)+.76*pow(u,1.35),dome,.55);
      g*=1.+(.075-.03*whirl.y+.05*petticoat)*pleat*smoothstep(.05,.8,u);
      float fall=-long_*mix(.12*u+.88*pow(u,mix(1.05,1.5,whirl.y)),(1.-cos(1.45*u))/.88,.6)-.035*sin(4.*at0-2.2*swift)*u*u+.02*pleat*u;
      vec3 dress=vec3(g*cos(at0),g*sin(at0),fall+.03);
      // The moon is the bell, closed.
      float b=pi*u;
      vec3 globe_=vec3(sin(b)*cos(a),sin(b)*sin(a),cos(b))*.98;
      return mix(mix(bell,dress,gown),globe_,moon);
    }
    // From the frame of the dancer.
    vec3 place(vec3 q){
      vec3 p=vec3(q.x,-q.z,q.y);
      p.xy=spinBell*p.xy;
      p.yz=pitchBell*p.yz;
      p.xy=swingBell*p.xy;
      return center+p*size;
    }
    // A ring of light runs from the crown to the hem on every beat.
    float stroke(float u){return bell(6.*(u-1.1*form.w))*exp(-1.3*form.w);}
    vec3 orient(vec3 q){
      q.xy=spinBell*q.xy;
      q.yz=pitchBell*q.yz;
      q.xy=swingBell*q.xy;
      return center+q*size;
    }
  `;
  const bellCode = bellPose;
  const filigree = { code: bellCode, fragmentCode: normals, material: additive };
  figure(w, bellPose, parts);
  sheet(
    w,
    8,
    192,
    48,
    `
    // The last one is a petticoat under the gown.
    maid=idx==7;
    animal(idx%7);
    if(maid)petticoat=1.;
    float a=tau*st.x;
    p=orient(shell(a,st.y));
    paint=mix(dye[0],dye[1],sat(.54+.21*C.x+.43*st.y+.21*wash.x));
    alpha=idx%7==0?.39+.6*stroke(st.y):mix(.167,.3,gown);
    alpha*=idx==7?(1.1+.9*form.y)*gown:1.;
    silk=vec2(gown,moon);
    globe_=(p-center)/size;
  `,
    {
      ...filigree,
      code: bellCode + 'varying vec2 silk;varying vec3 globe_;',
      fragmentCode: normals + moonGLSL,
      fragment: `
    vec3 n=viewNormal(at);
    vec3 v=normalize(cameraPosition-at);
    float rim=pow(1.-sat(dot(n,v)),2.9);
    float a=tau*st.x,h=st.y;
    float band=bell(53.*(h-.962))+.37*bell(74.*(h-.926));
    // Each canal carries color outward in counterpoint to the
    // contraction. Keep the fast glints on the rim of the bell.
    float pulse=sin(11.7*h-2.24*swift+inflect.z+.41*cos(8.*a));
    float radial=h*23.+.63*sin(8.*a)+.28*sin(swift*1.74+a*5.)+.174*inflect.y*pulse;
    float groove=pow(.5+.5*cos(radial*tau),5.);
    float canal=8.*a+.37*sin(19.*h+2.*sin(a*8.)+.37*swift+.69*inflect.y);
    float spokes=pow(.5+.5*cos(canal),23.);
    float branches=pow(.5+.5*cos(4.*canal+.57*sin(37.*h+canal)),14.);
    float veins=(.48*spokes+.28*branches)*smoothstep(.22,.63,h);
    float pearls=pow(.5+.5*sin(112.*a),6.);
    float flecks=bell((h-.82)*33.)*pearls+groove*.074;
    float crest=bell(14.*(h-fract(.42*swift+.03*tideIn.x)))*(.33+.93*lightLevel.w);
    crest*=smoothstep(0.,.13,h)*(1.-smoothstep(.88,1.,h));
    vec3 glow=paint*(.056+.67*rim+veins*(.73+.83*crest)+band*(.93+pearls*.54)+flecks*.56);
    glow+=dye[1]*bell(9.*(h-.9))*(.16+.12*groove+.18*lightLevel.z);
    glow+=dye[2]*(.31*spokes+.17*branches)*crest+.16*rim;
    glow+=dye[1]*band*pearls*.8*glintHit.z;
    glow=mix(glow,glow.gbr,.28*glintHit.y*sq(.5+.5*pulse));
    // The canals of the bell are the lace of the gown, denser at the hem.
    float hem=bell(26.*(h-.9))*pow(.5+.5*cos(72.*a+3.*sin(60.*h)),2.)+bell(60.*(h-.975));
    glow+=silk.x*(paint*.05+dye[2]*.34*hem+dye[1]*.2*pow(.5+.5*cos(36.*a),8.)*smoothstep(.3,1.,h));
    glow*=1.-.93*silk.y;
    vec4 c=vec4(glow,alpha);
    if(silk.y>0.)c+=vec4(moonlight(globe_,n,v)*silk.y,0.);
    // The far side of the globe is the moon, the near side only glass.
    if(silk.y>0.&&dot(globe_,v)>0.)c.rgb=mix(c.rgb,paint*(.42*rim+.02),silk.y);
    c.a=mix(c.a,1.,silk.y);
    gl_FragColor=c;
  `,
    },
  );
  sheet(
    w,
    28,
    53,
    7,
    `
    int lobe=idx%4;
    maid=true;
    animal(idx/4);
    float theta=st.x*5.05-2.525;
    float a=.5*pi*float(lobe)+.42;
    float r=.162+st.y*.061+.017*cos(27.*theta)*sin(pi*st.y);
    vec2 h=turn(a)*vec2(.28+r*cos(theta),r*sin(theta))*span(.55);
    float z=.357+.12*flex-.036*cos(theta)+.026*sin(st.y*pi);
    // On the gown they are embroidery.
    vec3 sewn=shell(atan(h.y,h.x)+whirl.z*.2,.2+.95*length(h));
    p=orient(mix(vec3(h,z),sewn*1.02,max(smoothstep(0.,.3,gown),moon)));
    paint=mix(dye[2],dye[1],.06+.36*st.y+.068*D.y);
    alpha=(1.-.46*st.y)*(.72+.48*lightBand(lobe)+.28*lightLevel.y)*(idx<4?.61+.5*stroke(.4):.165)*(1.-moon);
  `,
    {
      ...filigree,
      fragment: `
    float pearls=pow(.5+.5*cos(st.x*187.),4.);
    gl_FragColor=vec4(paint,alpha*(.45+.52*pearls+.43*bell(13.*(st.y-.12))));
  `,
    },
  );
  // The central oral arms have rippled, lace-like margins. Surround them
  // with 144 finer threads that lag the swimming stroke by their length.
  for (const ruffles of [true, false])
    sheet(
      w,
      ruffles ? 8 : 144,
      ruffles ? 7 : 1,
      ruffles ? 85 : 58,
      `
    int j=idx+${ruffles ? 0 : 8};
    vec4 curl=A,drift=D,current=F;
    bool thick=j<8;
    maid=true;
    animal(0);
    float a=tau*(thick?float(j)/8.:float(j-8)/144.);
    float k=st.y;
    float lag=breath-k*(5.7+drift.y);
    float phase=a+k*(.95+.87*curl.y+.39*strain().y)+.18*k*sin(lag);
    float l=thick?1.099+.22*drift.x:.54+.59*fract(id*.618)+.21*current.x;
    float fold=sin(27.*k+3.43*a-lag);
    float width=thick?.069*(.83+.67*k+.22*fold):.0062;
    float side=2.*st.x-1.;
    vec3 base=shell(a,.988);
    if(thick)base=vec3(.175*cos(a),.175*sin(a),.25);
    vec4 wavefront=excitationAt(thick?1.:2.,.13+.87*k);
    float flare=shareOf(wavefront,a/tau);
    phase+=(.47*wavefront.g+.93*flare)*smoothstep(0.,.42,k);
    vec3 line=base;
    line.xy+=turn(phase)*vec2(.11*flare,.061*wavefront.g)*smoothstep(0.,.42,k);
    line.xy+=vec2(cos(phase),sin(phase))*k*(thick?.23+.038*fold:.14+.21*curl.w);
    line.xy+=turn(phase+.4*fold)*vec2(side*width,k*.12*sin(1.2*lag+curl.z));
    // After the rim contracts the expelled water draws the trailing
    // threads together. The ends fan back out in the wake. Keep each
    // root fixed to the rim, including where the next note overlaps.
    float jet=partAt(0.,.59+.41*k,seat);
    float wake=jet*smoothstep(0.,.39,k);
    line.xy-=vec2(cos(a),sin(a))*wake*(thick?.073:.19)*cos(3.7*k-.81);
    line.z+=-k*(l+.151*jet)+side*width*fold*.46;
    if(gown>0.&&!thick){
      // Long fringes that fly after the hem.
      vec3 out_=vec3(normalize(base.xy+1e-5),0.);
      vec3 fly=base+out_*k*(.14+.62*whirl.y)-vec3(0.,0.,k*(.3+.36*fract(id*.618))*(1.-.62*whirl.y))+vec3(-out_.y,out_.x,0.)*k*(-.6*whirl.z+.09*sin(5.*k-lag));
      fly.xy+=side*width*vec2(cos(a),sin(a));
      line=mix(line,fly,gown);
    }
    p=orient(line);
    float loose=1.-gown;
    p.x+=loose*k*(1.28*curl.z+.48*sin(4.*k+.83*lag)+.71*wash.w+.47*tideOut.x-.44);
    p.y-=loose*k*k*(.27+.26*l);
    float fire=bell(11.*(k-fract(swift*.43+drift.y*.11)))*falloff(k);
    paint=mix(dye[1],dye[2],sat((thick?.31+.23*fold:.21+.67*fire)+.084*wavefront.a));
    alpha=(thick?.165:.363)*(.77+.29*current.z+.52*lightBand(j)+.66*fire+.5*stroke(1.+k))*(1.-smoothstep(.49,1.,k))*(1.-moon)*(thick?1.-smoothstep(.1,.7,gown):1.);
  `,
      {
        ...filigree,
        fragment: `
    float edge=pow(abs(2.*st.x-1.),3.);
    gl_FragColor=vec4(paint,alpha*(.46+.91*edge+.39*bell(13.*(st.x-.27))));
  `,
      },
    );
  scatter(
    w,
    3346,
    `
    vec4 seeds=A;
    float x=fract(id*.23428+swift*.037),a=tau*fract(id*.71309+.004*D.x);
    maid=true;
    animal(0);
    // Flow through the canals with the bell as it contracts.
    x+=.496*partAt(2.,x,a/tau)*x*(1.-x);
    p=orient(shell(a,x)*(.971+.039*seeds.x));
    size=.023+.017*seeds.y;
    paint=mix(dye[2],dye[1],.5+.45*seeds.w);
    alpha=falloff(x)*(.188+.57*lightBand(idx)+.44*lightLevel.z)*(1.-moon);
  `,
    { code: bellCode, points: true },
  );
  w.updates.push((_, fraction) => {
    const v = w.movement.pose,
      t = w.time;
    scene.show(fraction);
    const { x: gown, y: moon, z: corps } = u.form.value;
    const near = gown * (1 - moon) * (1 - corps);
    const far = mix(mix(9.1, 7.4, gown), 7.5, moon);
    w.view(
      [
        (1.24 * Math.sin(0.19 * t) + 0.81 * v[4]) * (1 - 0.45 * gown),
        0.38 + 0.44 * v[5] + 0.9 * corps,
        mix(far, 9.2, corps) + 0.5 * v[6] * (1 - gown) + (0.68 - 0.4 * gown) * Math.cos(0.35 * t),
      ],
      [0.52 * v[7] * (1 - gown), mix(-0.28 + 0.24 * Math.sin(0.26 * t), 0.26, gown) + 0.06 * near, 0],
      41,
      1.17,
    );
  });
  w.hero = () => {
    const { x: gown, y: moon } = u.form.value;
    if (gown > 0.5 || moon > 0.5)
      return { at: [0, moon > 0.5 ? 0.25 : 0.3, 0], radius: 2.2, turn: 0.153 * w.time };
    const row = rowsOf(w, 24),
      { lens, movement } = w.uniforms,
      s = w.time;
    const breath = 1.71 * s + 0.55 * Math.sin(0.68 * s + 2.3 * row[1]);
    return {
      at: [
        0.87 * Math.sin(0.29 * s) + 0.73 * lens.value.x,
        0.43 + 0.29 * Math.cos(0.54 * s) + 0.16 * Math.sin(breath),
        0.37 * row[10],
      ],
      radius: 0.88 * (2.33 + 0.29 * movement.value.y + 0.16 * row[3]),
      turn: 0.153 * s,
    };
  };
  return w;
});
