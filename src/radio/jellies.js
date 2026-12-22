import { studio, sheet, scatter, additive } from './stage.js';
import { water, normals } from './ocean.js';
import { dreamGLSL, figures, omens } from './dream.js';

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
  return w;
}
// Where the butterfly hangs, for itself and for the animals that make room.
const perched = /* glsl */ `
  vec3 perched(){
    float dir=mod(omen.z,2.)<.5?-1.:1.,age=omen.y;
    return vec3(dir*(2.95+.05*age+.2*sin(.55*age)),-.75+.15*age,1.1);
  }
`;
// The eight combs of the largest animal fold open. At a peak their light
// leaves the glass and becomes a sea butterfly (models/butterfly.pgn): plates
// of the same moving rainbow, four slow wings, and away towards the surface.
function unfold(w) {
  figures(w, ['butterfly']);
  omens(w, { rest: 33, first: 17, rise: 2.4, hold: 7.8, fall: 2.8 });
  scatter(
    w,
    8400,
    /* glsl */ `
    if(omen.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,99.);}
    else{
      float age=omen.y,late=.5*fract(id*.7548),hot=fract(id*.61803);
      float here=smoothstep(late,late+.5,omen.x);
      float dir=mod(omen.z,2.)<.5?-1.:1.;
      vec2 q=dream(0,latent(0,id,.6*clock));
      // Repeat the outline inwards, so the wings carry rows of combs, and
      // glaze the space between them. The eyes and the body stay single.
      bool spot=length(vec2(abs(q.x),q.y)-vec2(.61,.39))<.19,trunk=abs(q.x)<.13;
      bool glaze=!spot&&!trunk&&idx%5<2;
      float row=spot||trunk?0.:floor(4.*fract(id*.2113)),inn=1.-.13*row;
      if(glaze)inn=sqrt(.06+.94*fract(id*.4389));
      vec2 root=q.y>-.02?vec2(sign(q.x)*.16,.14):vec2(sign(q.x)*.14,-.24);
      q=root+(q-root)*inn;
      float wing=abs(q.x),flap=1.35*age+.5*sin(1.35*age);
      float fold=.36+.46*sin(flap-.5*wing);
      vec3 body=vec3(sign(q.x)*wing*cos(fold),q.y+.05*sin(flap+1.2),wing*sin(fold));
      // Tilt it back a little to see it open and close from above.
      body.yz=turn(.45)*body.yz;
      body.xy=turn(dir*(.34+.1*sin(.7*age)))*body.xy;
      vec3 course=perched()+vec3(0.,.1*sin(flap-1.),0.);
      // It faces the room, so that both pairs of wings open equally wide.
      mat4 v=modelViewMatrix;
      body=body.x*vec3(v[0][0],v[1][0],v[2][0])+body.y*vec3(v[0][1],v[1][1],v[2][1])+body.z*vec3(v[0][2],v[1][2],v[2][2]);
      // It starts on the meridians of the glass animal in the middle.
      float lane=floor(8.*fract(id*.3819))/8.*tau+.4*age,h=fract(id*.5497)-.5;
      vec3 comb=vec3(1.15*cos(3.*h)*cos(lane),.3+2.9*h,1.15*cos(3.*h)*sin(lane));
      p=mix(comb,course+1.5*body,here);
      p+=.55*sin(pi*here)*vec3(sin(2.*p.y+id*.01),cos(2.*p.x+id*.01),0.);
      if(age>5.)p+=(1.-here)*vec3(.6*sin(id),1.2+hot,.6*cos(id));
      float phase=1.1*wing+.24*row-.42*age;
      vec3 rainbow=.51+.49*cos(tau*(phase+vec3(0.,.68,.33)));
      float beat0=bell(2.4*sin(pi*(1.6*wing+.3*q.y-.55*age)));
      size=(glaze?.03:.0195)*(.75+.6*hot)*(1.+.8*beat0)*(1.+.7*glintHit.z);
      paint=mix(rainbow*rainbow+.05,dye[1],.24);
      alpha=(age>5.?omen.x*omen.x*here:.3+.7*here)*smoothstep(0.,.12,omen.x)*(glaze?.13+.12*beat0:.5+.6*beat0);
      // Many grains share the narrow body. Let it glow no more than a wing.
      alpha*=mix(.16,1.,smoothstep(.02,.22,wing));
    }
  `,
    { points: true, order: 7, code: dreamGLSL + perched }
  );
}

// A drift of ctenophores. Eight iridescent combs per body, each carrying a
// metachronal wave. A pair of fishing tentacles trails behind each animal.
export function comb(models, seed) {
  const w = studio(models, seed, 'comb', { bloom: 0.159, exposure: 0.96 });
  w.palette([0x2161ee, 0x3ff7ff, 0xff3994], [0x7326df, 0x15fef6, 0xff713e], [0x0e74e2, 0xed66ff, 0x31ffbd]);
  water(w, true, true);
  unfold(w);
  const pose = /* glsl */ `
    uniform vec4 omen;
    ${perched}
    vec3 origin;
    float size,drift,flex,rotation,dim;
    mat2 tilt,roll;
    void creature(int n){
      readFields(n*95+89);
      float i=float(n);
      drift=swift*.53+2.*A.x+i*2.4;
      flex=.092*sin(2.45*drift)+.051*punch.x+.029*tideIn.y;
      tilt=turn(.51*sin(drift*.44)+.39*E.x+.24*lens.w);
      roll=turn(.121*drift+.56*C.y);
      rotation=-drift*.4+.28*F.x;
      size=1.64+.13*B.z;
      origin=vec3(.77*sin(.23*swift),.31+.43*sin(drift+.28)+.32*C.y,.45*A.x);
      if(n>0){
        float age=fract(.147*i+.015*swift+.21);
        size=(.68+.77*fract(i*.616)+.19*F.y)*falloff(age)+.0001;
        float side=n%2==0?-1.:1.;
        origin=vec3(side*(3.84+5.48*fract(i*.153)+.31*C.x),13.7*age-6.8,-1.5-.84*i+1.17*E.y);
        origin.x+=.96*sin(.81*drift+.82*age);
      }
      // The small ones put out their light where the butterfly opens.
      dim=1.;
      if(n>0&&omen.x>0.){
        vec2 d=origin.xy*8.4/(8.4-origin.z)-perched().xy;
        dim-=.93*omen.x*smoothstep(4.2,2.7,length(d));
      }
    }
    vec3 carry(vec3 point){
      point.xz=roll*point.xz;
      point.xy=tilt*point.xy;
      return origin+point*size;
    }
    vec3 surface(float a,float u){
      float phi=(u-.5)*pi;
      float r=cos(phi)*(.654+.069*cos(8.*a)+.138*sin(phi)+flex+.064*B.z);
      r*=1.-.22*bell(8.*(u-.264))+.17*cos(2.*a)*bell(7.*(u-.18));
      // A comb jelly contracts along its meridians. The eight rows of
      // cilia fan out one after another from the aboral pole.
      vec3 combing=chordAt(1.-u,a/tau);
      r*=1.+.12*combing.x+.094*combing.z*cos(8.*a);
      float arc=a+(.21*combing.y+.082*combing.z)*cos(phi)+rotation+.163*sin(4.*u+drift)+.12*wash.y*u;
      float y=(1.028-flex+.163*C.x)*sin(phi);
      y-=.23*bell(8.*(u-.17))*abs(cos(a))*(1.+.32*sin(drift+a*3.));
      return vec3(r*cos(arc)+.083*cos(3.*u+drift),y,r*sin(arc));
    }
  `;
  const glass = { material: additive, code: pose, fragmentCode: normals };
  sheet(
    w,
    13,
    80,
    38,
    `
    creature(idx);
    float a=st.x*tau;
    p=carry(surface(a,st.y));
    paint=mix(dye[0],dye[1],sat(st.y+.23*A.y+.19*E.w));
    alpha=(.68+.22*D.w)*dim;
  `,
    {
      ...glass,
      fragment: `
    vec3 n=viewNormal(at);
    float edge=pow(1.-sat(dot(n,normalize(cameraPosition-at))),2.3);
    float furrow=pow(.5+.5*cos(st.x*tau*8.),19.);
    vec2 pearls=vec2(st.x*56.,31.*st.y);
    float spots=bell(6.*length(fract(pearls)-.5));
    float vein=bell(4.8*(st.y-.14))+.52*bell(17.*(st.y-.85));
    // A ripple of diffracted color along paired ciliary rows. Keep
    // the bell's physical motion slow, even for dense drum patterns.
    float current=sin(tau*(st.y-.51*swift)+cos(st.x*8.*tau));
    vec3 fringe=mix(paint,dye[2],sat(.11+.36*punch.y+.14*inflect.z*current));
    // Glints chase one another along the combs. A note moves color
    // through the tissue before the main bell has time to contract.
    float chase=bell(2.4*cos(st.y*6.94-1.73*swift+inflect.y));
    fringe=mix(fringe,dye[1],chase*(.18+.64*punch.x));
    float comb=.154+.044*current+.096*punch.z;
    gl_FragColor=vec4(fringe,alpha*(.024+.25*edge+comb*furrow+.117*vein+.093*spots));
  `,
    }
  );
  sheet(
    w,
    13 * 8,
    4,
    59,
    `
    int i=idx%8;
    vec4 phase=A,fade=B;
    creature(idx/8);
    float x=st.y;
    float width=.081*falloff(x)*(.91+flex+.19*phase.w+.23*partAt(2.,1.-x,float(i)/8.));
    float a=tau*float(i)/8.+(2.*st.x-1.)*width;
    p=carry(surface(a,.122+.78*x)*1.014);
    paint=vec3(phase.x+.37*D.y+.24*fade.w+.057*float(idx/8),lightBand(i+idx/8),drift);
    alpha=(idx<8?.91:.62)*falloff(x)*(.76+.27*phase.z)*dim;
  `,
    {
      ...glass,
      fragment: `
    float y=st.y;
    float x=st.x-.5;
    float phase=1.34*y-.437*swift+.148*paint.x+.146*wash.x+.11*tideOut.w;
    float light=bell(2.47*sin(phase*pi));
    vec3 rainbow=.51+.49*cos(tau*(.85*phase+.36*paint.x+vec3(0.,.68,.33))+.71*x+.91*punch.z+.49*inflect.x);
    float r=43.*y+.21*cos(11.*y+paint.z)+1.21*x*x+.41*punch.x;
    float k=.5+.5*cos(tau*r);
    float plates=.33+.77*k/(.46+1.72*fwidth(r));
    float flash=bell(21.*(y-fract(.633*swift+.117*paint.x)))*lightLevel.w;
    float bright=(.31+2.27*light+1.11*paint.y+1.22*flash)*plates*bell(2.54*x);
    gl_FragColor=vec4((.057+rainbow*rainbow)*bright,alpha);
  `,
    }
  );
  sheet(
    w,
    13 * 4,
    2,
    80,
    `
    int j=idx%4;
    vec4 strand=A;
    creature(idx/4);
    float k=st.y,side=j%2==0?-1.:1.;
    vec3 trail=surface(j%2==0?pi:0.,.214);
    if(j<2){
      float phi=8.5*k-1.56*drift;
      trail.x+=side*k*(.34+.31*cos(phi)+.18*strand.y);
      trail.y-=k*(1.94+.36*F.w);
      trail.z+=k*(.25+.29*sin(phi+.39*B.x));
      trail.x+=(st.x-.5)*.022;
    }else{
      trail=vec3(.131*side+.069*sin(k*7.+drift),k*1.13-.56,.06*sin(3.*k+drift));
      trail.x+=.176*(st.x-.5)*falloff(k);
    }
    p=carry(trail);
    float glow=bell(14.*(k-fract(.37*swift+.13*strand.z)));
    paint=mix(dye[1],dye[2],j<2?.74:.44+.23*sin(22.*k));
    alpha=(j<2?.62:.44)*(.72+.32*lightBand(idx)+1.13*glow)*(1.-smoothstep(.64,1.,k))*dim;
  `,
    glass
  );
  // Side branches along the fishing lines of the foreground comb jelly.
  sheet(
    w,
    112,
    1,
    14,
    `
    vec4 cilia=A;
    float side=idx%2==0?-1.:1.;
    float s=fract(id*.5/56.+.017*cilia.y);
    int strand=idx%2;
    readFields(strand);
    vec4 originA=A;
    creature(0);
    float phi=8.5*s-1.56*drift;
    vec3 trail=surface(strand==0?pi:0.,.214);
    trail.x+=side*s*(.34+.31*cos(phi)+.18*originA.y);
    trail.y-=s*(1.94+.36*F.w);
    trail.z+=s*(.25+.29*sin(phi+.39*B.x));
    float k=st.y;
    float len=(.16+.107*cilia.z)*falloff(s);
    // The fine hairs comb in succession. Rotate each about its root.
    float flick=1.3*partAt(2.,s,.25*side+.37*s);
    vec2 hair=vec2(side,-.84-.48*cilia.w-.26*sin(k*6.+drift+s*19.));
    trail.xy+=k*len*turn(-side*flick)*hair;
    trail.x+=.006*(st.x-.5);
    p=carry(trail);
    paint=mix(dye[1],dye[2],.72+.25*cilia.w);
    alpha=(.26+.41*lightLevel.z+.29*lightBand(idx))*(1.-k);
  `,
    glass
  );
  w.updates.push(() => {
    const t = w.time,
      v = w.movement.pose;
    w.view(
      [2.13 * Math.sin(0.17 * t) + 1.18 * v[4], 0.87 * v[5], 8.45 + 1.34 * v[6]],
      [0.74 * v[5], -0.14 + 0.17 * Math.cos(0.3 * t), 0],
      42,
      1.06
    );
  });
  return w;
}
