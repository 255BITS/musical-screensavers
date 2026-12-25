import * as T from 'three';
import { batch, backdrop } from './stage.js';
import { ground } from './dahlia-tale.js';

// The garden behind the dahlia, long abandoned: the wall of a ruined abbey with the
// moon behind it. Its light falls through the broken windows on wet flagstones. Ivy,
// brambles and long grass have taken the rest. It repeats every 36.9 units, so the
// bird can walk along it for ever.
export const around = 36.9;
const bay = around / 6,
  low = ground.toFixed(2),
  ivy = 6200,
  creepers = 40,
  hung = 74;

const wallGLSL = /* glsl */ `
  uniform vec4 evening;   // side of the moon, and the color of its light
  uniform vec4 stage;     // where the bird stands and how dark its shadow is, where the feather is
  // The broken top, in courses of stone.
  float course(float c){
    float a=tau*c/60.;
    float top=5.1+1.15*sin(2.*a+salt)+.85*sin(5.*a+2.3*salt)+1.1*(hash21(vec2(mod(c,60.),floor(salt)))-.5);
    return floor(top/.41)*.41;
  }
  float wallTop(float x,float soft){
    float c=x/${(around / 60).toFixed(4)},k=floor(c);
    return mix(course(k),course(k+1.),smoothstep(1.-min(.9,soft),1.,c-k));
  }
  // A pointed arch, less than nothing inside.
  float arch(vec2 q,float wide,float spring){
    q.x=abs(q.x);
    return q.y<spring?q.x-wide:length(vec2(q.x+wide,q.y-spring))-2.*wide;
  }
  vec2 bayAt(float x,out float k){
    float b=mod(x,${around})/${bay.toFixed(3)};
    k=floor(b);
    // One of the six is a doorway.
    return vec2((b-k-.5)*${bay.toFixed(3)},mod(k+floor(salt),6.)<.5?${low}:-1.25);
  }
  float window_(vec2 q,float sill){return max(arch(q,1.2,1.9),sill-q.y);}
  float tracery(vec2 q,float k){
    float bars=min(abs(arch(vec2(abs(q.x)-.6,q.y),.56,1.5))-.05,abs(length(q-vec2(0.,2.98))-.45)-.05);
    bars=min(bars,max(abs(q.x)-.07,q.y-2.5));
    // Much of it has fallen.
    return bars+.5*smoothstep(.5,.62,noise(q*vec2(.8,.6)+k*7.3+salt));
  }
  // How much of the moon comes through the ruin to a place in the garden. x goes
  // with the garden.
  float moonlit(vec3 p,float wide){
    float far=max(0.,p.z+9.4),y=p.y+far*.44,x=p.x+far*.36*evening.x,k;
    float soft=wide+.035*far;
    vec2 b=bayAt(x,k);
    float d=window_(vec2(b.x,y),b.y);
    float open=(1.-smoothstep(-soft,soft,d))*smoothstep(-soft,soft,abs(b.x)-.02);
    return max(open,smoothstep(-soft,soft*2.,y-wallTop(x,.9)));
  }
`;

export function garden(w) {
  backdrop(
    w,
    /* glsl */ `
    ${wallGLSL}
    uniform vec4 beatAt;
    // Night, the moon in torn clouds, and what else is left of the abbey.
    vec3 beyond(vec3 ray,vec3 moon,float drift){
      float near=max(0.,dot(ray,moon)),up=sat((ray.y-.0)/.46);
      vec3 low_=evening.yzw*.14+dye[1]*.14+vec3(.008,.013,.024),high=vec3(.006,.009,.024)+dye[1]*.05+evening.yzw*.012;
      vec3 c=mix(low_,high,smoothstep(0.,.75,up));
      vec4 comb=fieldAt(neuralA,field2,8,ray.xy*vec2(4.,9.)+vec2(.014*clock,salt));
      vec2 cloud=vec2(ray.x*3.4+.022*clock,ray.y*9.)+salt;
      float bank=.6*noise(cloud+.5*comb.xy)+.28*noise(cloud*2.7+vec2(.05*clock,0.)+comb.zw)+.12*noise(cloud*7.1);
      float thick=smoothstep(.42,.72,bank);
      // The disc, with its seas.
      vec3 side=normalize(cross(moon,vec3(0.,1.,0.)));
      vec2 m=vec2(dot(ray,side),dot(ray,cross(side,moon)))/.088;
      float r=length(m),seas=noise(m*2.1+4.)*.6+.4*noise(m*5.3+salt);
      float disc=(1.-smoothstep(.97,1.,r))*step(0.,dot(ray,moon));
      vec3 face=(evening.yzw*.75+.25)*(.42+1.05*seas)*(1.1-.45*r*r);
      c+=face*disc*(1.-.82*thick);
      // Clouds light up around it.
      c+=evening.yzw*(.10*pow(near,7.)+.34*pow(near,46.))*(.35+1.1*thick*(1.-.5*bank))*(1.-disc);
      c=mix(c,c*.55,thick*(1.-pow(near,5.)));
      // Two rows of towers and bare woods, each in more mist.
      for(int i=0;i<2;i++){
        float k=float(i),high_=ray.y/max(.2,-ray.z),z=ray.x/max(.2,-ray.z)*(13.+8.*k)+drift*(.05+.05*k)+k*7.;
        float cell=floor(z),h=hash21(vec2(cell,k+2.)),u=abs(fract(z)-.5);
        float tower=h>.55?.11+.10*h+.11*max(0.,1.-u*5.)*step(.7,h)+.012*step(.5,fract(z*9.)):0.;
        tower*=step(u,.13+.1*h);
        float wood=.05+.045*noise(vec2(z*1.7,k))+.025*pow(noise(vec2(z*6.,5.)),2.)+.012*noise(vec2(z*31.,3.));
        float in_=smoothstep(.004,-.004,high_-.05*(1.-k)-max(wood,tower)+.035*k);
        vec3 haze=evening.yzw*(.055+.10*pow(near,4.))+dye[1]*.05;
        c=mix(c,mix(haze,vec3(.003,.004,.008),.35+.4*k),in_);
      }
      return c;
    }
    vec3 sky(vec3 ray,vec2 xy){
      vec3 o=cameraPosition;
      float down=(${low}-o.y)/min(-1e-3,ray.y);
      float wall=(-9.4-o.z)/min(-1e-3,ray.z);
      vec3 moon=normalize(vec3(.36*evening.x,.30,-1.)),light=evening.yzw;
      vec3 c;
      float reach;
      if(ray.y>-1e-3||down>wall){
        reach=wall;
        vec3 far=o+ray*wall,back=o+ray*(wall+.75/max(.2,-ray.z));
        float x=far.x+beatAt.z,k,k2,px=fwidth(far.y)+.004;
        vec2 b=bayAt(x,k),b2=bayAt(back.x+beatAt.z,k2);
        float top=wallTop(x,px*2.);
        float hole=window_(vec2(b.x,far.y),b.y),hole2=window_(vec2(b2.x,back.y),b2.y);
        float bars=tracery(vec2(b.x,far.y),k);
        float open=smoothstep(px,-px,hole),through=smoothstep(px,-px,hole2)*smoothstep(-px,px,bars);
        float over=smoothstep(-px,px,far.y-top);
        c=vec3(0.);
        float clear_=max(over,open*through);
        if(clear_>.001)c=beyond(ray,moon,beatAt.z);
        if(clear_<.999){
          // Blocks of stone, each with its own tone, stained by a hundred winters.
          float row=floor(far.y/.41);
          vec2 q=vec2(x/${(around / 40).toFixed(4)}+.5*mod(row,2.)+.18*hash21(vec2(row,4.)),far.y/.41);
          vec2 cell=floor(q),f=fract(q);
          cell.x=mod(cell.x,40.);
          vec2 fw=vec2(px*1.1,px*2.5);
          float joint=smoothstep(0.,.05+fw.x,min(f.x,1.-f.x))*smoothstep(0.,.09+fw.y,min(f.y,1.-f.y));
          joint=mix(joint,.85,smoothstep(.05,.2,px));
          float tone=hash21(cell+1.),stain=noise(vec2(x*.9,far.y*.33)),grain=noise(vec2(x,far.y)*7.)*.6+.4*noise(vec2(x,far.y)*19.);
          vec3 stone=mix(vec3(.066,.070,.086),vec3(.118,.104,.102),tone)*(.45+.75*grain)*(.35+.9*stain)*(.45+.55*joint);
          stone=mix(stone,vec3(.012,.03,.02),.6*smoothstep(.45,.75,noise(vec2(x*1.3,far.y*.8)+9.))*smoothstep(3.,-2.5,far.y));
          // Buttresses stand out between the windows.
          float e=${(bay / 2).toFixed(3)}-abs(b.x),butt=smoothstep(.62+px,.62-px,e+.08*step(1.6,far.y)+.1*step(3.1,far.y));
          stone*=mix(1.,1.35+.8*sign(b.x)*evening.x*smoothstep(.2,.6,e),butt);
          // The moulding around a window catches a little.
          stone*=1.+1.3*bell((hole-.17)*13.)-.6*bell((hole-.34)*9.);
          vec3 glow=light*(.11+.25*pow(max(0.,dot(ray,moon)),3.));
          c=mix(c,stone*(vec3(.30,.36,.5)+light*.55),1.-clear_);
          // Inside the opening we see how thick the wall is, and that side is lit.
          float jamb=open*(1.-over)*(1.-through);
          float faces=sat(.35-.8*sign(b.x)*evening.x);
          c=mix(c,(vec3(.02)+light*.42*faces)*(.4+.8*grain)*(.6+.4*joint),jamb*smoothstep(-px,px,bars)*.95);
          c=mix(c,stone*1.6+light*.05*smoothstep(.0,-.05,bars),open*(1.-over)*smoothstep(px,-px,bars));
          c+=glow*bell((far.y-top)/(.05+px))*(1.-over)*(1.-open)*.6;
        }
        // Mist lies at the foot of it.
        float mist=noise(vec2(x*.35-.05*clock,far.y*.8+.02*clock))*.7+.3*noise(vec2(x*1.1+.07*clock,far.y*1.7));
        c+=(light*.075+dye[1]*.02)*mist*smoothstep(1.6,-2.9,far.y);
      }else{
        reach=down;
        vec3 g=o+ray*down;
        float gx=g.x+beatAt.z,blur=fwidth(g.z)+fwidth(g.x);
        float lit=moonlit(vec3(gx,g.y,g.z),.06);
        vec3 cool=vec3(.10,.13,.20);
        // Grass that nobody has cut.
        float turf=noise(vec2(gx*5.,g.z*3.))*.5+.5*noise(vec2(gx*21.+.3*g.z,g.z*9.));
        vec3 grass=mix(vec3(.010,.026,.018),vec3(.035,.05,.024),turf)*(.4+.9*turf);
        c=grass*(cool*2.4+lit*light*3.2);
        float edge_=2.25+.16*(noise(vec2(gx*1.4,g.z))-.5)+.05*sin(gx*tau*5./${around});
        float path=smoothstep(edge_+.05,edge_-.05,abs(g.z+.3));
        if(path>0.){
          vec2 slab=vec2(gx*${(24 / around).toFixed(5)},(g.z+2.5)*.68);
          slab.x+=.5*mod(floor(slab.y),2.)+.3*hash21(vec2(floor(slab.y),7.));
          vec2 cell=floor(slab),e=fract(slab)-.5;
          cell.x=mod(cell.x,24.);
          float tone=hash21(cell+4.),half_=hash21(cell+9.);
          // Some are cut in two.
          if(half_>.6){e.x=(fract(e.x*2.+1.)-.5)*.5;tone=fract(tone*7.+floor((fract(slab.x))*2.)*.37);}
          float chip=.05*(noise(slab*vec2(9.,7.))-.5);
          vec2 room=vec2(half_>.6?.25:.5,.5),d=room-abs(e)+chip;
          d.x*=1.5;
          // Many are cracked across.
          float crack=abs(dot(e,normalize(vec2(tone-.5,.6*half_-.2)))+.14*(noise(slab*5.)-.5)+.1*(tone-.5));
          crack=mix(1.,smoothstep(.004,.02+blur*.5,crack),step(.5,fract(tone*5.)));
          float rim=min(d.x,d.y),seam=smoothstep(.018,.06+blur*.5,rim)*crack;
          float grit=noise(vec2(gx,g.z)*31.),wear=noise(vec2(gx,g.z)*3.1+tone*9.);
          grit=mix(grit,.5,smoothstep(.02,.07,blur));
          vec3 stone=mix(vec3(.045,.046,.055),vec3(.10,.088,.085),tone)*(.45+.7*wear)*(.75+.4*grit);
          float bevel=smoothstep(.13,.03,rim)*(d.y<d.x?-sign(e.y):-.4*sign(e.x)*evening.x);
          vec3 shone=stone*(cool*2.2+lit*light*(2.6+2.2*max(0.,bevel)));
          // They are wet: the moon runs along them.
          float wet=smoothstep(.35,.7,wear+.25*(1.-smoothstep(.0,.2,rim)));
          vec3 mirror=reflect(ray,normalize(vec3(.05*(wear-.5)+.09*(grit-.5)*(1.-wet),1.,.10*(tone-.5)+.05*(wear-.5))));
          float hit=max(0.,dot(normalize(mirror*vec3(1.,.62,1.)),moon));
          shone+=light*(.05+lit)*(.55*wet*pow(hit,42.)+.17*pow(hit,9.))*(.5+.9*wet);
          c=mix(c,mix(grass*.6*(cool*2.+lit*light*2.4),shone,seam),path);
        }
        // Black soil along the wall.
        c=mix(c,vec3(.008,.007,.009)*(.6+.8*turf),smoothstep(-7.0,-7.8,g.z+.5*noise(vec2(gx*2.,1.))));
        vec2 s=vec2(g.x-stage.x,g.z);
        // Fallen petals.
        vec2 q=vec2(gx,g.z)*1.95,at=floor(q);
        float r=hash21(vec2(mod(at.x,72.),at.y)+salt);
        vec2 f=turn(r*40.)*(fract(q)-.3-.4*vec2(r,fract(r*7.)));
        float petal=smoothstep(.02,-.02,length(f*vec2(1.,1.9))-.15)*step(.84,r)*smoothstep(-7.,-5.,g.z);
        c=mix(c,mix(dye[0],dye[1],fract(r*31.))*(.10+.2*f.x+.55*lit*light),petal);
        // Shadows come toward us.
        c*=1.-.8*stage.y*bell(.62*length((s-vec2(0.,.35))*vec2(1.,1.35)));
        float along_=s.y+.2;
        c*=1.-.55*stage.y*bell((s.x+.36*evening.x*along_)/(.8+.45*along_))*smoothstep(-.2,.8,along_)*exp(-.16*max(0.,along_));
        c*=1.-.5*bell(2.6*length(vec2(g.x-stage.z,g.z-.95)))*stage.w;
        float mist=noise(vec2(gx*.35-.05*clock,.02*clock+g.z*.3))*.7+.3*noise(vec2(gx*1.1+.07*clock,g.z*.7));
        c+=(light*.075+dye[1]*.02)*mist*smoothstep(1.,-9.4,g.z);
      }
      // The light stands in the damp air, from every window down to the ground.
      float shaft=0.,from=max(1.,(-1.5-o.z)/min(-.05,ray.z));
      for(int i=0;i<5;i++){
        float t=mix(from,reach,(float(i)+.5)/5.);
        vec3 p=o+ray*t;
        shaft+=moonlit(vec3(p.x+beatAt.z,p.yz),.42)*step(-9.4,p.z)*smoothstep(4.6,1.,p.y);
      }
      float smoke=.55+.9*noise(vec2(xy.x*2.3-.03*clock,xy.y*3.-.05*clock));
      c+=light*(.013+.004*mass.x)*shaft*smoke;
      return c;
    }
  `,
  );
  // Ivy on the stone, and creepers that hang from it across the windows.
  batch(
    w,
    new T.PlaneGeometry(1, 1, 5, 2),
    ivy + creepers * hung,
    /* glsl */ `
    float r=hash21(vec2(id,1.7)),k=hash21(vec2(id,5.3)),q=hash21(vec2(id,9.1)),keep=1.,b0;
    vec3 c,n=normalize(vec3(.9*(q-.5),.5,1.));
    float x,shade_=0.;
    if(gl_InstanceID<${ivy}){
      x=r*${around};
      float top=wallTop(x,.3);
      float y=mix(${low},top+.12,pow(k,.75));
      vec2 b=bayAt(x,b0);
      // It climbs the buttresses and crowns the top.
      float grows=noise(vec2(x*.55+salt,y*.4))+.42*smoothstep(1.3,.2,${(bay / 2).toFixed(3)}-abs(b.x))+.5*smoothstep(.9,0.,top-y)-.12*smoothstep(-1.,4.,y);
      keep=smoothstep(.62,.7,grows)*step(.02,window_(vec2(b.x,y),b.y));
      c=vec3(x,y,-9.25+.4*q*q);
      shade_=smoothstep(.5,0.,top-y);
    }else{
      float strand=floor((id-${ivy}.)/${hung}.),s=mod(id-${ivy}.,${hung}.)/${hung}.;
      float h=hash21(vec2(strand,3.1)),h2=hash21(vec2(strand,8.7));
      x=(strand+2.2*h)*${(around / creepers).toFixed(4)};
      vec2 b=bayAt(x,b0);
      float in_=1.2-abs(b.x),top=wallTop(x,.3);
      float from=in_>0.?min(top,1.9+sqrt(max(0.,5.76-sq(abs(b.x)+1.2)))):top;
      float y=from-s*(.5+4.2*h2*h2);
      keep=step(${low},y)*step(s,1.);
      x+=.13*sin(y*2.3+strand)+.10*s*s*sin(.8*swift+strand)+.12*(q-.5);
      c=vec3(x,y,-9.1+.2*q);
      n=normalize(vec3(q-.5,.2,1.));
      shade_=.35;
    }
    c.x=mod(c.x-beatAt.z+${around / 2},${around})-${around / 2};
    float px=st.x,y=st.y*2.-1.,size=(.10+.14*r)*keep;
    vec3 way=normalize(cross(n,vec3(sin(id),cos(id*1.7),.3)));
    way.y-=.7;
    way=normalize(way);
    vec3 side=normalize(cross(n,way));
    float breeze=.09*sin(1.3*swift+c.x*.8+q*6.)+.12*pluck[idx%12]*q;
    // Five points to a leaf: two at the stalk, two broad ones, and the tip.
    float lobe=px<.1?.62:px<.3?.74:px<.5?1.:px<.7?.50:px<.9?.26:0.;
    float ahead=abs(y)*(px<.1?-.16:px<.3?.02:px<.5?.16:0.);
    p=c+way*size*(px+ahead-.3)+side*size*.52*y*lobe+n*size*(.20*abs(y)*lobe-.34*px*px+breeze*px);
    paint=mix(vec3(.010,.022,.018),vec3(.030,.050,.028),q);
    paint=mix(paint,vec3(.075,.014,.018),smoothstep(.72,.9,noise(vec2(c.y*.5,x*.4)+3.)+.25*q));
    alpha=shade_;
    if(keep<.01)p=vec3(0.,0.,99.);
  `,
    {
      order: -5,
      code: `${wallGLSL}uniform vec4 beatAt;`,
      fragmentCode: 'uniform vec4 evening;',
      fragment: /* glsl */ `
      vec3 n=normalize(cross(dFdx(at),dFdy(at)));
      if(n.z<0.)n=-n;
      float y=st.y*2.-1.,fine=1.-smoothstep(.10,.32,fwidth(st.x)+.5*fwidth(st.y));
      // It bulges between its veins, and the veins are pale.
      float rib=abs(fract(st.x*3.2-abs(y)*1.5+.2)-.5)*2.;
      n=normalize(n+fine*.55*vec3(y*(rib-.4),.6*(rib-.5),0.));
      float key=sat(dot(n,normalize(vec3(.4*evening.x,.85,.2)))),eye_=sat(dot(n,normalize(cameraPosition-at)));
      float vein=max(bell(y*8.),.7*bell((1.-rib)*4.))*fine;
      float deep=mix(1.,.45+.75*smoothstep(0.,.75,abs(y)+.55*st.x),.5+.5*fine);
      vec3 c=paint*(vec3(.30,.38,.52)+evening.yzw*(1.5*key+2.6*alpha*key))*deep*(1.+.8*vein);
      c+=evening.yzw*(.05*pow(key,5.)+.010*vein)*fine;
      // Wax: it shines where it turns away.
      c+=evening.yzw*.05*sq(1.-eye_)*key;
      c+=evening.yzw*.022*smoothstep(1.6,-2.9,at.y);
      gl_FragColor=vec4(c,1.);`,
    },
  );
  border(w);
}

// How the moon lights a leaf.
export const leafLight = /* glsl */ `
    vec3 n=normalize(cross(dFdx(at),dFdy(at))),eye=normalize(cameraPosition-at);
    if(dot(n,eye)<0.)n=-n;
    float thin=1.-sat(dot(n,eye));
    vec3 c=paint*(vec3(.2,.24,.32)+evening.yzw*(.9*sat(dot(n,normalize(vec3(.5*evening.x,.8,.25))))+1.3*thin*thin));`;

// Brambles and dead stalks at the foot of the wall, and long grass everywhere.
function border(w) {
  const code = `${wallGLSL}uniform vec4 beatAt;
    float wrap_(float x){return mod(x-beatAt.z+${around / 2},${around})-${around / 2};}`;
  // A blade is a gutter: one side in the light, the other in its own shade, dark at
  // the foot, and it thins out to nothing.
  const blade = `
    float side_=mix(.5,smoothstep(.25,.75,st.x),1.-smoothstep(.25,.8,fwidth(st.x)));
    gl_FragColor=vec4(paint*(.5+1.05*side_)*(.35+.65*smoothstep(0.,.35,st.y)),1.);`;
  // Brambles: long arcs with thorns.
  batch(
    w,
    new T.PlaneGeometry(1, 1, 2, 88),
    46,
    /* glsl */ `
    float r=hash21(vec2(id,2.3)),k=hash21(vec2(id,6.1)),q=hash21(vec2(id,4.7)),s=uv.y;
    float cx=wrap_(id*${(around / 46).toFixed(4)}+r),way=q<.5?-1.:1.;
    float wide=1.5+2.6*k,tall=1.1+2.5*r*r+.4*q;
    float sway=.05*sin(.7*swift+id);
    p=vec3(cx+way*wide*s*(1.+sway),${low}+tall*sin(pi*(.12+.82*s))*(.55+.45*s)-.4*tall*(1.-s)*.3+.12*sin(s*13.+id),-8.3+1.6*q-.8*s*k);
    float x=uv.x*2.-1.;
    // A thorn now left, now right.
    float t=s*22.+.3*id,f=fract(t),odd=mod(floor(t),2.)*2.-1.;
    float thorn=step(0.,x*odd)*max(0.,1.-abs(f-.4)*4.5)*.085;
    float thick=.030*(1.-.75*s)+.006;
    p.y+=x*(thick+thorn);p.x+=.3*x*thick+.5*thorn*x;
    paint=mix(vec3(.030,.012,.016),vec3(.05,.035,.03),r);
    alpha=.5+.5*x;`,
    {
      order: -3,
      code,
      fragmentCode: 'uniform vec4 evening;',
      fragment: 'gl_FragColor=vec4(paint*(vec3(.25,.3,.4)+evening.yzw*1.5*alpha),1.);',
    },
  );
  batch(
    w,
    new T.PlaneGeometry(1, 1, 1, 5),
    1300,
    /* glsl */ `
    float r=hash21(vec2(id,2.3)),k=hash21(vec2(id,6.1)),q=hash21(vec2(id,4.7)),s=uv.y;
    float x=(floor(r*46.)+.5+1.1*(hash21(vec2(id,8.8))-.5))*${(around / 46).toFixed(4)},cx=wrap_(x);
    float tall=(.5+1.1*q*q)*(1.+.12*A.x)*(.6+.6*noise(vec2(x*.8,salt)));
    float lean=(k-.5)*1.1+.1*sin(1.2*swift+x)+.1*pluck[idx%12]*q;
    p=vec3(cx+lean*tall*s*s+(uv.x-.5)*(max(.045*(1.-.85*s),.013)+.05*bell((s-.86)*11.)*step(.6,q)),${low}+tall*s*(1.-.22*abs(lean)*s),-8.2+1.5*k);
    float light=moonlit(vec3(x,p.y,p.z),.1);
    paint=mix(vec3(.012,.022,.018),vec3(.055,.045,.034),q)*(.35+.9*s)*(vec3(.24,.3,.42)+evening.yzw*light*1.9);
    `,
    { order: -2, code, fragment: blade },
  );
  batch(
    w,
    new T.PlaneGeometry(1, 1, 1, 3),
    11000,
    /* glsl */ `
    float r=hash21(vec2(id,1.3)),k=hash21(vec2(id,7.1)),q=hash21(vec2(id,3.9)),s=uv.y;
    // Along both sides of the path, in its joints, and over the lawn behind and before it.
    float z=id<2600.?-2.55-.35*k*k:id<4400.?1.85+.4*k*k:id<7600.?mix(-7.6,-2.6,k):id<10400.?mix(2.,5.,k):(floor(k*4.)+.0)/.68-2.5+.05*q;
    float x=r*${around},cx=wrap_(x);
    z-=.05*sin(x*tau*5./${around});
    float tuft=noise(vec2(x*1.1,z*1.4)+salt);
    float tall=(.09+.42*q*q)*(.25+1.5*tuft*tuft)*(1.+.2*A.x)*mix(1.,.6,smoothstep(1.,5.,z));
    if(id>=10400.)tall=.05+.1*q*tuft;
    float bend=(q-.5)*1.5+.2*sin(1.1*swift+x*1.3+z);
    p=vec3(cx+tall*bend*s*s+(uv.x-.5)*max(.024*(1.-.85*s),.0016*distance(cameraPosition,vec3(cx,0.,z))),${low}-.01+tall*s*(1.-.2*abs(bend)*s),z);
    float light=moonlit(vec3(x,p.y,z),.1);
    paint=mix(vec3(.012,.028,.019),vec3(.052,.056,.032),q)*(.3+1.*s)*(vec3(.24,.3,.44)+light*evening.yzw*3.2*(.4+.8*s));
    if(abs(cx)>17.8)p=vec3(0.,0.,99.);`,
    { order: -2, code, fragment: blade },
  );
}

// What carries the flower: a thorned stalk with leaves. As the bird rises it parts
// into two legs (the rods of dahlia-tale.js), and only then is it gone.
export function stalk(w, extras) {
  const uniforms = `${extras}uniform float stem;`;
  const light = leafLight;
  batch(
    w,
    new T.CylinderGeometry(1, 1, 1, 10, 60, true),
    1,
    /* glsl */ `
    float s=position.y+.5,grown=sprout.y;
    vec3 foot=vec3(.25,${low}-.1,-.9),head=vec3(0.,sprout.z-.1,-.35);
    head=mix(foot,head,smoothstep(0.,.8,grown));
    p=mix(foot,head,s)+vec3(.28*sin(pi*s),0.,-.35*sin(pi*s))*grown;
    float t=s*13.,a=atan(position.z,position.x);
    float thorn=max(0.,1.-abs(fract(t)-.5)*5.)*pow(max(0.,cos(a-2.4*floor(t))),6.);
    p.xz+=position.xz*(mix(.15,.1,s)+.16*thorn)*smoothstep(0.,.3,grown)*stem;
    paint=mix(vec3(.03,.05,.03),vec3(.07,.035,.045),s);
    if(grown*stem<.01)p=vec3(0.,0.,99.);`,
    { order: 0, code: uniforms, fragmentCode: 'uniform vec4 evening;', fragment: `${light}gl_FragColor=vec4(c,1.);` },
  );
  batch(
    w,
    new T.PlaneGeometry(1, 1, 14, 8),
    7,
    /* glsl */ `
    float grown=smoothstep(0.,1.,sprout.y*1.5-.07*id)*smoothstep(.1*id,.4+.08*id,stem),s=.1+.115*id,x=st.x,y=st.y*2.-1.;
    float a=2.4*id+.5,size=(1.75-.13*id)*grown;
    vec3 foot=vec3(.25,${low}-.1,-.9),head=vec3(0.,sprout.z-.1,-.35);
    vec3 root=mix(foot,head,s*sprout.y)+vec3(.28*sin(pi*s),0.,-.35*sin(pi*s));
    vec3 out_=vec3(cos(a),0.,.75*sin(a)+.2);
    out_=normalize(out_);
    vec3 side=vec3(-out_.z,0.,out_.x);
    // Torn at the edge.
    float wide=pow(max(0.,sin(pi*pow(x,.75))),.85)*(.30+.06*abs(sin(x*21.+id))+.02*sin(x*57.));
    p=root+out_*size*x+vec3(0.,size*(.55*x-.95*x*x+.05*sin(1.1*swift+id)*x+.16*y*y*wide*2.),0.)+side*size*wide*y;
    p.y=max(p.y,${low}+.03);
    paint=mix(vec3(.018,.036,.026),vec3(.06,.06,.03),x*.6+.15*C.x);
    alpha=y;
    if(grown<.01)p=vec3(0.,0.,99.);`,
    {
      order: 0,
      code: uniforms,
      fragmentCode: 'uniform vec4 evening;',
      fragment: `${light}
      float rib=bell(alpha*18.)+.5*bell((abs(fract(st.x*7.-abs(alpha)*2.)-.5)-.5)*9.);
      gl_FragColor=vec4(c*(1.+.45*rib),1.);`,
    },
  );
}

// The feather that falls and stands in the ground until the wind takes it.
export function dropped(w, extras, silk) {
  batch(
    w,
    new T.PlaneGeometry(1, 1, 46, 16),
    1,
    /* glsl */ `
    float x=st.x,y=st.y*2.-1.,eye=max(0.,(x-.28)/.72);
    float wide=.014+.36*outline(eye,1.)*smoothstep(-.02,.62,eye)*step(.001,eye);
    p=vec3(x*2.,y*wide+.09*sin(2.6*x),.12*sin(3.*x)+.12*wide*y*y+.03*sin(2.*clock+4.*x));
    st=vec2(eye,uv.y);
    wave=0.;edgeLight=.5;
    // Once it stands, it too opens its eye.
    eyespot=vec4(1.,1.,1.,watch.w);
    paint=x<.29?mix(vec3(.06,.05,.03),vec3(.3,.28,.24),sat(1.4-sprout.y*2.-stage.w)):ramp(.4+.3*eye);
    alpha=x<.29?0.:1.;
    p=(plume*vec4(p,1.)).xyz;
    if(sprout.w<.01)p=vec3(0.,0.,99.);`,
    {
      order: 2,
      code: `${extras}uniform vec4 stage;uniform mat4 plume;`,
      fragmentCode: silk,
      fragment: 'gl_FragColor=vec4(alpha<.5?paint*.4:silk(st,at,paint,1.),1.);',
    },
  );
}
