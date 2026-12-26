import { nest } from './tessera-story.js';
import { high } from './tessera-tiles.js';
import { across, upwards } from './tessera-forms.js';

// Shared by the wall and by the animals that leave it, so nothing changes in
// the moment when a tile comes loose.
export const skin = /* glsl */ `
  const vec2 period=vec2(2.,${2 * high});
  uniform highp sampler2DArray shapes,inks,forms,formInks;
  uniform highp sampler2D away;      // who has left the ball, by tile
  uniform vec3 coat[6];              // pale, its second, dark, its second, accent, wire
  uniform vec4 airs[4];              // zenith, horizon, shallows, deep
  uniform vec4 pairs;                // the tiles, large animal, flying animal, how far the wall has gone
  uniform vec4 click[4];             // where a tile fell home, and how long ago
  uniform vec4 craft;                // enamel, wood, woodcut
  uniform vec3 lamp;

  vec2 cmul(vec2 a,vec2 b){return vec2(a.x*b.x-a.y*b.y,a.x*b.y+a.y*b.x);}
  vec2 cdiv(vec2 a,vec2 b){return vec2(a.x*b.x+a.y*b.y,a.y*b.x-a.x*b.y)/dot(b,b);}
  // Distance to the shared edge, + in the pale animal, and height of the cushion.
  vec2 shapeAt(vec2 l,float pair){
    return textureLod(shapes,vec3(l/period,floor(pair+.5)),0.).xy;
  }
  // Distance to the edge of the large animal, + inside.
  float formAt(vec2 L,float who){
    vec2 box=vec2(${across.toFixed(1)},${upwards.toFixed(1)});
    return textureLod(forms,vec3(L/box+.5,floor(who+.5)),0.).x-length(max(abs(L)-.5*box+.01,0.));
  }
  struct Tile{float d,h;bool pale;vec2 home,name,q,slope;};
  Tile tileAt(vec2 l,float pair){
    Tile t;
    vec2 s=shapeAt(l,pair);
    t.d=s.x;t.h=s.y;t.pale=s.x>0.;
    vec2 u=l/period;
    ivec2 size=textureSize(shapes,0).xy;
    ivec2 cell=min(ivec2(fract(u)*vec2(size)),size-1);
    int code=int(texelFetch(shapes,ivec3(cell,int(pair+.5)),0).z+.5);
    t.home=t.pale?(floor(u)+vec2(code&1,(code>>1)&1))*period
      :(floor(u-.5)+vec2((code>>2)&1,(code>>3)&1))*period+.5*period;
    t.name=t.home;
    t.q=l-t.home;
    const float e=.011;
    t.slope=vec2(shapeAt(l+vec2(e,0.),pair).y-shapeAt(l-vec2(e,0.),pair).y,
      shapeAt(l+vec2(0.,e),pair).y-shapeAt(l-vec2(0.,e),pair).y)/(2.*e);
    return t;
  }
  // The same tile has one name on both sides of the seam of the whirlpool.
  vec2 named(vec2 home,vec2 factor){
    vec2 once=tau*vec2(-factor.y,factor.x);
    return home-once*floor(dot(home,once)/dot(once,once)+.137);
  }
  bool gone(Tile t){
    ivec2 i=ivec2(floor(t.name/period+.01))&15;
    vec4 v=texelFetch(away,i,0);
    return (t.pale?v.x:v.y)>.5;
  }

  vec3 gild(vec3 r,vec3 metal){
    float s=.5+.5*sin(4.6*r.y+2.7*r.x+.21*swift);
    float t=.5+.5*sin(11.*r.x-6.*r.y+.13*swift);
    return metal*(.2+.95*s*s+.35*t*s)+vec3(1.,.9,.7)*pow(sat(r.z*.5+.5*s),24.)*.6;
  }
  // Colors laid over a tile: base, second, how much. And how bright its wire is.
  vec3 over_=vec3(0.),second_=vec3(0.);
  float much=0.,wired=1.,spice=1.,hush=0.,stir=0.;
  vec3 paint(Tile t,float pair,float px,mat3 frame,vec3 at){
    vec2 id=t.name*vec2(.5,.625);
    float dice=hash21(id+salt);
    vec4 f=fieldAt(neuralA,field1,16,id*.39+salt);
    vec4 g=fieldAt(neuralB,field2,8,t.name*.21+at.xy*.12+.05*swift);
    int lane=int(12.*dice);
    float ring_=0.,flash=0.;
    for(int i=0;i<4;i++){
      if(click[i].w<.5)continue;
      float r=length(at.xy-click[i].xy),a=click[i].z;
      ring_+=bell(2.6*(r-4.6*a))*exp(-1.7*a);
      flash+=exp(-7.*a)*(1.-smoothstep(.5,1.1,r));
    }
    // Woodgrain, or the brush in the glaze.
    float lean_=t.pale?.35:-.5;
    vec2 w=turn(lean_+.7*(dice-.5))*t.q;
    float grain=noise(vec2(w.x*3.+9.*dice,w.y*46.+3.*noise(w*vec2(2.,5.)+17.*dice)));
    float rings=.5+.5*sin(w.y*34.+7.*noise(w*vec2(1.3,2.6)+31.*dice));
    vec4 k=textureLod(inks,vec3((t.home+t.q)/period,pair),max(0.,log2(px*512.)-.45));
    vec3 base=t.pale?coat[0]:coat[2],second=t.pale?coat[1]:coat[3];
    base=mix(base,second,sat((t.pale?.13:.24)+.3*f.x+.16*g.x));
    base*=1.+.16*f.y+.12*(dice-.5);
    base=mix(base,coat[4],(t.pale?.07:.05)*sat(f.z));
    base=mix(base,over_*(.85+.3*dice+.16*f.y),much);
    second=mix(second,second_,much);
    base=mix(base,second*(1.+.3*f.w),k.g);
    k.r*=1.-.92*hush;
    float cushion=1.-exp(-7.*t.h);
    // Glaze is deep in the middle of a cell and thin along the wires.
    base*=mix(1.,mix(.62,1.2,cushion),craft.x*.9);
    base*=mix(1.,.62+.42*rings+.28*grain,craft.y*.85);
    base=mix(base,coat[4]*(t.pale?1.:1.25),k.b*spice);
    float bandlight=beat(lane);
    base*=1.+stir*bandlight;
    float swell=(.75+.55*bandlight);
    vec2 s=t.slope*7.*exp(-7.*t.h)*.115*swell;
    // Cut lines catch the light on one side.
    vec3 n=normalize(frame*vec3(-s,1.));
    vec3 v=normalize(cameraPosition-at),l=lamp-at;
    float far=dot(l,l);
    l*=inversesqrt(far);
    float diffuse=sat(dot(n,l)*.8+.2);
    float light=.19+1.72*diffuse*(1.3/(1.+.052*far))+.07*lightLevel.x;
    vec3 half_=normalize(l+v);
    float nh=sat(dot(n,half_));
    vec3 ink=t.pale?mix(coat[2]*.35,vec3(.09,.035,.02),.6):mix(coat[5],coat[0],.25)*1.05;
    // The burin: lines that follow the outline and swell in the shade.
    float cut=.5+.5*cos(t.h*205.);
    float shade=(.35+.5*sat(1.1-1.2*diffuse))*exp(-9.*t.h);
    float hatch=smoothstep(-.12,.12,shade-cut)*(1.-smoothstep(.004,.01,px));
    base=mix(base,ink,craft.z*hatch*.62*(1.-k.b));
    vec3 c=base*light;
    c*=mix(1.,.55+.45*smoothstep(0.,.09,t.h),1.);
    c=mix(c,ink*(t.pale?.7+.3*light:.35+.8*light),k.r);
    float gloss=(craft.x*.75+craft.y*.3+craft.z*.06)*(1.-.75*hush);
    c+=vec3(1.,.93,.82)*gloss*(pow(nh,110.)*.7+pow(nh,14.)*.05);
    c+=base*gloss*.3*pow(1.-sat(dot(n,v)),3.);
    c+=coat[5]*craft.x*.1*step(.985,hash21(floor(t.q*170.)+dice))*sat(1.-px*90.)*(.3+bandlight);
    // The wire between the two. Both sides share it.
    float wide=.0135+.003*bandlight;
    float wire=(1.-smoothstep(wide-px,wide+px,abs(t.d)))*wired;
    vec3 wn=normalize(frame*vec3(normalize(t.slope+1e-5)*(t.pale?-1.:1.)*(1.-abs(t.d)/wide)*.9,.8));
    vec3 metal=gild(reflect(-v,wn),coat[5])*(.35+.8*light);
    metal+=coat[5]*(1.5*ring_*(1.-.8*hush)+2.4*flash+.35*bandlight*glintHit.x);
    c=mix(c,metal,wire);
    c+=coat[5]*(.5*ring_*bell(9.*t.d)+.3*flash)*(1.-.75*much);
    return c;
  }

  // A large animal is made of small ones. Those in it are light, those round it lie back
  // in one deep color, and those of the one we follow are gold.
  // F: distance to its edge. body_: 1 inside. k: how far one may see it yet.
  vec3 cloth(Tile f,vec2 L,float F,float inner,float outer,float body_,float gold,float k,float px,mat3 frame,vec3 at){
    vec3 yellow=mix(coat[5],vec3(1.,.72,.2),.6)*1.3;
    vec3 lit=f.pale?coat[0]*1.05:mix(coat[1],coat[4],.22)*.85,lit2=f.pale?coat[1]:mix(coat[1],coat[4],.6)*.7;
    vec3 deep_=mix(coat[2],coat[3],.22)*1.15;
    vec3 dim=deep_*(f.pale?1.12:.82),dim2=deep_*(f.pale?.95:.7);
    vec3 warm=f.pale?yellow:mix(coat[4],yellow,.45),warm2=f.pale?mix(coat[4],yellow,.45):yellow*.6;
    over_=mix(mix(dim,lit,body_),warm,gold);
    second_=mix(mix(dim2,lit2,body_),warm2,gold);
    much=max(k,gold);
    wired=mix(1.,mix(.1,.6,body_),k);
    spice=mix(mix(1.,.2*body_,k),.4,gold);
    hush=k*(1.-body_);
    stir=.35*k*body_;
    vec3 c=paint(f,inner,px,frame,at);
    much=0.;wired=1.;spice=1.;hush=0.;stir=0.;
    if(k*body_>0.){
      // The large drawing, over all of them.
      vec4 ink=textureLod(formInks,vec3(L/vec2(${across.toFixed(1)},${upwards.toFixed(1)})+.5,floor(outer+.5)),max(0.,log2(px/${nest}.*410.)-.2));
      ink*=k*body_;
      c*=mix(1.,mix(.55,1.16,1.-exp(-16.*max(F,0.))),k*body_);
      c=mix(c,c*(coat[1]*1.05+.04),ink.g*.85);
      c=mix(c,(coat[4]+.02)*(.55+.6*dot(c,vec3(.33))),ink.b*.92);
      c=mix(c,coat[2]*.25,min(1.,ink.r*1.4)*.92);
    }
    return c;
  }
`;

// The wall, the sky behind it, and the ball.
export const wall = /* glsl */ `
  uniform float tanHalf;
  uniform vec4 grid;                 // middle and size of the large tiles, how far one sees them
  uniform vec4 seat;                 // place of the one we follow: tile, how far its gold has run, is it home
  uniform vec4 slip;                 // how the small tiles are shifted in the large one
  uniform float night,flow;          // and the wind of the flight
  uniform float hollow;              // the large one in the middle has left
  uniform vec4 globe,spin;           // center, radius / shell, shift, tilt, light within
  uniform vec4 ballCoil,leadAt;

  // The open sky above and the sea below.
  vec3 air(vec2 p){
    float y=p.y/4.+.3;
    vec4 f=fieldAt(neuralA,field3,8,p*.4+vec2(.05*swift+.3*flow,0.));
    vec3 sky=mix(airs[1].rgb,airs[0].rgb,smoothstep(.0,1.05,y+.07*f.x));
    vec2 w=p*vec2(.42,1.05)+vec2(.04*swift+.42*flow+salt,.2*f.y);
    float cloud=fbm(w),lit=fbm(w+vec2(-.12,.22));
    vec2 sun=(p-vec2(2.7,-.1))*vec2(1.,1.15);
    float away_=length(sun);
    sky+=airs[1].rgb*(.55*exp(-1.1*away_)+.5*exp(-4.*max(0.,away_-.5)));
    sky=mix(sky,vec3(1.,.93,.74)*1.25,smoothstep(.52,.5,away_));
    float veil=smoothstep(.43,.55,cloud);
    vec3 white=mix(airs[1].rgb,vec3(1.,.96,.9),.65)*(.98+2.4*(cloud-lit));
    white=mix(white,airs[0].rgb*1.3+airs[1].rgb*.25,.5*smoothstep(.0,-.09,cloud-lit));
    sky=mix(sky,white,veil*.95);
    // Clouds and waves are cut as in a print: a few lines that follow the form.
    float step_=max(fwidth(cloud),1e-4),lines=0.;
    for(int i=0;i<4;i++)lines=max(lines,(1.-smoothstep(.6,1.7,abs(cloud-.47-.055*float(i))/step_))*(1.-.2*float(i)));
    sky=mix(sky,mix(airs[0].rgb*.55,coat[5],.35),lines*.55);
    float down=max(.004,-y),deep=1./(down+.1);
    vec2 v=vec2(p.x*deep*.42+.75*flow,deep*1.7);
    vec3 sea=mix(mix(airs[2].rgb,airs[1].rgb,.35),airs[2].rgb,smoothstep(.0,.1,down));
    sea=mix(sea,airs[3].rgb,smoothstep(.05,.55,down));
    float swell_=noise(v*vec2(.9,1.1)+vec2(.1*swift,.0)),wave=v.y*3.4+3.2*swell_+.25*swift;
    float crest=abs(fract(wave)-.5)*2.,thin=max(fwidth(wave)*2.,1e-4);
    float cut_=smoothstep(.72-thin,.72+thin,crest)*smoothstep(.35,.62,noise(v*vec2(1.6,.7)+vec2(floor(wave)*7.3,.0)));
    sea*=.8+.45*swell_;
    sea=mix(sea,mix(airs[2].rgb*1.5,vec3(1.,.95,.85),.45),cut_*.75*(1.-smoothstep(.5,1.6,thin)));
    sea+=(airs[1].rgb+.12)*exp(-1.6*abs(p.x-2.7)/(1.+1.4*down))*(.2+1.1*cut_)*smoothstep(1.2,.0,down);
    vec3 c=mix(sea,sky,smoothstep(-.012,.012,y));
    // At night the sun is a moon.
    vec3 dark=airs[0].rgb*.5+airs[3].rgb*.3+.02;
    float glow=dot(c,vec3(.3,.5,.2));
    vec3 star=vec3(1.,.95,.8)*step(.9985,hash21(floor(p*42.)))*smoothstep(.1,.5,y)*(1.-veil);
    return mix(c,dark*(.12+.75*glow*glow)+star*.8*night+vec3(.9,.95,1.)*.5*smoothstep(.52,.5,away_)*step(0.,y)*(1.-.6*veil),night);
  }

  // How far a tile has shrunk away. The middle opens first and closes last.
  float melting(vec2 where_,float key){
    float r=length(where_*vec2(.62,1.));
    return smoothstep(0.,1.,pairs.w*2.8-.28*r-.14+.25*(key-.5));
  }
  float shrunk(float d,float g,float px){
    return g<=0.?1.:smoothstep(-px,px,abs(d)-.62*g+.02);
  }
  uniform float within;              // the light in the ball
  vec3 ballTile(vec3 n,vec3 ray,float pixel,vec3 o,out Tile t,out float there){
    vec3 m=vec3(n.x,cos(spin.w)*n.y-sin(spin.w)*n.z,sin(spin.w)*n.y+cos(spin.w)*n.z);
    vec2 z=m.xz/max(1.-m.y,1e-4);
    float s0=max(length(m.xz),1e-3);
    vec2 c0=ballCoil.xy;
    vec2 l=cmul(c0,vec2(log(max(length(z),1e-5)),atan(z.y,z.x)))+spin.yz;
    vec3 em=vec3(-m.x*m.y/s0,s0,-m.z*m.y/s0),ep=vec3(-m.z/s0,0.,m.x/s0);
    vec2 inv=cdiv(vec2(1.,0.),c0);
    vec3 ex=normalize(inv.x*em+inv.y*ep);
    ex=vec3(ex.x,cos(spin.w)*ex.y+sin(spin.w)*ex.z,-sin(spin.w)*ex.y+cos(spin.w)*ex.z);
    mat3 frame=mat3(ex,cross(n,ex),n);
    float px=pixel*length(globe.w*n-o)*tanHalf/globe.w*length(c0)/s0/max(.25,abs(dot(n,ray)));
    t=tileAt(l,pairs.x);
    t.name=named(t.home,c0);
    float key=hash21(t.name*.37+3.);
    there=shrunk(t.d,smoothstep(0.,1.,(1.-spin.x)*1.6-.6*key),px);
    ivec2 i=ivec2(floor(t.name/period+.01))&15;
    vec4 v=texelFetch(away,i,0);
    if((t.pale?v.x:v.y)>.5)there=0.;
    vec3 c=paint(t,pairs.x,px,frame,globe.xyz+n*globe.w);
    // Light from within leaks through the joints.
    c+=coat[5]*within*.9*bell(abs(t.d)*26.);
    return mix(c,.5*(coat[0]+coat[2]),smoothstep(.12,.4,px));
  }

  vec3 sky(vec3 ray,vec2 xy){
    vec3 eye=cameraPosition;
    vec3 at=eye-ray*eye.z/min(ray.z,-1e-3);
    float pixel=1.15*length(fwidth(xy))*.5;
    float dist=length(at-eye);
    float perPixel=pixel*dist*tanHalf;
    vec3 open=air(at.xy);
    vec3 c=open;
    float n_=${nest}.;
    vec2 L=at.xy/grid.z+grid.xy,l=L*n_+slip.xy;
    float px=perPixel/grid.z*n_;
    if(pairs.w<.999){
      Tile f=tileAt(l,pairs.x);
      vec2 own=(f.home-slip.xy)/n_,eye_=(seat.xy-slip.xy)/n_;
      float key=hash21(f.home*.37+7.),thin=px/n_,F=formAt(L,pairs.y);
      float inside=smoothstep(-thin,thin,F);
      // The large animal comes out in a ring that runs from the empty seat.
      float run=4.*grid.w-length(L-eye_),k=smoothstep(0.,.12,run),crest=bell(24.*(run-.03))*step(grid.w,.99)*step(.01,grid.w);
      float g=melting((own-grid.xy)*grid.z,key);
      bool seated=distance(f.home,seat.xy)<.1&&f.pale;
      if(seated&&seat.w<.5)g=9.;
      float there=shrunk(f.d,g,px);
      if(hollow>.5)there*=1.-inside;
      if(there>0.){
        float lit=hollow>.5?0.:inside;
        float gold=seated?1.:lit*smoothstep(.0,.25,seat.z-length(own-eye_));
        float front_=lit*(seat.z<3.?bell(5.*(seat.z-length(own-eye_))):0.);
        c=cloth(f,L,F,pairs.x,pairs.y,lit,gold,k,px,mat3(1.),at);
        c+=coat[5]*front_*.5;
        // It lies on the others, and throws a shadow.
        float cast_=smoothstep(-.05,.045,formAt(L+vec2(-.035,.05),pairs.y));
        c*=1.-.62*k*cast_*(1.-inside);
        vec3 even_=mix(mix(coat[2],coat[3],.22)*1.1,mix(coat[0],coat[1],.4)*.9,lit);
        c=mix(c,even_,smoothstep(.16,.5,px)*k);
        // Until then it is a quiet ground for the golden one.
        c*=mix(.36+.42*smoothstep(.5,1.7,length(at.xy-leadAt.xy)/leadAt.w),1.,k);
        // One gold line round the whole of it.
        c=mix(c,coat[5]*1.15,k*(1.-smoothstep(.0045,.0045+1.4*thin,abs(F))));
        c+=coat[5]*crest*.7;
        c*=1.-.62*pairs.w*(1.-pairs.w)*2.;
      }
      // Daylight falls through an open place and gilds its edge.
      float lip=bell((abs(f.d)-.62*min(g,1.)+.02)/max(.05,px*1.5))*step(.01,g)*step(g,1.5);
      if(g>1.5)lip=bell(f.d/max(.03,px*1.5));
      if(hollow>.5){
        // The wall is thick, and its shadow falls across the sky behind.
        float side=(1.-smoothstep(-thin,thin,formAt(L+vec2(-.016,.024),pairs.y)))*inside*(1.-smoothstep(.0,.3,pairs.w));
        open=mix(open,coat[3]*.3+coat[5]*.16,side);
        lip=max(lip,bell(F/.02)*(1.-pairs.w));
      }
      c=mix(open,c,there);
      c+=coat[5]*lip*.6*there;
      if(seat.w<.5&&k>0.){
        // The empty seat calls it home.
        vec2 to=l-seat.xy;
        c+=mix(coat[5],airs[1].rgb,.5)*(.2+.14*sin(3.*swift))*k*exp(-1.3*length(to));
      }
    }
    // Leave a reveal of the patterned wall at the sides. The flying
    // animal's own tiles span both sides of the change in scale.
    float arch=length(at.xy/vec2(5.85,3.58));
    if(pairs.w>.38&&arch>.81){
      Tile rim=tileAt(at.xy*2.15,pairs.z);
      float edge=arch-.87+.012*sin(11.*at.x+at.y);
      vec3 glaze=paint(rim,pairs.z,perPixel*2.15,mat3(1.),at);
      glaze*=.37+.23*smoothstep(.01,.14,edge);
      glaze+=coat[5]*(.93*bell(138.*edge)+.29*bell(147.*(edge-.026)));
      float lip=smoothstep(.38,.88,pairs.w);
      c*=1.-.36*lip*bell(20.*(edge+.025));
      c=mix(c,glaze,smoothstep(-.008,.002,edge)*lip);
    }
    if(globe.w>.02){
      vec3 o=eye-globe.xyz;
      float b=dot(o,ray),q=dot(o,o)-globe.w*globe.w,h=b*b-q,s=sqrt(max(h,0.));
      float inner=within,near=length(o-ray*b)/globe.w;
      vec3 light=coat[5]*inner*(.9*bell(near*2.6)+.4*exp(-1.9*near)+.1*exp(-.6*near));
      if(h>0.){
        vec3 n=(o+ray*(-b-s))/globe.w;
        Tile t;
        float there=0.,far_=0.;
        vec3 shell=ballTile(n,ray,pixel,o,t,there);
        if(there<.99){
          // Through the gap: the inside of the far wall, lit from the middle.
          vec3 m=(o+ray*(-b+s))/globe.w;
          vec3 in_=ballTile(-m*vec3(-1.),ray,pixel,o,t,far_);
          in_=in_*.35+(t.pale?coat[1]:coat[3])*(.15+1.2*inner)*sat(t.h*3.+.2)*.7;
          c=mix(c,in_,far_);
        }
        c+=light;
        c=mix(c,shell,there);
        c+=there*vec3(1.,.95,.85)*.35*pow(1.-sat(dot(n,-ray)),4.);
      }else c+=light;
    }
    c*=1.-.34*smoothstep(.62,1.5,length(xy*vec2(.62,1.)));
    return c;
  }
`;

// An animal in the open: the one we follow, or one that hatched from the ball.
export const body = /* glsl */ `
  uniform vec4 kinds;                  // bird, butterfly, lizard, horse: which pair is which
  uniform vec4 leadAt;                 // where the one we follow is, and its size
  uniform mat3 leadTurn;
  uniform float leadForm;              // 1 in its own form, 0 as the tile it will be
  uniform vec4 globe,spin,ballCoil;
  attribute vec4 home,mood;            // tile and side, seconds in the open / pair, dice, is it the one, how loose
  varying vec2 q;
  varying vec3 at,ex,ey;
  varying vec4 kin;                    // pair, side, the tile
  varying float face,first;
  vec2 turned(vec2 v,float a){float s=sin(a),c=cos(a);return vec2(c*v.x-s*v.y,s*v.x+c*v.y);}
  bool is(float a,float b){return abs(a-b)<.5;}
  vec3 bend(vec2 p,float pair,bool pale,float a,float t){
    vec3 o=vec3(p,0.);
    if(is(pair,kinds.x)){
      if(pale){
        // Wings turn about the back, the tips a little late.
        float r=abs(p.y),wing=smoothstep(.06,.3,r);
        float f=a*wing*(.16+.82*sin(5.2*t-1.5*r-.5*p.x));
        o.y=sign(p.y)*mix(r,r*cos(f),wing);
        o.z=r*sin(f)+a*.05*sin(5.2*t+2.6);
      }else o.z=a*.2*sin(3.6*p.x+6.*t)*(.3+.7*smoothstep(.7,-1.,p.x));
    }else if(is(pair,kinds.y)){
      float r=abs(p.x);
      if(pale){float f=a*(.3+.75*sin(6.5*t+.4*p.y));o.x=sign(p.x)*r*cos(f);o.z=r*sin(f);}
      else o.z=a*(.42*r*r*sin(2.7*t-2.2*r)+.05*sin(3.*p.y+3.*t));
    }else if(is(pair,kinds.z)){
      vec2 h=normalize(vec2(pale?.8:-.8,.55));
      float s=dot(p,h);
      o.xy+=vec2(-h.y,h.x)*a*.085*sin(4.2*s-6.*t)*(1.2-.6*s);
      o.z=a*.06*sin(8.*s-6.*t);
    }else if(is(pair,kinds.w)){
      // It rocks as on a roundabout, paws the air and swings its tail.
      o.xy=turned(o.xy,a*.13*sin(3.2*t));
      float leg=smoothstep(-.35,-.8,p.x)*smoothstep(.3,.05,p.y);
      o.y+=a*leg*.16*sin(6.4*t);
      o.z+=a*(.35*smoothstep(.6,1.,p.x)*sin(4.*t+4.*p.y)+.12*leg*cos(6.4*t));
    }else{
      float s=pale?p.x:-p.x;
      o.z=a*(.3*smoothstep(.62,1.05,s)*sin(4.*t+3.*p.y)+.1*smoothstep(-.3,-.8,p.y)*sin(6.*t+3.*s));
      o.xy=turned(o.xy,a*.06*sin(6.*t));
    }
    return o;
  }
  // The one we follow, in its own form.
  vec3 stride(vec2 p,float pair,float a,float t){
    vec3 o=vec3(p,0.);
    if(is(pair,kinds.x)){
      float r=abs(p.y),wing=smoothstep(.08,.3,r),f=a*wing*(.1+.55*sin(4.6*t-1.3*r-.5*p.x));
      o.y=sign(p.y)*mix(r,r*cos(f),wing);
      o.z=r*sin(f)+a*.05*sin(4.6*t+2.6);
    }else if(is(pair,kinds.y)){
      float r=abs(p.x),f=a*(.25+.5*sin(5.4*t+.4*p.y));
      o.x=sign(p.x)*r*cos(f);o.z=r*sin(f);
    }else if(is(pair,kinds.z)){
      vec2 h=normalize(vec2(.8,.55));
      float s=dot(p,h);
      o.xy+=vec2(-h.y,h.x)*a*.075*sin(4.2*s-6.*t)*(1.15-.6*s);
      o.z=a*.05*sin(8.*s-6.*t);
    }else if(is(pair,kinds.w)){
      float low=smoothstep(-.12,-.75,p.y),hind=smoothstep(-.1,.15,p.x),q=5.6*t+2.4*hind;
      o.x+=a*low*.13*sin(q+1.3*step(.38,abs(p.x+.05)));
      o.y+=a*low*.07*cos(q);
      o.y+=a*.09*smoothstep(.58,1.1,p.x)*sin(5.*t-4.*p.x);
      o.xy=turned(o.xy,a*.07*sin(5.6*t+.6));
      o.y+=a*.05*sin(5.6*t);
    }else{
      float tail=smoothstep(.34,.6,p.x)*smoothstep(-.75,.1,p.y);
      o.x+=a*.12*tail*sin(3.4*t+2.*p.y);
      float up=smoothstep(.1,.4,p.y)*(1.-smoothstep(.3,.45,p.x));
      o.xy=mix(o.xy,vec2(-.2,.2)+turned(o.xy-vec2(-.2,.2),a*.16*sin(1.7*t)),up);
      o.xy=turned(o.xy,a*.05*sin(3.4*t));
    }
    return o;
  }
  vec3 onBall(vec2 l,out vec3 n){
    vec2 z=cdiv(l-spin.yz,ballCoil.xy);
    float e=1./cosh(z.x);
    vec3 m=vec3(e*cos(z.y),tanh(z.x),e*sin(z.y));
    n=vec3(m.x,cos(spin.w)*m.y+sin(spin.w)*m.z,-sin(spin.w)*m.y+cos(spin.w)*m.z);
    return globe.xyz+globe.w*n;
  }
  vec3 place(vec2 p,float dome){
    bool pale=home.z<.5;
    float time=swift*1.05+mood.y*9.;
    if(mood.z>.5){
      vec3 o=mix(vec3(p,0.),stride(p,mood.x,1.,swift*.9),mood.w);
      o.z+=dome*mood.w;
      return leadAt.xyz+leadAt.w*(leadTurn*o);
    }
    float age=home.w,loose=smoothstep(0.,.7,age);
    vec3 n,n1;
    vec3 base=onBall(home.xy,n),here=onBall(home.xy+p,n1);
    float size=globe.w/length(ballCoil.xy)*sqrt(max(0.,1.-n1.y*n1.y));
    vec3 o=bend(p,mood.x,pale,loose,time);
    o.z+=dome*loose;
    // Out along its own ray, then all of them wheel round the light.
    float a=(.25+.2*mood.y)*age,s=sin(a),c=cos(a);
    vec3 way=vec3(c*n.x+s*n.z,n.y+.2*sin(time*.3),c*n.z-s*n.x);
    float far=globe.w+(1.1+1.4*mood.y)*smoothstep(0.,2.4,age)+.5*pow(max(0.,age-5.5),1.7);
    vec3 goal=globe.xyz+way*far*vec3(1.5,1.02,.42);
    float yaw=.5*sin(time*.5),grown=mix(.42,.5,mood.y);
    vec3 X=vec3(cos(yaw),0.,-sin(yaw)),Z=vec3(sin(yaw),0.,cos(yaw));
    o.xy=turned(o.xy,.25*sin(time*.37));
    vec3 free=goal+grown*(X*o.x+vec3(0.,1.,0.)*o.y+Z*o.z);
    return mix(here+n1*(o.z*.3+.02*step(.001,age)),free,smoothstep(.0,1.5,age));
  }
`;
