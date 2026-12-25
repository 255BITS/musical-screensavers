import * as T from 'three';
import { uniform } from '../world.js';
import { backdrop, sheet, scatter } from './stage.js';
import { claysGLSL, tall } from './octopus-pots.js';
import { friezeGLSL } from './octopus-words.js';
import { sandGLSL } from './octopus-sand.js';
import { roughGLSL, wareGLSL } from './octopus-ware.js';

// The hold of a ship that sank with a cargo of painted pots: its ribs, the
// sand, the light that comes down, and what else lives here.
export const slot = 10;
export const sun = new T.Vector3(-0.5, 0.78, 0.46).normalize();
// Where the other pots stand around the one that matters: x, z, turn, size.
export const cargo = [
  [-3.0, -2.5, 0.35, 0.95],
  [3.15, -2.3, -0.3, 1],
  [-5.1, -3.3, 0.5, 1.12],
  [-1.25, -4.1, 0.1, 1.05],
  [1.7, -4.5, -0.15, 1.16],
  [5.0, -3.6, -0.5, 1.05],
  [-3.4, -6.3, 0.3, 1.2],
  [3.9, -6.9, -0.3, 1.22],
];
export const actors = 3;
// Where on the clay the picture of the octopus sits, and how big.
export const print = { y: 1.13, size: 0.4 };

export const lightGLSL = /* glsl */ `
uniform highp sampler2DShadow shade;
uniform mat4 toShade;
uniform float dusk;
uniform vec2 spot;
const vec3 KEY=vec3(${sun.toArray().map((v) => v.toFixed(4))});
vec3 deep(vec3 ray){
  float up=ray.y,side=dot(normalize(ray.xz+vec2(1.e-4)),vec2(-.55,-.83));
  vec3 c=mix(vec3(.0006,.0045,.0095),vec3(.001,.0115,.018),smoothstep(-.3,.3,up));
  // Far overhead there is still a day.
  c+=vec3(.01,.085,.08)*smoothstep(.1,.85,up+.3*side)*(.4+.6*side);
  return c+dye[0]*.006;
}
vec3 veil(vec3 c,vec3 p){
  vec3 d=p-cameraPosition;
  float far=max(0.,length(d)-6.);
  vec3 through=exp(-far*vec3(.15,.075,.08));
  return c*through+deep(normalize(d))*(1.-exp(-.11*far));
}
float net(vec2 p){
  vec4 t=fieldAt(neuralA,field3,8,p*.35+.05*swift);
  p+=.2*sin(p.yx*2.3+.4*swift)+.12*t.xy;
  float a=1.-abs(sin(p.x*1.9+1.5*sin(p.y*1.3+.27*swift)));
  float b=1.-abs(sin(p.y*1.7+1.6*sin(p.x*1.2-.23*swift)+1.));
  return pow(a,5.)+pow(b,5.)+4.*pow(a*b,3.);
}
float shaded(vec3 p){
  vec4 q=toShade*vec4(p,1.);
  if(any(greaterThan(abs(q.xyz-.5),vec3(.495))))return 1.;
  float s=0.;
  const float o=1.3/1536.;
  for(int i=-1;i<2;i++)for(int j=-1;j<2;j++)s+=texture(shade,q.xyz+vec3(vec2(float(i),float(j))*o,0.));
  // Shade thins out where the map of it ends.
  vec2 e=abs(q.xy-.5);
  return mix(1.,s/9.,smoothstep(.495,.4,max(e.x,e.y)));
}
// Sun through moving water, the blue that comes from everywhere, a glint.
vec3 lit(vec3 c,vec3 n,vec3 p,float gloss,float power,float wrapped){
  vec3 v=normalize(cameraPosition-p);
  float day=dot(n,KEY),d=sat((day+wrapped)/(1.+wrapped));
  float s=mix(1.,shaded(p+.03*n),smoothstep(-.15,.1,day+wrapped));
  float ripple=net((p.xz-KEY.xz/KEY.y*p.y)*.95);
  // The light finds the one that matters, the rest of the hold is dim.
  vec2 off_=(p.xz-vec2(spot.x,.6))*vec2(.95,1.15);
  float pool=.13+.97*exp(-1.35*spot.y*dot(off_,off_));
  vec3 key=vec3(1.62,1.5,1.12)*(.74+.42*ripple)*s*(1.-.72*dusk)*pool;
  vec3 around=mix(vec3(.012,.026,.034),vec3(.035,.115,.135),.5+.5*n.y)*(1.-.35*dusk);
  vec3 o=c*(around+key*d);
  o+=gloss*key*pow(sat(dot(n,normalize(v+KEY))),power);
  o+=gloss*.35*pow(1.-sat(dot(n,v)),4.)*deep(reflect(-v,n))*3.;
  return o;
}
`;

// Her timbers stand against the open water. It comes round one side of them.
const hullGLSL = /* glsl */ `
vec3 hull(vec3 c,vec3 n,vec3 p,float open){
  float day=sat(dot(n,normalize(vec3(-.62,.7,.2)))),ripple=net(p.xy*vec2(.55,.8)+p.z);
  vec3 o=lit(c,n,p,.03,20.,.2)+c*vec3(1.5,2.3,2.9)*day*day*(.35+.65*ripple)*(1.-.5*dusk);
  return veil(o,p)*mix(.45,1.,open)*(.72+.5*day);
}
`;

export function hold(w) {
  const u = w.uniforms;
  u.shade = uniform(null);
  u.toShade = uniform(new T.Matrix4());
  u.dusk = uniform(0);
  u.spot = uniform(new T.Vector2(0, 0.075));
  // Position and size, then tilt, kind, turn and seed, of the pots that act.
  u.potAt = uniform(Array.from({ length: actors }, () => new T.Vector4()));
  u.potIs = uniform(Array.from({ length: actors }, () => new T.Vector4()));
  u.stage0 = uniform(0);
  u.potKinds = uniform(new T.Vector3(0, 1, 2));
  u.hop = uniform(new Float32Array(cargo.length));
  u.shark = uniform(new T.Vector4(0, -50, 0, 0));
  backdrop(
    w,
    /* glsl */ `
    ${lightGLSL}
    ${sandGLSL}
    vec3 sky(vec3 ray,vec2 xy){
      vec3 o=cameraPosition,c=deep(ray);
      if(ray.y<-.005){
        float t=-o.y/ray.y;
        vec3 p=o+ray*t;
        float soft=1.-smoothstep(7.,26.,t);
        vec2 q=p.xz;
        vec4 drift=fieldAt(neuralB,field3,8,q*.22);
        float f=q.y*3.6+.9*sin(q.x*.55+1.3*drift.x)+2.2*noise(q*.5+salt)+.4*drift.y;
        float crest=sin(f);
        float grain=noise(q*46.)*soft;
        float slope=cos(f)*.34*soft*(.5+.7*noise(q*.35+4.));
        vec3 n=normalize(vec3(.09*(noise(q*5.)-.5)+.1*slope,1.,-slope));
        vec3 sand=mix(vec3(.13,.105,.078),vec3(.3,.25,.18),.5+.33*crest+.3*(noise(q*2.1)-.5));
        sand*=.84+.3*grain;
        // Shell grit and pebbles lie in the troughs.
        vec2 cell=floor(q*9.),in_=fract(q*9.)-.5;
        float h=hash21(cell+salt);
        float bit=smoothstep(.2,.13,length(in_+.4*vec2(h-.5,fract(h*31.)-.5)))*step(.94,h)*soft*(1.-smoothstep(.03,.1,fwidth(q.x)*9.*.35));
        sand=mix(sand,mix(vec3(.3,.28,.23),vec3(.05,.04,.04),step(.97,h)),bit);
        // Where something came down, the sand is pushed aside.
        vec2 dent=pressed(p);
        vec3 dx=dFdx(p),dy=dFdy(p);
        float area=dx.x*dy.z-dx.z*dy.x;
        if(abs(area)>1e-9){
          vec2 slope_=vec2(dFdx(dent.x)*dy.z-dFdy(dent.x)*dx.z,dFdy(dent.x)*dx.x-dFdx(dent.x)*dy.x)/area;
          n=normalize(n-vec3(slope_.x,0.,slope_.y));
        }
        sand*=1.-min(.6,dent.y);
        vec3 here=lit(sand,n,p,.05,24.,.1);
        c=mix(veil(here,p),deep(vec3(ray.x,0.,ray.z)),smoothstep(24.,60.,t));
      }
      // Shafts lean in from the upper left.
      float a=xy.x*.8+xy.y*.5+.05*o.x;
      float s=noise(vec2(a*3.4,.16*swift))*(.35+noise(vec2(a*9.1,.23*swift+4.)));
      s=s*s*2.4;
      return c+vec3(.055,.21,.19)*s*smoothstep(-.9,1.2,xy.y-.45*xy.x)*(.3+.3*lightLevel.y)*(1.-.5*dusk);
    }`,
  );
  const casters = [];
  // The pots. The first ones act, the others are cargo of three slots.
  const cast = actors + 4 * cargo.length;
  const crowd = /* glsl */ `
    ${claysGLSL}
    uniform vec4 potAt[${actors}],potIs[${actors}];
    uniform float stage0,hop[${cargo.length}];
    uniform vec2 friezePot;
    uniform vec3 potKinds;
    const vec4 cargo[${cargo.length}]=vec4[${cargo.length}](${cargo.map((c) => `vec4(${c.map((v) => v.toFixed(3))})`)});
    int potKind;
    float potTurn,potSeed;
    vec4 potPlace;
    float potTilt;
    void stand(int i){
      if(i<${actors}){
        potPlace=potAt[i];potTilt=potIs[i].x;potKind=int(potIs[i].y+.5);potTurn=potIs[i].z;potSeed=potIs[i].w;
      }else{
        int n=(i-${actors})%${cargo.length};
        float s=stage0+float((i-${actors})/${cargo.length})-1.;
        vec4 c=cargo[n];
        float h=hash21(vec2(s*7.+3.,float(n)));
        potPlace=vec4(s*${slot.toFixed(1)}+c.x+.3*(h-.5),-.05,c.y+.3*(fract(h*17.)-.5),c.w);
        // Some have settled askew.
        potTilt=(n<2?.12:.5)*(h-.5);
        // The sand has been rising round them for a long time.
        if(n>1)potPlace.y-=.34*fract(h*41.)+.2*abs(potTilt);
        if(s==stage0){potPlace.y+=.3*hop[n];potTilt+=.22*hop[n]*(n%2==0?1.:-1.);}
        potKind=int(potKinds[int(mod(float(n)+s+1.,3.))]);
        potTurn=c.z;potSeed=h*40.;
      }
    }
    vec3 seat(vec3 p){
      p*=potPlace.w;
      p.xy=turn(potTilt)*p.xy;
      return p+potPlace.xyz;
    }
    vec3 facing(vec3 n){n.xy=turn(potTilt)*n.xy;return n;}
  `;
  const clay = /* glsl */ `
    ${lightGLSL}
    varying vec4 pot;
    varying vec3 out_;
    float cut(float a,float x){float w=fwidth(x)*.8+1e-5;return smoothstep(a-w,a+w,x);}
    float band(float y,float a,float b){return cut(a,y)*(1.-cut(b,y));}
    // A running wave, as it was painted for three thousand years.
    float scroll(vec2 q){
      vec2 f=vec2(fract(q.x)-.5,q.y-.5);
      float r=length(f),a=atan(f.y,f.x);
      float s=sin(a+11.*r);
      float w=fwidth(r)*11.+.02;
      float o=smoothstep(-w,w,s)*(1.-cut(.44,r));
      return max(o,(1.-cut(.13,q.y))+cut(.93,q.y));
    }
    float key(vec2 q){
      const int rows[7]=int[7](255,1,125,69,117,5,253);
      ivec2 c=ivec2(floor(vec2(fract(q.x)*8.,clamp(q.y,0.,.999)*7.)));
      return float((rows[c.y]>>c.x)&1);
    }
    float fans(vec2 q){
      float ink=0.;
      vec2 c=q*vec2(1.,2.);
      float row=floor(c.y);
      // Three rows of scales can reach a point. The lowest lies on top.
      for(int i=0;i<3;i++){
        float y=row-float(i)+0.;
        vec2 m=vec2(floor(q.x+.5*mod(y,2.))+.5-.5*mod(y,2.),y);
        vec2 d=vec2(q.x-m.x,(c.y-m.y)*.5);
        float r=length(d);
        if(r<.52&&d.y>=0.){ink=.5+.5*sin(r*48.);ink=smoothstep(.35,.65,ink);if(i>0)ink=ink;break;}
      }
      return ink;
    }
    ${roughGLSL}${wareGLSL}
    // What the potter painted around the octopus. x: how much of the glaze.
    vec4 ornament(int kind,float a,float y,float seed,out vec3 ground,out vec3 slip,out float gloss){
      float ink=0.,s=a/tau;
      ground=clayTone(kind);slip=slipTone(kind);
      if(kind==0){
        gloss=.1;
        ink=band(y,.0,.1)+band(y,.15,.19)+band(y,2.03,2.07)+band(y,2.12,2.24)+band(y,2.44,2.6);
        ink=max(ink,scroll(vec2(s*22.,(y-1.76)/.24))*band(y,1.76,2.));
        // Rocks and weed grow in from the edge of the sea.
        float reef=.25+.17*noise(vec2(a*2.6+seed,1.))+.12*noise(vec2(a*7.+seed,5.));
        ink=max(ink,1.-cut(reef,y));
        ink-=.95*band(y,reef-.09,reef-.055)*step(.24,y);
        vec2 g=vec2(fract(s*9.+.1*seed)-.5,0.);
        float n=floor(s*9.+.1*seed),h=hash21(vec2(n,floor(seed)));
        float stalk=.35+.35*h,x=(g.x*.78)-.05*sin(7.*y+h*9.);
        float leaf=abs(x)-(.028+.05*pow(abs(sin(17.*y+(x>0.?0.:1.2))),2.))*sqrt(1.-sat((y-.3)/stalk));
        ink=max(ink,(1.-cut(0.,leaf))*step(y,.32+stalk)*step(.35,h));
      }else if(kind==1){
        // Red clay: tongues over the foot, a meander, and a band of dead leaves.
        gloss=.32;
        float tongue=abs(fract(s*26.)-.5)*2.;
        ink=band(y,.0,.07)+band(y,.12,.44)*(1.-cut(.62-.35*smoothstep(.36,.44,y),tongue));
        ink+=band(y,.47,.5)+band(y,.53,.545)+band(y,1.62,1.635)+band(y,1.66,1.69);
        ink+=band(y,1.72,1.94)*key(vec2(s*22.,(y-1.735)/.19));
        ink+=band(y,1.97,1.99);
        float leaf=length(vec2((fract(s*30.)-.5)*1.6,(y-2.09)*8.));
        ink+=(1.-cut(.46,leaf))+band(y,2.19,2.21)+band(y,2.26,2.6);
      }else{
        // Black ware with the figures laid on in bone white.
        gloss=.55;
        ink=band(y,1.72,1.96)*fans(vec2(s*24.,(y-1.72)*4.2));
        ink+=band(y,.3,.33)+band(y,.37,.385)+band(y,1.66,1.68)+band(y,1.98,1.99);
        float ray=abs(fract(s*18.)-.5)*2.;
        ink+=band(y,.07,.3)*(1.-cut(1.-(y-.07)/.23,ray));
        ink+=band(y,2.02,2.3)*scroll(vec2(s*14.,(y-2.02)/.28))+band(y,2.42,2.47);
        ink*=.84;
      }
      ink=clamp(ink,0.,1.);
      return vec4(ink);
    }
  `;
  const potted = {
    code: `${crowd} varying vec4 pot;varying vec3 out_;`,
    fragmentCode: clay,
  };
  casters.push(
    sheet(
      w,
      cast,
      56,
      58,
      /* glsl */ `
      stand(idx);
      float a=(st.x-.5)*tau,k=st.y*1.2;
      // Up the outside, over the lip, and down into the dark.
      // Many a lip is chipped.
      float chip=.02+.2*smoothstep(.62,.72,noise(vec2(cos(a),sin(a))*1.5+potSeed*1.3))*(idx==1?.45:1.);
      float top=${tall.toFixed(1)}-chip;
      float y=min(k,1.)*top,r=clayR(potKind,y);
      float lean=(clayR(potKind,y+.03)-clayR(potKind,y-.03))/.06;
      vec3 n=normalize(vec3(sin(a),-lean,cos(a)));
      float inner=smoothstep(1.,1.02,k);
      if(k>1.){
        y=top+.02*sin(min(1.,(k-1.)/.02)*pi)-max(0.,k-1.02)*2.8;
        r=clayR(potKind,y)-.055*inner;
        n=normalize(vec3(-sin(a),1.5-1.5*inner,-cos(a)));
      }
      if(st.y<=0.)r=0.;
      float b=a+potTurn;
      p=seat(vec3(r*sin(b),y,r*cos(b)));
      n.xz=vec2(cos(potTurn)*n.x+sin(potTurn)*n.z,cos(potTurn)*n.z-sin(potTurn)*n.x);
      out_=facing(n);
      pot=vec4(a,y,potSeed,inner);
      paint=vec3(float(potKind),r,step(distance(potPlace.xz,friezePot),.5));
    `,
      {
        ...potted,
        fragmentCode: clay + friezeGLSL,
        fragment: /* glsl */ `
      vec3 ground,slip,n=normalize(out_);
      float gloss,a=pot.x,y=pot.y;
      vec3 v=normalize(cameraPosition-at);
      if(pot.w>.5||dot(n,v)<-.35){gl_FragColor=vec4(veil(vec3(.004,.004,.005)*(1.+6.*smoothstep(2.1,2.5,y)),at),1.);return;}
      vec2 q=vec2(a*1.12,y);
      vec3 worn=ruin(q,pot.z);
      // What is written stands on a face the sea has left alone.
      float clean=paint.z>.5?sat(wordsTake.z*2.)*smoothstep(.55,.85,y)*(1.-smoothstep(1.6,1.75,y)):0.;
      worn*=1.-.85*clean;
      float ink=ornament(int(paint.x+.5),a,y,pot.z,ground,slip,gloss).x,wet=0.;
      ink*=1.-.8*worn.z;
      if(paint.z>.5&&wordsTake.z>0.){
        vec2 written=inscribed(int(paint.x+.5),a,y,ink);
        ink=written.x;wet=written.y;
      }
      vec3 c=mix(ground,slip,ink);
      // The wheel left its rings, time its cracks, the sea its crust.
      float stain_=fbm(q*vec2(1.7,3.1)+pot.z);
      c*=.62+.7*stain_;
      float grit=noise(q*34.);
      c=mix(c,mix(vec3(.16,.15,.115),vec3(.075,.1,.07),noise(q*5.))*(.4+.9*grit),.86*worn.y);
      // How the surface rises: rings of the wheel, lumps of the crust.
      float lump=noise(q*11.);
      vec2 rise=vec2(0.,.05*(1.-gloss)*cos(y*95.)*(1.-smoothstep(.006,.02,fwidth(y))));
      rise+=worn.y*.02*(vec2(noise(q*11.+vec2(.2,0.)),noise(q*11.+vec2(0.,.2)))-lump)*55.;
      // Barnacles: low cones of six worn plates, grown into one another and as
      // dirty as the crust they stand in.
      vec2 g=q*9.5;
      float small_=1.-smoothstep(.35,1.1,fwidth(g.x)+fwidth(g.y)),lives=0.;
      if(worn.y>.1&&small_>0.){
        vec2 c0=floor(g),in_=g-c0,to=vec2(1.);
        float a1=9.,a2=9.,h=0.;
        for(int i=-1;i<2;i++)for(int j=-1;j<2;j++){
          vec2 o=vec2(float(i),float(j));
          float k=hash21(c0+o+floor(pot.z));
          vec2 d=o+vec2(fract(k*13.),fract(k*29.))-in_;
          d*=vec2(1.,.8+.5*fract(k*71.));
          float l=dot(d,d);
          if(l<a1){a2=a1;a1=l;h=k;to=d;}else a2=min(a2,l);
        }
        a1=sqrt(a1);
        float plate=abs(sin(atan(to.y,to.x)*3.+h*20.));
        float edge=a1/(.34+.3*fract(h*57.))+.22*(.6-plate);
        lives=step(.3,h)*smoothstep(.12,.4,worn.y)*(1.-smoothstep(.8,1.05,edge))*smoothstep(.0,.1,sqrt(a2)-a1)*small_;
        vec3 shell=mix(vec3(.085,.085,.06),vec3(.2,.185,.14),fract(h*7.))*(.45+.55*plate)*(.6+.8*noise(q*70.));
        // The mouth is closed by plates of the same bone.
        shell*=1.-.4*smoothstep(.5,.36,edge);
        c=mix(c,shell,lives*.85);
        rise=mix(rise,-to/max(a1,.02)*(edge<.4?.4:-.6+.25*plate),lives*smoothstep(.02,.1,a1));
      }
      c*=1.-.96*min(1.,1.6*worn.x)*(1.-lives);
      n=roughen(n,at,q,rise);
      gloss*=(1.-.95*worn.y)*(1.-lives)*(.35+.9*stain_);
      // It stands in its own shade.
      c*=.3+.7*smoothstep(-.05,.6,y);
      // The light that finds the one that matters spills onto the writing.
      float found=paint.z>.5?sat(wordsTake.z*1.5)*(1.-wordsTake.y):0.;
      vec3 shine=lit(c,n,at,.5*gloss+wet,mix(18.,90.,max(gloss,wet)),.12);
      gl_FragColor=vec4(veil(shine+found*c*vec3(.95,.85,.66),at),1.);
    `,
      },
    ),
  );
  // Two small handles for the clay ones.
  casters.push(
    sheet(
      w,
      cast * 2,
      18,
      10,
      /* glsl */ `
      stand(idx/2);
      float hand=idx%2==0?1.:-1.,k=st.x,b=st.y*tau;
      float y0=1.72,y1=2.2,y=mix(y0,y1,k);
      float r0=clayR(potKind,y);
      vec2 c=vec2(r0+.3*pow(sin(pi*k),.7)-.02,mix(y,y+.1,sin(pi*k)));
      vec2 way=normalize(vec2(.3*cos(pi*k)*pi+(clayR(potKind,y1)-clayR(potKind,y0)),(y1-y0)));
      float t=.062;
      // Some have lost one.
      if(idx/2!=1&&fract(potSeed*.37+.5*hand)>.7)t=0.;
      vec3 q=vec3(c.x+way.y*cos(b)*t,c.y-way.x*cos(b)*t,1.4*sin(b)*t);
      vec3 n=vec3(way.y*cos(b),-way.x*cos(b),sin(b));
      q.x*=hand;n.x*=hand;
      q.xz=turn(-potTurn)*q.xz;n.xz=turn(-potTurn)*n.xz;
      p=t>0.?seat(q):vec3(0.,-60.,0.);
      out_=facing(n);
      pot=vec4(b,k,potSeed,0.);
      paint=vec3(float(potKind));
    `,
      {
        ...potted,
        fragment: /* glsl */ `
      vec3 c=mix(vec3(.02,.014,.012),vec3(.15,.14,.1),smoothstep(.45,.7,fbm(vec2(pot.y*5.+pot.z,pot.x*1.3)))*(.5+.6*noise(vec2(pot.y*60.,pot.x*9.))));
      gl_FragColor=vec4(veil(lit(c,normalize(out_),at,.25,40.,.12),at),1.);
    `,
      },
    ),
  );
  // Her ribs. They go on for ever, and some have given way.
  const timber = { code: '', fragmentCode: lightGLSL + hullGLSL };
  sheet(
    w,
    9,
    12,
    44,
    /* glsl */ `
    float step_=2.9,x=step_*(floor(cameraPosition.x/step_)+float(idx)-4.);
    float h=hash21(vec2(x+3.,salt)),long_=mix(.5,1.2,h);
    float a=(st.x-.5)*tau;
    // Broken off, not sawn.
    float k=st.y*(long_-.11*noise(vec2(cos(a)*1.9+x,sin(a)*1.9+h*9.))*st.y)*1.42-.1;
    vec2 c=vec2(-10.4+4.6*(1.-cos(k*1.35)),-.4+7.6*sin(k*1.35));
    vec2 way=normalize(vec2(4.6*sin(k*1.35),7.6*cos(k*1.35)));
    vec2 box=sign(vec2(cos(a),sin(a)))*pow(abs(vec2(cos(a),sin(a))),vec2(.45));
    float worn=1.-.25*noise(vec2(st.y*13.,h*31.));
    float fat=(.5*worn+.06)*(1.-.35*st.y)*(.7+.3*smoothstep(1.,.93,st.y))*step(st.y,.999);
    p=vec3(x+.5*h+box.x*fat*.8,c.y+(-way.x)*box.y*fat,c.x+way.y*box.y*fat);
    out_=normalize(vec3(box.x,-way.x*box.y,way.y*box.y));
    paint=vec3(st.y*long_*9.,a,h);
  `,
    {
      code: 'varying vec3 out_;',
      fragmentCode: `${lightGLSL}${hullGLSL} varying vec3 out_;`,
      fragment: /* glsl */ `
      float g=noise(vec2(paint.x*.8+paint.z*9.,paint.y*7.)),k=fbm(vec2(paint.x*2.,paint.y*1.7)+paint.z*30.);
      // Where she broke, the wood stands in splinters.
      float y=paint.y*5.+paint.z*40.,bite=1.-abs(2.*fract(y)-1.);
      if(st.y>1.-(.03+.1*noise(vec2(floor(y),paint.z*23.)))*(1.5-bite)*(1.-.4*sin(paint.y+paint.z*9.)))discard;
      vec3 c=mix(vec3(.022,.015,.011),vec3(.1,.07,.046),g*.7+.3*k);
      c=mix(c,mix(vec3(.05,.075,.045),dye[1]*.16,step(.72,noise(vec2(paint.x*.7,paint.z*9.)))),smoothstep(.5,.68,k));
      gl_FragColor=vec4(hull(c*1.5,normalize(out_+.5*(g-.5)),at,1.),1.);
    `,
    },
  );
  // What is left of her planking: the water shines in between.
  sheet(
    w,
    5 * 12,
    12,
    3,
    /* glsl */ `
    float step_=5.8,cell=floor(cameraPosition.x/step_)+float(idx/12)-2.,row_=float(idx%12);
    float h=hash21(vec2(cell+3.,salt+row_)),h2=hash21(vec2(row_*3.1,cell+salt));
    float x=mix(-.05+.42*step(.6,h2)*h,1.05-.45*step(h2,.35)*h,st.x);
    float k=.13+.108*(row_+.5*(h2-.5)+(st.y-.5)*(.5+.42*h)+.16*(noise(vec2(x*5.,h*20.))-.5)+(x-.5)*2.6*(h2-.5)*step(.6,h));
    vec2 c=vec2(-10.8+4.6*(1.-cos(k*1.35)),-.4+7.6*sin(k*1.35));
    p=vec3((cell+x)*step_,c.y,c.x-.1);
    if(fract(h*19.)<.32+.03*row_)p=vec3(0.,-60.,0.);
    paint=vec3((cell+x)*7.,st.y*3.,h);
    out_=normalize(vec3(.25*(h-.5),-.45*k,1.));
    // How long it is, for the splinters at its ends.
    alpha=1.1-.45*step(h2,.35)*h-.42*step(.6,h2)*h;
  `,
    {
      code: 'varying vec3 out_;',
      fragmentCode: `${lightGLSL}${hullGLSL} varying vec3 out_;`,
      fragment: /* glsl */ `
      float g=noise(vec2(paint.x*.6,paint.y*9.+paint.z*30.)),k=fbm(vec2(paint.x*.5,paint.y*.8)+paint.z*30.);
      if(k>.67)discard;
      // It tore along the grain: long splinters, each of its own length.
      float y=st.y*13.+paint.z*50.+.5*noise(vec2(paint.x*1.5,paint.z*9.));
      vec2 tear=vec2(noise(vec2(floor(y),paint.z*31.)),noise(vec2(floor(y)+40.,paint.z*17.)));
      float bite=1.-abs(2.*fract(y)-1.);
      vec2 left_=(tear*tear*.2+.05*noise(vec2(st.y*3.,paint.z*77.)))*(1.6-bite);
      float in1=st.x*alpha-left_.x,in2=(1.-st.x)*alpha-left_.y;
      if(min(in1,in2)<0.)discard;
      // A thick plank: light on its upper edge, dark below, seams along the grain.
      float px=fwidth(st.y),top=smoothstep(.8-px,.92,st.y),under=smoothstep(.22,.04,st.y);
      vec3 n=normalize(out_+vec3(0.,1.6*top-1.3*under+.5*(g-.5),0.));
      vec3 c=mix(vec3(.03,.022,.016),vec3(.13,.095,.062),g*.7+.3*k);
      c=mix(c,vec3(.045,.06,.04),smoothstep(.45,.6,k));
      c*=mix(1.,.35,smoothstep(.3,.12,bite)*(1.-smoothstep(.1,.3,px*13.)));
      gl_FragColor=vec4(hull(c,n,at,1.-.6*under),1.);
    `,
    },
  );
  // Weed between the ribs moves with the swell.
  sheet(
    w,
    66,
    3,
    26,
    /* glsl */ `
    float step_=.47,x=step_*(floor(cameraPosition.x/step_)+id-33.);
    float h=hash21(vec2(x*3.1,salt)),h2=hash21(vec2(salt,x*3.1+4.));
    float k=st.y;
    float z=-7.2-2.2*h;
    float ok=step(.35,noise(vec2(x*.9,salt)));
    float len=(1.4+3.2*h)*ok;
    float sway=sin(.7*swift+x*.8+2.2*k)+.4*sin(1.3*swift+3.*x+4.*k)+1.2*(mass.x-.3);
    p=vec3(x+h2+len*(.2*sway*k*k+.1*(h-.5)*k),len*k,z+.12*len*k*sin(3.*k+x));
    float broad=(.05+.05*h)*sin(pi*sqrt(k*.96+.03));
    p.x+=(st.x-.5)*2.*broad*(1.+.35*sin(k*23.+x));
    p.z+=.05*sin(9.*k+x)*(st.x-.5);
    if(ok<=0.)p=vec3(0.,-60.,0.);
    paint=vec3(h,k,0.);
  `,
    {
      ...timber,
      fragment: /* glsl */ `
      vec3 c=mix(vec3(.02,.05,.028),vec3(.11,.085,.03),paint.x*.8+.2*paint.y);
      c=mix(c,dye[1]*.12,step(.8,fract(paint.x*7.))*.7);
      c*=.6+.6*paint.y+.3*sin(st.x*pi);
      gl_FragColor=vec4(veil(lit(c,normalize(vec3(.2,.5,.8)),at,.05,20.,.6),at),1.);
    `,
    },
  );
  shark(w);
  // Motes in the light, and near ones that pass out of focus.
  scatter(
    w,
    900,
    /* glsl */ `
    float k=fract(id*.0742+swift*.012+.03*C.y);
    p=vec3(cameraPosition.x+17.*(fract(id*.85192-cameraPosition.x/17.)-.5),6.5*k-.1,5.-12.*fract(id*.17361));
    p.xy+=.5*A.xy+.3*D.xy;
    float near=smoothstep(2.,5.,p.z);
    size=.007+.011*fract(id*.734)+.02*near;
    paint=mix(vec3(.6,.95,1.),vec3(1.,.9,.6),.3);
    alpha=falloff(k)*(.16+.12*D.z+.25*lightBand(idx))*(1.-.65*near);
  `,
    { points: true },
  );
  return { casters, crowd };
}

// It has to swim past once in a while, or there would be no need to hide.
function shark(w) {
  const swim = /* glsl */ `
    uniform vec4 shark;
    varying vec3 out_;
    const float girths[12]=float[12](.0,.052,.085,.112,.126,.127,.116,.094,.066,.04,.022,.018);
    float girth_(float k){
      float x=clamp(k,0.,.9999)*11.;int i=int(x);
      float t=fract(x);t=t*t*(3.-2.*t)*.35+t*.65;
      return mix(girths[i],girths[i+1],t);
    }
    // k: from nose to tail. Its length is five and a half.
    vec3 body(float k,vec2 off){
      float wave=.36*k*k*sin(5.2*k-2.6*clock);
      float dw=.36*(2.*k*sin(5.2*k-2.6*clock)+5.2*k*k*cos(5.2*k-2.6*clock));
      vec2 way=normalize(vec2(-5.5,dw));
      vec3 q=vec3(2.7-5.5*k,off.y,wave);
      q.xz+=vec2(-way.y,way.x)*off.x;
      return q;
    }
    vec3 place(vec3 q){
      q.x*=shark.w<0.?-1.:1.;
      q.xz=turn(shark.w<0.?-.22:.22)*q.xz;
      return shark.xyz+q*abs(shark.w);
    }
  `;
  const skin = {
    code: swim,
    fragmentCode: `${lightGLSL} varying vec3 out_;`,
    fragment: /* glsl */ `
      vec3 n=normalize(cross(dFdx(at),dFdy(at)));
      if(dot(n,cameraPosition-at)<0.)n=-n;
      float k=paint.x,a=paint.y;
      vec3 c=vec3(.3,.41,.43);
      if(paint.z<.5){
        float belly=smoothstep(-.18,-.38,a+.12*noise(vec2(k*17.,3.))+.1*smoothstep(.2,.0,k));
        c=mix(c*(.85+.25*noise(vec2(k*60.,a*9.))),vec3(1.1,1.15,1.1),belly);
        float gill=0.;
        for(int i=0;i<5;i++)gill=max(gill,bell((k-.215-.017*float(i)-.02*a)*260.));
        c*=1.-.8*gill*smoothstep(.55,.2,abs(a+.02));
        // The mouth, turned down, and a round black eye.
        float m=bell((a+.42+.9*(k-.085)*(k-.085)*40.)*30.)*smoothstep(.13,.1,k)*smoothstep(.03,.05,k);
        c*=1.-.85*m;
        float e=length(vec2((k-.088)*5.5,(a-.1)*.42));
        c=mix(c,vec3(.004),1.-smoothstep(.034,.042,e));
        c+=vec3(.9)*bell(length(vec2((k-.085)*5.5,(a-.13)*.42))*120.);
      }
      gl_FragColor=vec4(veil(lit(c,n,at,.1,20.,.25),at),1.);
    `,
  };
  const here = 'if(shark.y<-20.)p=vec3(0.,-60.,0.);else p=place(p);';
  sheet(
    w,
    1,
    40,
    72,
    /* glsl */ `
    float a=st.x*tau,k=st.y*st.y*.35+st.y*.65,g=girth_(k)*5.5;
    p=body(k,vec2(cos(a)*g*.86,sin(a)*g*1.02-.05*g+.1*smoothstep(.12,0.,k)));
    paint=vec3(k,sin(a),0.);
    ${here}
  `,
    skin,
  );
  // Back fins, side fins and the tail, each a swept blade.
  sheet(
    w,
    7,
    12,
    12,
    /* glsl */ `
    // Where it grows, chord, span, sweep.
    const vec4 fins[7]=vec4[7](vec4(.38,.13,.78,.13),vec4(.27,.12,1.15,.17),vec4(.27,.12,1.15,.17),vec4(.93,.075,1.05,.17),vec4(.93,.06,.6,.11),vec4(.76,.045,.2,.05),vec4(.62,.06,.34,.07));
    vec4 f=fins[idx];
    float t=st.y,c=f.y*(1.-.86*pow(t,.8)),k=f.x-f.y*.5+f.w*pow(t,1.15)+c*st.x;
    float thick=.05*sin(pi*st.x)*(1.-t);
    float g=girth_(k)*5.5*.8,o=f.z*t;
    vec2 off=idx==0||idx==3||idx==5?vec2(thick,g+o):idx==4||idx==6?vec2(thick,-g-o):vec2((idx==1?1.:-1.)*(g*.8+o*.8),-.45*g-o*.55+thick);
    p=body(k,off);
    paint=vec3(k,0.,1.);
    ${here}
  `,
    skin,
  );
}
