import { studio, sheet, scatter, additive } from './stage.js';
import { water, normals } from './ocean.js';
import { dreamGLSL, figures, omens } from './dream.js';
import { rowsOf } from './subject.js';

// A bell wants to be rung. At a peak the light in the water gathers into a
// mermaid (training/figures/mermaid.py). She swims up to the great jelly and
// touches its rim, and the stroke runs through the whole animal.
const struck = 5.4;
const ringing = /* glsl */ `
  uniform vec4 omen;
  // Which side of the bell she comes from, and seconds since she touched it.
  float hand(){return mod(omen.z,2.)<.5?-1.:1.;}
  float since(){return omen.x>0.?omen.y-${struck.toFixed(1)}:-1.;}
`;
// Needs animal(0) from the pose of the bell.
const touching = /* glsl */ `
  vec3 inView(vec2 q,float near){
    mat4 v=modelViewMatrix;
    return q.x*vec3(v[0][0],v[1][0],v[2][0])+q.y*vec3(v[0][1],v[1][1],v[2][1])+near*vec3(v[0][2],v[1][2],v[2][2]);
  }
  vec3 touch(){return center+inView(vec2(hand()*.95,.16)*size,.25);}
  // Two rings of light run from her hand across the glass.
  float stroke(vec3 pt){
    float t=since();
    if(t<=0.)return 0.;
    float d=distance(pt,touch());
    return omen.x*(exp(-sq(1.7*(d-2.5*t)))*exp(-.42*t)+.7*exp(-sq(1.7*(d-2.5*(t-1.1))))*exp(-.42*t)*step(1.1,t));
  }
`;
function ringer(w, pose) {
  figures(w, ['mermaid']);
  omens(w, { rest: 38, first: 17, rise: 2.4, hold: 9.2, fall: 2.8 });
  scatter(
    w,
    7600,
    /* glsl */ `
    if(omen.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,99.);}
    else{
      animal(0);
      float age=omen.y,t=since(),hot=fract(id*.61803),dir=hand();
      vec3 bellHand=touch();
      if(idx>=6900){
        // What the stroke sets free: rings of pearls that open from her hand.
        float k=mod(id,2.),a=id*2.39996,late=t-.8*k;
        float r=(.12+2.3*(1.-exp(-.9*max(0.,late))))*(.72+.28*sqrt(fract(id*.7548)));
        p=bellHand+inView(r*vec2(cos(a),sin(a))*(1.+.03*sin(8.*a+age)),.3);
        size=.022*(.6+.9*fract(id*.387));
        paint=mix(dye[1],vec3(1.),.45);
        alpha=step(0.,late)*exp(-.85*max(0.,late))*(.55+.45*hot);
      }else{
        float late=.45*fract(id*.7548);
        float here=smoothstep(late,late+.55,omen.x);
        vec2 q=dream(0,latent(0,id,.7*clock));
        // The figure looks to the right. Hair above the back, tail behind the hips.
        float hair=smoothstep(-.02,.04,q.y-.2-.42*max(0.,q.x-.2))*step(-.62,q.x)*(1.-smoothstep(.42,.52,q.x));
        float tail=smoothstep(.09,-.02,q.x)*(1.-hair);
        float ahead=smoothstep(.56,.95,q.x);
        // One wave runs down her: a sway of the hips, a stroke of the fluke.
        float beat0=2.5*age,deep=sq(smoothstep(.3,-1.,q.x))*(1.-hair);
        float wave=sin(beat0+2.7*(q.x-.2));
        q.y+=.21*deep*wave+.014*sin(beat0+1.);
        q.x+=.05*deep*cos(beat0+2.7*(q.x-.2));
        q.y+=hair*(.045*sin(6.5*q.x+2.1*age)+.03*sin(11.*q.x+3.1*age))*smoothstep(.55,-.2,q.x);
        q.y+=.05*ahead*sin(1.6*age)*smoothstep(0.,1.4,abs(t));
        // Her hand is what has to be in the right place.
        float s=1.85;
        vec2 body=turn(.84+.05*sin(1.1*age))*(q-vec2(.93,.36))*s;
        float gap=1.1*(1.-smoothstep(1.2,${struck.toFixed(1)},age))+.6*smoothstep(1.2,5.,t);
        body+=gap*vec2(-.8,-.45)+.05*vec2(sin(.9*age),cos(1.2*age));
        body.x*=-dir;
        vec3 seat=bellHand+inView(body,.12*sin(id));
        // Every grain comes from the open water and goes back to it.
        vec2 loose=vec2(13.,8.)*(vec2(fract(id*.38197),fract(id*.7323))-.5);
        vec3 far=bellHand+inView(mix(vec2(dir*2.2,-1.),loose,.62),-.8*hot);
        p=mix(far,seat,here);
        p+=sin(pi*here)*.5*vec3(sin(1.7*p.y+.01*id),cos(1.4*p.x+.01*id),0.);
        float scales=.5+.5*sin(31.*q.x+9.*abs(q.y)-2.*age);
        vec3 pearl=vec3(1.,.8,.7);
        paint=mix(pearl,mix(dye[1],dye[0],.35)*(.75+.8*scales*hot),tail);
        paint=mix(paint,mix(dye[2],vec3(1.,.72,.38),.35)*(.8+.4*hot),hair);
        paint=mix(paint,vec3(1.),.4*bell(1.3*t)*ahead);
        size=.0225*(.65+.75*hot*hot)*(1.+.6*glintHit.y);
        alpha=here*(.78+.2*tail*scales)*(.86+.14*sin(id+4.*clock));
        // Many grains share the narrow arms and the face.
        alpha*=mix(1.,.72,(1.-tail)*(1.-hair))*step(q.x,1.02);
      }
    }
  `,
    { points: true, order: 7, code: dreamGLSL + ringing.replace('uniform vec4 omen;', '') + pose + touching }
  );
}

export function moonbell(models, seed) {
  const w = studio(models, seed, 'moonbell', { bloom: 0.133, exposure: 0.91 });
  w.palette([0x3067ef, 0x36f7e7, 0xff9977], [0x6043f8, 0x33ffe1, 0xff9d56], [0x1d76f7, 0xec98ff, 0xff5c7e]);
  water(w, true, true);

  // A macro view through the bell. The four horseshoes and the radial
  // canals are beneath the glass, with their own parallax and refraction.
  const bellPose = /* glsl */ `
    float flex,breath,size,seat;
    mat2 pitchBell,spinBell,swingBell;
    vec3 center;
    void animal(int n){
      readFields(24+n*61);
      float i=float(n);
      seat=.381*i;
      breath=1.71*swift+.55*sin(.68*swift+2.3*A.y)+i*4.117;
      flex=.5+.5*cos(breath+.34*sin(breath));
      size=2.33+.29*movement.y+.16*A.w;
      center=vec3(.87*sin(swift*.29)+.73*lens.x,.43+.29*cos(.54*swift)+.16*sin(breath),.37*C.z);
      float slope=.66+.42*sin(.23*swift+1.2*B.y)+.29*movement.x+.14*wash.y;
      if(n>0){
        size=(.71+.47*B.w+.55*fract(.186*i));
        float a=i*2.39+.24*A.x;
        center=vec3(cos(a)*9.74,sin(.67*a+.121*swift)*6.1,-6.-i*1.55)+1.24*F.xyz;
        slope+=1.36*D.y;
      }
      pitchBell=turn(-slope);
      // A bell that has been struck swings on its crown.
      float hit=n==0?since():-1.;
      swingBell=turn(hit>0.?.2*hand()*omen.x*sin(3.1*hit)*exp(-.5*hit):0.);
      spinBell=turn(swift*.153+.65*lens.w+.7*C.y);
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
      return vec3(r*cos(a),r*sin(a),z);
    }
    vec3 orient(vec3 q){
      q.xy=spinBell*q.xy;
      q.yz=pitchBell*q.yz;
      q.xy=swingBell*q.xy;
      return center+q*size;
    }
  `;
  const bellCode = ringing + bellPose + touching;
  const filigree = { code: bellCode, fragmentCode: normals, material: additive };
  ringer(w, bellPose);
  sheet(
    w,
    7,
    144,
    32,
    `
    animal(idx);
    float a=tau*st.x;
    p=orient(shell(a,st.y));
    paint=mix(dye[0],dye[1],sat(.54+.21*C.x+.43*st.y+.21*wash.x));
    alpha=idx==0?.39+1.2*stroke(p):.167;
  `,
    {
      ...filigree,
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
    gl_FragColor=vec4(glow,alpha);
  `,
    }
  );
  sheet(
    w,
    28,
    53,
    7,
    `
    int lobe=idx%4;
    animal(idx/4);
    float theta=st.x*5.05-2.525;
    float a=.5*pi*float(lobe)+.42;
    float r=.162+st.y*.061+.017*cos(27.*theta)*sin(pi*st.y);
    vec2 h=turn(a)*vec2(.28+r*cos(theta),r*sin(theta))*span(.55);
    float z=.357+.12*flex-.036*cos(theta)+.026*sin(st.y*pi);
    p=orient(vec3(h,z));
    paint=mix(dye[2],dye[1],.06+.36*st.y+.068*D.y);
    alpha=(1.-.46*st.y)*(.72+.48*lightBand(lobe)+.28*lightLevel.y)*(idx<4?.61+1.1*stroke(p):.165);
  `,
    {
      ...filigree,
      fragment: `
    float pearls=pow(.5+.5*cos(st.x*187.),4.);
    gl_FragColor=vec4(paint,alpha*(.45+.52*pearls+.43*bell(13.*(st.y-.12))));
  `,
    }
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
    vec3 form=base;
    form.xy+=turn(phase)*vec2(.11*flare,.061*wavefront.g)*smoothstep(0.,.42,k);
    form.xy+=vec2(cos(phase),sin(phase))*k*(thick?.23+.038*fold:.14+.21*curl.w);
    form.xy+=turn(phase+.4*fold)*vec2(side*width,k*.12*sin(1.2*lag+curl.z));
    // After the rim contracts the expelled water draws the trailing
    // threads together. The ends fan back out in the wake. Keep each
    // root fixed to the rim, including where the next note overlaps.
    float jet=partAt(0.,.59+.41*k,seat);
    float wake=jet*smoothstep(0.,.39,k);
    form.xy-=vec2(cos(a),sin(a))*wake*(thick?.073:.19)*cos(3.7*k-.81);
    form.z+=-k*(l+.151*jet)+side*width*fold*.46;
    p=orient(form);
    p.x+=k*(1.28*curl.z+.48*sin(4.*k+.83*lag)+.71*wash.w+.47*tideOut.x-.44);
    p.y-=k*k*(.27+.26*l);
    float fire=bell(11.*(k-fract(swift*.43+drift.y*.11)))*falloff(k);
    paint=mix(dye[1],dye[2],sat((thick?.31+.23*fold:.21+.67*fire)+.084*wavefront.a));
    alpha=(thick?.165:.363)*(.77+.29*current.z+.52*lightBand(j)+.66*fire+1.4*stroke(p))*(1.-smoothstep(.49,1.,k));
  `,
      {
        ...filigree,
        fragment: `
    float edge=pow(abs(2.*st.x-1.),3.);
    gl_FragColor=vec4(paint,alpha*(.46+.91*edge+.39*bell(13.*(st.x-.27))));
  `,
      }
    );
  scatter(
    w,
    3346,
    `
    vec4 seeds=A;
    float x=fract(id*.23428+swift*.037),a=tau*fract(id*.71309+.004*D.x);
    animal(0);
    // Flow through the canals with the bell as it contracts.
    x+=.496*partAt(2.,x,a/tau)*x*(1.-x);
    p=orient(shell(a,x)*(.971+.039*seeds.x));
    size=.023+.017*seeds.y;
    paint=mix(dye[2],dye[1],.5+.45*seeds.w);
    alpha=falloff(x)*(.188+.57*lightBand(idx)+.44*lightLevel.z);
  `,
    { code: bellCode, points: true }
  );
  w.updates.push(() => {
    const v = w.movement.pose,
      t = w.time;
    w.view(
      [
        1.24 * Math.sin(0.19 * t) + 0.81 * v[4],
        0.38 + 0.44 * v[5],
        9.34 + 0.97 * v[6] + 0.68 * Math.cos(0.35 * t),
      ],
      [0.52 * v[7], -0.28 + 0.24 * Math.sin(0.26 * t), 0],
      41,
      1.17
    );
  });
  w.hero = () => {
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
}
