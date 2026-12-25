import * as T from 'three';
import { sheet } from './stage.js';
import { catGLSL, BONES, NECK, LEGS, TAIL, HEAD, EYES, FANGS } from './tesla-cat.js';
import { brightest, glow, glowing, stroke } from './tesla-great.js';
import { LENGTH } from './tesla-play.js';

// The beast in the room: a hide as black as a hole, torn at the edges, and the
// current that runs in it, a skeleton of short strokes of light. Nothing on it
// has an outline.
const LINKS = 10,
  // Strands of ten strokes: down the back twice, ribs, two in each leg, claws,
  // and the hackles, which fork off into the air.
  BACK = 8,
  RIBS = 7,
  SHANKS = 4,
  // The skull: brow and nose.
  SKULL = 1,
  CLAWS = 2,
  HACKLES = 12;

export function beast(w) {
  hide(w);
  nerves(w);
}

function hide(w) {
  sheet(
    w,
    1,
    1,
    1,
    /* glsl */ `
    // Only as much of the picture as it fills just now, and a margin for its glow.
    vec2 low=vec2(9.),top=vec2(-9.);
    for(int i=0;i<${BONES};i++){low=min(low,min(bone[i].xy,bone[i].zw));top=max(top,max(bone[i].xy,bone[i].zw));}
    vec2 q=mix(low-.42,top+.42,uv);
    st=q;
    p=vec3(catAt.xy+q*${LENGTH},.14);
    if(catAt.z<=0.)p=vec3(0.,0.,99.);
  `,
    {
      code: `uniform vec4 catAt,bone[${BONES}];`,
      fragmentCode: catGLSL + 'uniform vec4 catAt,bolt;uniform vec3 ember;' + pelt,
      order: 7,
      material: {
        transparent: true,
        depthWrite: false,
        depthTest: false,
        blending: T.CustomBlending,
        blendSrc: T.OneFactor,
        blendDst: T.OneMinusSrcAlphaFactor,
      },
      fragment: /* glsl */ `
    vec2 q=st;
    int near=catEyes.w>0.?${LEGS}:${LEGS + 4},far=catEyes.w>0.?${LEGS + 4}:${LEGS};
    float away=9.,d=9.;vec4 lie=vec4(0.);
    skin(q,far,far+4,away,lie);skin(q,far+8,far+12,away,lie);
    vec4 c=vec4(0.);
    if(away<.12)c=fur(away,lie.xyz/max(lie.w,1e-9),2.,.3,0.);
    float all=away;
    lie=vec4(0.);
    skin(q,0,${LEGS},d,lie);
    skin(q,near,near+4,d,lie);skin(q,near+8,near+12,d,lie);
    skin(q,${TAIL},${HEAD},d,lie);
    float crown=9.;vec4 none=vec4(0.);
    skin(q,${HEAD},${EYES},crown,none);
    float m=max(.05-abs(d-crown),0.)/.05;
    d=min(d,crown)-m*m*.0125;lie+=none;
    all=min(all,d);
    if(d<.12)c=over(c,fur(d,lie.xyz/max(lie.w,1e-9),5.,1.,smoothstep(.11,.02,crown)));
    if(crown<.35)c=face(q,c,d);
    // It hardly lights the air: a breath of haze, close to it.
    c.rgb+=mix(dye[0],dye[1],.4)*(.1*exp(-max(all,0.)*8.)+.16*exp(-max(all,0.)*34.))*(1.-c.a)*(.8+.5*mass.x)
      *smoothstep(.34,.14,all);
    float show=catAt.z;
    if(show<1.){
      float eaten=noise(q*9.)+.35*noise(q*31.);
      c*=smoothstep(eaten-.12,eaten+.05,show*1.6);
      c.rgb*=1.+1.6*(1.-show);
    }
    gl_FragColor=c;
  `,
    },
  );
}

const pelt = /* glsl */ `
  vec4 over(vec4 a,vec4 b){return b+a*(1.-b.a);}
  // A thin bright thread where a noise crosses its middle.
  float thread(vec2 p,float thin){return pow(1.-abs(2.*noise(p)-1.),thin);}
  vec4 fur(float d,vec3 lie,float who,float bright,float tame){
    float up=lie.y*catEyes.w>0.?1.:0.;
    // Guard hairs, swept back; long on the neck and the back, and longer in anger.
    float rough_=mix(.014,.036,up*(1.-smoothstep(.62,.9,lie.z)))*(1.+.9*bolt.x+.35*punch.x)+.012*catMood.x;
    rough_*=1.-.93*tame;
    float lock_=noise(vec2(lie.x*41.+d*26.+who*7.,up*5.+who));
    float hair=noise(vec2(lie.x*132.+d*60.+who*3.,up*9.));
    float tuft=sq(lock_)*(.55+.75*hair);
    float edge=d-rough_*tuft*1.6*smoothstep(.09,.03,d);
    float a=smoothstep(.005,-.005,edge);
    vec4 plasma=fieldAt(neuralA,field1,16,vec2(lie.x*3.-.35*clock+who,lie.y*5.));
    vec2 way=vec2(lie.x*6.5+.7*plasma.x-.55*clock,lie.y*15.+1.1*plasma.y+who*5.);
    // Current under the skin: a few crooked veins that fork into finer ones, and
    // much of it dark.
    float where=smoothstep(.42,.75,noise(vec2(lie.x*2.6-.5*clock+who*3.,lie.y*3.+.4*clock)));
    float vein=thread(way,26.),fine=thread(way*2.3+3.7*vein,18.);
    float strand=sq(noise(vec2(lie.x*9.,lie.y*150.+2.*plasma.x+who*9.)));
    float deep=sat(-d/.09);
    // Black, with a round body under it: what light there is lies along its edges.
    vec3 c=dye[0]*.01+mix(dye[0],dye[1],.35)*(.05+.17*strand)*sq(1.-deep);
    c+=mix(dye[1],dye[2],.35)*vein*where*(.3+.35*punch.y);
    c+=mix(dye[0],dye[1],.7)*fine*where*.16;
    // The edge burns along the back and the head; below it goes out in places.
    float lick=smoothstep(.45,.8,noise(vec2(lie.x*5.+who*4.-.8*clock,up*3.+lie.z*2.)));
    c+=mix(dye[1],dye[2],.4)*exp(-abs(edge)*85.)*(.2+.5*up+.6*max(lick,.6*tame));
    c+=dye[1]*.12*exp(-abs(edge)*18.)*(.3+lick);
    return vec4(c*bright*a,a*.97);
  }
  // Two burning slits, a throat, and teeth.
  vec4 face(vec2 p,vec4 c,float d){
    float h;
    float gape=catHead.w;
    // Between the jaws it glows.
    vec2 root=mix(bone[${HEAD + 1}].xy,bone[${HEAD + 2}].xy,.5),lips=mix(bone[${HEAD + 1}].zw,bone[${HEAD + 2}].zw,.5);
    float throat=limb(p,vec4(root,mix(root,lips,.55)),vec2(.03,.012),h);
    c.rgb+=ember*vec3(1.,.55,.4)*.9*smoothstep(.15,.8,gape)*exp(-max(throat,0.)*55.)*(.6+.4*noise(p*30.-2.*clock));
    float tooth=9.;
    for(int i=${FANGS};i<${BONES};i++)tooth=min(tooth,limb(p,bone[i],girth[i].xy,h)+.012*(1.-smoothstep(.2,.45,gape)));
    float bite=smoothstep(.0035,-.0015,tooth);
    c=mix(c,vec4(mix(ember,vec3(1.,.9,.75),.7)*(.2+.65*gape),1.),bite);
    for(int i=${EYES};i<${FANGS};i++){
      vec4 g=girth[i],b=bone[i];
      if(g.z<=.02)continue;
      float e=limb(p,b,g.xy,h);
      // Embers drift back off the outer corner.
      vec2 t=p-b.zw,run=normalize(b.zw-b.xy+1e-5);
      float along=dot(t,run),side=dot(t,vec2(-run.y,run.x))-.012*sin(along*60.-5.*clock)*smoothstep(0.,.1,along);
      float trail=step(0.,along)*exp(-along*24.)*exp(-abs(side)*(170.-500.*min(along,.2)));
      c.rgb*=1.-.75*g.z*exp(-max(e,0.)*50.);
      c.rgb+=g.z*(vec3(1.35,1.1,.72)*smoothstep(.0025,-.0045,e)+ember*(1.1*exp(-max(e,0.)*130.)+.3*exp(-max(e,0.)*26.)+.55*trail));
    }
    return c;
  }
`;

// The strokes of light. Each strand is a crooked line through ten places that
// hang on the bones.
function nerves(w) {
  const ribs = BACK,
    shanks = ribs + RIBS,
    skull = shanks + SHANKS,
    claws = skull + SKULL,
    hackles = claws + CLAWS;
  sheet(
    w,
    (hackles + HACKLES) * LINKS,
    1,
    1,
    /* glsl */ `
    int k=idx/${LINKS},j=idx%${LINKS};
    float f=float(k),t0=float(j)/${LINKS}.,t1=float(j+1)/${LINKS}.;
    vec2 a,b;float wide=.11,power=1.;
    core_=.008;warm_=0.;
    if(k<${ribs}){
      float two=float(k/4),from=float(k%4);
      a=back((from+t0)*.25,.5-.75*two);b=back((from+t1)*.25,.5-.75*two);
      a=jag(a,two,.028);b=jag(b,two,.028);
      float s=(from+t0)*.25;
      core_=mix(.0105,.0045,smoothstep(.3,1.,s))*(1.-.5*two);
      // Something runs down it, over and over, without ever going dark.
      power=(.5+.6*bell(5.*(fract(s*1.3-.45*clock+.4*two)-.5))+.4*lightBand(int(s*11.)))*(1.-.75*two);
    }else if(k<${shanks}){
      float s=(f-${ribs}.+.6)/${RIBS}.;
      a=jag(rib(s,t0),f,.02);b=jag(rib(s,t1),f,.02);
      core_=.0055*(1.-.5*t0);
      power=(.13+.42*lightBand(k%12))*(1.-.55*t0);
    }else if(k<${skull}){
      int leg=k-${shanks};
      float two=.5;
      a=jag(shank(leg,t0,two),f,.02);b=jag(shank(leg,t1,two),f,.02);
      bool far_=(leg%2==0)!=(catEyes.w>0.);
      core_=.0062*(1.-.45*t0);
      power=(.3+.5*lightBand((leg*3)%12))*(far_?.16:1.);
    }else if(k<${claws}){
      vec4 u=bone[${HEAD}+1],v=bone[${HEAD}];
      a=mix(ridge(v.xy,u,t0),beside(${HEAD + 1},t0,.8),.7);
      b=mix(ridge(v.xy,u,t1),beside(${HEAD + 1},t1,.8),.7);
      a=jag(a,f,.012);b=jag(b,f,.012);
      core_=.004;wide=.08;power=.3+.25*lightBand(0);
    }else if(k<${hackles}){
      // Three claws on each foot.
      int n=(k-${claws})*${LINKS}+j,leg=n/3;
      if(n<12){
        vec4 toe=bone[${LEGS}+leg*4+3];
        vec2 run=toe.zw-toe.xy;
        float side=float(n%3)-1.;
        a=toe.zw+run*(.05-.12*abs(side))+vec2(0.,.012-.016*side);
        b=a+run*.5+vec2(0.,-.034);
        bool far_=(leg%2==0)!=(catEyes.w>0.);
        core_=.0055;wide=.05;power=far_?.12:.7;warm_=.55;
      }else power=0.;
    }else{
      // Off its back and neck the current leaps at the air. One lets go as another
      // reaches out.
      float n=f-${hackles}.,rate=.55+.5*hash21(vec2(n,5.)),age=clock*rate+n*.618,no=floor(age);
      age-=no;
      float s=.02+.46*hash21(vec2(no,n*3.)),luck=hash21(vec2(n*7.,no));
      vec2 root=back(s,.9),tip=back(min(1.,s+.12),.9),run=normalize(tip-root+1e-5);
      vec2 out_=vec2(-run.y,run.x);if(out_.y<0.)out_=-out_;
      float long_=(.05+.1*luck+.2*lightBand(int(n)%12)*luck)*(1.+.8*bolt.x)*smoothstep(0.,.3,age);
      vec2 way=normalize(out_*(.75+.5*luck)+run*.8);
      a=crook(root,way,long_,t0,n+no);b=crook(root,way,long_,t1,n+no);
      core_=.0066*(1.-.75*t0);
      power=sin(pi*age)*(1.-.8*t0)*(.55+.6*lightBand(int(n)%12));
    }
    power*=(.75+.35*punch.y)*smoothstep(.35,1.,catAt.z);
    alpha=power;
    lay(vec3(catAt.xy+${LENGTH}*a,.15),vec3(catAt.xy+${LENGTH}*b,.15),wide,uv,p);
    if(catAt.z<=0.||power<=.004)p=vec3(0.,0.,99.);
  `,
    {
      code:
        stroke +
        `uniform vec4 catAt,catEyes,bolt,bone[${BONES}],girth[${BONES}];` +
        /* glsl */ `
  vec2 jag(vec2 p,float who,float far){
    vec2 k=p*17.+who*5.3;float t=2.6*clock;
    vec2 one=vec2(noise(vec2(k.x+k.y,t)),noise(vec2(k.x-k.y,9.-t)))-.5;
    vec2 two=vec2(noise(vec2(2.7*k.x+k.y,1.6*t)),noise(vec2(k.x-2.7*k.y,5.+1.6*t)))-.5;
    return p+far*(one+.6*two)*1.6;
  }
  // A place beside a bone, up on its upper side.
  vec2 beside(int i,float h,float up){
    vec4 b=bone[i];vec2 d=normalize(b.zw-b.xy+1e-5),n=vec2(-d.y,d.x);
    if(n.y<0.)n=-n;
    return mix(b.xy,b.zw,h)+n*up*mix(girth[i].x,girth[i].y,h);
  }
  // Down the back: skull, neck, shoulders, loins, tail.
  vec2 back(float s,float up){
    float u=clamp(s,0.,.9999)*${1 + NECK + 1 + (HEAD - TAIL)}.;
    int i=int(u);float h=u-float(i);
    if(i==0)return beside(${HEAD},1.-h,up*.7);
    if(i<=${NECK + 1})return beside(${NECK + 1}-i,1.-h,up*.8);
    return beside(${TAIL}+i-${NECK + 2},h,up*.4);
  }
  vec2 rib(float s,float t){
    float u=.9*s*${NECK}.+.35;int i=int(min(u,${NECK - 1}.));float h=min(1.,u-float(i));
    vec4 b=bone[i];vec2 run=normalize(b.zw-b.xy+1e-5);
    vec2 a=beside(i,h,.62),z=beside(i,h,-.8);
    // Bowed, and swept back to the belly.
    return mix(a,z,t)+run*(.05*sin(pi*t)-.07*t*t);
  }
  vec2 ridge(vec2 from,vec4 to,float t){return t<.35?mix(from,to.xy,t/.35):mix(to.xy,to.zw,(t-.35)/.65);}
  vec2 shank(int leg,float t,float two){
    float u=min(t*3.4,3.39);int i=int(u);
    return beside(${LEGS}+leg*4+i,u-float(i),(two-.5)*.9);
  }
  vec2 crook(vec2 root,vec2 way,float long_,float t,float who){
    vec2 side=vec2(-way.y,way.x);
    float w=(noise(vec2(t*4.,who*3.1+.9*clock))-.5)*.6+(noise(vec2(t*11.,who*7.7-1.3*clock))-.5)*.5;
    return root+way*long_*t+side*long_*w*min(1.,2.*t);
  }
`,
      fragmentCode: glowing,
      order: 8,
      material: brightest,
      fragment: glow,
    },
  );
}
