import { steps } from './tessera-bake.js';
import { high } from './tessera-tiles.js';

// Shared by the wall and by the animals that leave it, so nothing changes in
// the moment when a tile comes loose.
export const skin = /* glsl */ `
  const vec2 period=vec2(2.,${2 * high});
  uniform highp sampler2DArray shapes,inks;
  uniform highp sampler2D away;      // who has left, by tile
  uniform vec3 coat[6];              // pale, its second, dark, its second, accent, wire
  uniform vec4 airs[4];              // zenith, horizon, shallows, deep
  uniform vec4 front;                // pair ahead, pair behind, where, how wide
  uniform vec2 course;               // the direction in which it runs
  uniform vec4 sheet;                // turn (cos, sin) and shift of the wall
  uniform vec4 coil;                 // the plane as a whirlpool: factor, inner and outer radius
  uniform vec4 click[4];             // where a tile fell home, and how long ago
  uniform vec4 craft;                // enamel, wood, woodcut
  uniform vec4 stage;                // open air, pale solo, dark solo, dimmed wall
  uniform vec3 lamp;

  vec2 cmul(vec2 a,vec2 b){return vec2(a.x*b.x-a.y*b.y,a.x*b.y+a.y*b.x);}
  vec2 cdiv(vec2 a,vec2 b){return vec2(a.x*b.x+a.y*b.y,a.y*b.x-a.x*b.y)/dot(b,b);}
  bool coiled(vec2 p){float r=length(p);return r>coil.z && r<coil.w;}
  vec2 toTile(vec2 p,bool round){
    if(round)return cmul(coil.xy,vec2(log(max(length(p),1e-4)),atan(p.y,p.x)))+sheet.zw;
    return vec2(sheet.x*p.x+sheet.y*p.y,sheet.x*p.y-sheet.y*p.x)+sheet.zw;
  }
  vec2 toWall(vec2 l,bool round){
    l-=sheet.zw;
    if(round){vec2 z=cdiv(l,coil.xy);return exp(z.x)*vec2(cos(z.y),sin(z.y));}
    return vec2(sheet.x*l.x-sheet.y*l.y,sheet.y*l.x+sheet.x*l.y);
  }
  // Which pair lives here, and how far it has grown out of the plain diamonds.
  vec2 pairAt(vec2 p){
    float x=dot(p,course)-front.z;
    return vec2(x<0.?front.y:front.x,smoothstep(.1*front.w,front.w,abs(x)));
  }
  vec2 shapeAt(vec2 l,float pair,float grown){
    float f=grown*${steps - 1}.,i=min(floor(f),${steps - 2}.);
    vec3 at=vec3(l/period,pair*${steps}.+i);
    return mix(textureLod(shapes,at,0.).xy,textureLod(shapes,at+vec3(0.,0.,1.),0.).xy,f-i);
  }
  struct Tile{float d,h;bool pale;vec2 home,name,q,slope;};
  Tile tileAt(vec2 l,float pair,float grown){
    Tile t;
    vec2 s=shapeAt(l,pair,grown);
    t.d=s.x;t.h=s.y;t.pale=s.x>0.;
    vec2 u=l/period;
    ivec2 size=textureSize(shapes,0).xy;
    ivec2 cell=min(ivec2(fract(u)*vec2(size)),size-1);
    int code=int(texelFetch(shapes,ivec3(cell,int(pair*${steps}.+floor(grown*${steps - 1}.+.5))),0).z+.5);
    t.home=t.pale?(floor(u)+vec2(code&1,(code>>1)&1))*period
      :(floor(u-.5)+vec2((code>>2)&1,(code>>3)&1))*period+.5*period;
    t.name=t.home;
    t.q=l-t.home;
    const float e=.011;
    t.slope=vec2(shapeAt(l+vec2(e,0.),pair,grown).y-shapeAt(l-vec2(e,0.),pair,grown).y,
      shapeAt(l+vec2(0.,e),pair,grown).y-shapeAt(l-vec2(0.,e),pair,grown).y)/(2.*e);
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
  // The open sky above and the sea below.
  vec3 air(vec2 p){
    float y=p.y/4.;
    vec4 f=fieldAt(neuralA,field3,8,p*.55+vec2(.05*swift,0.));
    vec3 sky=mix(airs[1].rgb,airs[0].rgb,smoothstep(.0,1.05,y+.07*f.x));
    float cloud=fbm(p*vec2(.52,1.35)+vec2(.06*swift+salt,.2*f.y));
    float lit=fbm(p*vec2(.52,1.35)+vec2(.06*swift+salt-.12,.2*f.y+.2));
    sky=mix(sky,mix(airs[1].rgb,vec3(1.,.95,.88),.55)*(1.+1.3*(cloud-lit)),smoothstep(.44,.72,cloud)*.85);
    sky+=airs[1].rgb*.5*exp(-1.3*length((p-vec2(3.1,1.7))*vec2(1.,1.2)));
    vec3 sea=mix(airs[2].rgb,airs[3].rgb,smoothstep(.0,1.,-y+.08*f.y));
    float shaft=fbm(vec2(p.x*1.1+.45*p.y+.11*swift,.12*p.y+salt));
    float web=abs(noise(p*2.3+f.xy*.7+.22*swift)-.5)+abs(noise(p*3.1-f.yz*.6-.19*swift)-.5);
    sea+=airs[2].rgb*(.9*smoothstep(.45,.8,shaft)+.5*smoothstep(.17,.0,web))*smoothstep(-1.15,.1,y);
    return mix(sea,sky,smoothstep(-.12,.12,y));
  }

  // on is how much of its own drawing a tile shows. A side without it is ground.
  vec3 paint(Tile t,float pair,float grown,float px,mat3 frame,vec3 at,float on,float loose){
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
    float drawn=smoothstep(.62,.95,grown)*on;
    vec3 base=t.pale?coat[0]:coat[2],second=t.pale?coat[1]:coat[3];
    base=mix(base,second,sat((t.pale?.13:.24)+.3*f.x+.16*g.x));
    base*=1.+.16*f.y+.12*(dice-.5);
    base=mix(base,coat[4],(t.pale?.07:.05)*sat(f.z));
    base=mix(base,second*(1.+.3*f.w),k.g*drawn);
    float cushion=1.-exp(-7.*t.h);
    // Glaze is deep in the middle of a cell and thin along the wires.
    base*=mix(1.,mix(.62,1.2,cushion),craft.x*.9);
    base*=mix(1.,.62+.42*rings+.28*grain,craft.y*.85);
    base=mix(base,coat[4]*(t.pale?1.:1.25),k.b*drawn);
    float bandlight=beat(lane);
    float swell=(.75+.55*bandlight+.5*loose)*mix(.4,1.,on);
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
    base=mix(base,ink,craft.z*hatch*.62*on*(1.-k.b*drawn));
    vec3 c=base*light;
    c*=mix(1.,.55+.45*smoothstep(0.,.09,t.h),mix(.5,1.,on));
    c=mix(c,ink*(t.pale?.7+.3*light:.35+.8*light),k.r*drawn);
    float gloss=craft.x*.75+craft.y*.3+craft.z*.06;
    c+=vec3(1.,.93,.82)*gloss*on*(pow(nh,110.)*.95+pow(nh,14.)*.05);
    c+=base*gloss*.3*pow(1.-sat(dot(n,v)),3.)*on;
    c+=coat[5]*craft.x*.1*step(.985,hash21(floor(t.q*170.)+dice))*sat(1.-px*90.)*(.3+bandlight);
    // The wire between the two. Both sides share it.
    float wide=.0135+.003*bandlight;
    float wire=(1.-smoothstep(wide-px,wide+px,abs(t.d)))*mix(.25,1.,max(stage.x>.5?on:1.,.0));
    vec3 wn=normalize(frame*vec3(normalize(t.slope+1e-5)*(t.pale?-1.:1.)*(1.-abs(t.d)/wide)*.9,.8));
    vec3 metal=gild(reflect(-v,wn),coat[5])*(.35+.8*light);
    metal+=coat[5]*(1.5*ring_+2.4*flash+.35*bandlight*glintHit.x);
    c=mix(c,metal,wire);
    c+=coat[5]*(.5*ring_*bell(9.*t.d)+.3*flash);
    return c;
  }
`;

// The wall itself, or whatever it has been wrapped around, in one evaluation.
export const wall = /* glsl */ `
  uniform float tanHalf;
  uniform vec4 omen,globe,spin;       // globe: center, radius. spin: what it does
  uniform vec4 ballCoil;             // the factor for the ball, and tiles passed on the disc
  // Eight squares round a corner instead of four: a plane with room for more at
  // every step. Points live on a hyperboloid. Crossing an edge is a boost.
  const float edge=.643594,ch=2.414214,sh=2.197368;
  vec3 lift3(vec2 z){float r=dot(z,z);return vec3(2.*z,1.+r)/max(1.-r,1e-5);}
  vec2 hop(vec2 z,vec2 a){   // move the disc so that a comes to the middle
    vec2 n=z-a,d=vec2(1.,0.)-cmul(vec2(a.x,-a.y),z);
    return cdiv(n,d);
  }
  vec2 inCell(vec3 v){vec2 u=v.xy/v.z/edge;return vec2(.5*(u.x-u.y),${(high / 2).toFixed(2)}*(u.x+u.y));}

  vec3 socket(Tile t,float pair,float px,vec3 at,float open){
    // An empty place: a cut in dark wood with the light falling in from above.
    vec2 toLamp=normalize(lamp.xy-at.xy);
    float side=dot(normalize(t.slope+1e-5),toLamp);
    float grain=noise(vec2(t.q.x*4.+t.q.y,t.q.y*60.));
    vec3 c=mix(coat[2]*.22,coat[1]*.2,t.pale?.65:.2)*(.75+.5*grain);
    c*=.25+.75*smoothstep(0.,.05+.2*sat(-side+.2),t.h);
    vec4 k=textureLod(inks,vec3((t.home+t.q)/period,pair),max(0.,log2(px*512.)));
    c+=coat[5]*.09*k.r;
    float wire=1.-smoothstep(.0135-px,.0135+px,abs(t.d));
    c=mix(c,coat[5]*(.45+.4*sat(-side)),wire);
    return mix(c,air(at.xy),open);
  }

  vec3 sky(vec3 ray,vec2 xy){
    vec3 eye=cameraPosition;
    vec3 at=eye-ray*eye.z/min(ray.z,-1e-3);
    float pixel=1.15*length(fwidth(xy))*.5;
    float dist=length(at-eye);
    float dark=1.,rim=0.;
    vec3 rimColor=vec3(0.);
    vec2 pg=pairAt(at.xy);
    vec2 l;
    float px;
    mat3 frame;
    bool round=coiled(at.xy),plane=true;
    vec3 view=normalize(eye-at);
    float perPixel=pixel*dist*tanHalf;

    if(omen.x>0. && globe.w>.02){
      vec3 o=eye-globe.xyz;
      if(spin.x<.5){
        // The disc, a dish of enamel in a golden hoop.
        vec3 hit=o-ray*o.z/ray.z;
        float r=length(hit.xy)/globe.w;
        float tube=(r-1.03)*globe.w/.105;
        if(r<1.+.105/globe.w){
          vec3 n=vec3(hit.xy/max(length(hit.xy),1e-4)*clamp(tube,-1.,1.),0.);
          n.z=sqrt(max(0.,1.-dot(n,n)));
          rim=smoothstep(1.02,.98,abs(tube));
          vec3 q=hit+globe.xyz;
          vec3 rr=reflect(ray,n);
          rimColor=gild(rr,coat[5])*(.55+.9*sat(dot(n,normalize(lamp-q))));
          float a=atan(hit.y,hit.x);
          rimColor*=.8+.2*smoothstep(-.2,.2,sin(a*96.+tube*2.));
          if(r<1.){
            plane=false;
            vec2 z=hit.xy/globe.w*.9995;
            float rr2=dot(z,z);
            z=hop(cmul(z,vec2(cos(spin.y),sin(spin.y))),spin.zw);
            vec2 z2=hop(cmul(hit.xy/globe.w*.9995+vec2(.002,0.),vec2(cos(spin.y),sin(spin.y))),spin.zw);
            // The square stands on its corner, as the diamonds of the wall do.
            const vec2 eighth=vec2(.70710678,-.70710678);
            vec3 a3=lift3(cmul(z,eighth)),b3=lift3(cmul(z2,eighth));
            vec2 cell=vec2(0.);
            float walk=0.;
            for(int i=0;i<18;i++){
              vec2 kk=a3.xy/a3.z;
              vec2 far=abs(kk);
              if(max(far.x,far.y)<edge)break;
              if(far.x>far.y){
                float s=sign(kk.x);
                a3=vec3(ch*a3.x-s*sh*a3.z,a3.y,ch*a3.z-s*sh*a3.x);
                b3=vec3(ch*b3.x-s*sh*b3.z,b3.y,ch*b3.z-s*sh*b3.x);
                cell+=s*vec2(1.,${high});
              }else{
                float s=sign(kk.y);
                a3=vec3(a3.x,ch*a3.y-s*sh*a3.z,ch*a3.z-s*sh*a3.y);
                b3=vec3(b3.x,ch*b3.y-s*sh*b3.z,ch*b3.z-s*sh*b3.y);
                cell+=s*vec2(-1.,${high});
              }
              walk+=1.;
            }
            vec2 q0=inCell(a3),q1=inCell(b3);
            l=q0+cell+ballCoil.zw;
            vec2 x=normalize(q1-q0);
            // Turn the drawing back into the picture.
            vec3 nn=normalize(vec3(hit.xy/globe.w*.34,1.));
            vec3 ex=normalize(vec3(x.x,-x.y,0.)-nn*dot(nn,vec3(x.x,-x.y,0.)));
            frame=mat3(ex,cross(nn,ex),nn);
            px=perPixel*(o.z/eye.z)*1.7/(globe.w*max(1.-rr2,1e-3));
            at=q;
            pg=vec2(front.x,1.);
            round=false;
            dark=1.-.75*smoothstep(.93,1.,r);
          }
        }
        // It hangs in front of the wall and shades it.
        if(plane)dark*=1.-.72*(1.-smoothstep(.75,1.32,length(at.xy-globe.xy-vec2(.3,-.45))/globe.w));
      }else{
        // A ball. Two poles, and the animals wind from one to the other.
        float b=dot(o,ray),c=dot(o,o)-globe.w*globe.w,h=b*b-c;
        float soft=sqrt(max(h,0.));
        if(h>0.){
          plane=false;
          vec3 n=(o+ray*(-b-soft))/globe.w;
          vec3 m=vec3(n.x,cos(spin.z)*n.y-sin(spin.z)*n.z,sin(spin.z)*n.y+cos(spin.z)*n.z);
          vec2 z=m.xz/max(1.-m.y,1e-4);
          float s0=max(length(m.xz),1e-3);
          vec2 c0=ballCoil.xy;
          l=cmul(c0,vec2(log(max(length(z),1e-5)),atan(z.y,z.x)))+vec2(spin.y,spin.w);
          vec3 em=vec3(-m.x*m.y/s0,s0,-m.z*m.y/s0),ep=vec3(-m.z/s0,0.,m.x/s0);
          vec2 inv=cdiv(vec2(1.,0.),c0);
          vec3 ex=normalize(inv.x*em+inv.y*ep);
          ex=vec3(ex.x,cos(spin.z)*ex.y+sin(spin.z)*ex.z,-sin(spin.z)*ex.y+cos(spin.z)*ex.z);
          vec3 ey=cross(n,ex);
          frame=mat3(ex,ey,n);
          px=pixel*length(globe.w*n-o)*tanHalf/globe.w*length(c0)/s0/max(.25,dot(n,-ray));
          at=globe.xyz+n*globe.w;
          pg=vec2(front.x,1.);
          round=true;
          rim=smoothstep(.13,.0,soft/globe.w)*.6;
          rimColor=gild(reflect(ray,n),coat[5])*.6;
        }
        if(plane)dark*=1.-.72*(1.-smoothstep(.55,1.45,length(at.xy-globe.xy-vec2(.55,-.75))/globe.w));
      }
    }

    if(plane){
      l=toTile(at.xy,round);
      if(round){
        vec2 x=normalize(cdiv(at.xy,coil.xy));
        frame=mat3(vec3(x,0.),vec3(-x.y,x.x,0.),vec3(0.,0.,1.));
        px=perPixel*length(coil.xy)/max(length(at.xy),1e-3);
      }else{
        frame=mat3(vec3(sheet.x,sheet.y,0.),vec3(-sheet.y,sheet.x,0.),vec3(0.,0.,1.));
        px=perPixel/max(.3,view.z);
      }
    }
    Tile t=tileAt(l,pg.x,pg.y);
    if(round)t.name=named(t.home,plane?coil.xy:ballCoil.xy);
    float open=0.,on=t.pale?1.-stage.z:1.-stage.y;
    if(plane){
      // Above, the fish melt into the sky. Below, the birds into the sea.
      float y=at.y+.25*sin(.7*at.x+.2*swift);
      open=stage.x*(t.pale?smoothstep(-.9,-2.6,y):smoothstep(.9,2.6,y));
      on*=1.-open;
    }
    vec3 c;
    float solo=t.pale?stage.z:stage.y;
    vec3 ground=vec3(0.);
    if(plane && gone(t))c=socket(t,pg.x,px,at,stage.x*smoothstep(.7,2.2,abs(at.y)));
    else{
      c=paint(t,pg.x,pg.y,px,frame,at,on,0.);
      float veil=max(open,solo*.93);
      if(veil>0.)c=mix(c,plane?air(at.xy):c*.2,veil*smoothstep(.0,.03,abs(t.d)+.03*open));
    }
    // Too small to draw: the even tone of both.
    vec3 blend_=.5*(coat[0]*.7+coat[2])*.8+coat[5]*.1;
    c=mix(c,blend_,smoothstep(.12,.4,px));
    if(plane && round){
      // The eye of the whirlpool glows, and a hoop travels with its edge.
      float r=length(at.xy);
      c=mix(c,coat[5]*1.6+.4,bell(r*7.)+.35*bell(r*2.6)*(.6+.5*lightLevel.x));
    }
    if(plane){
      float r=length(at.xy);
      float hoop=min(abs(r-coil.z),abs(r-coil.w));
      float lip=coil.w>.0&&(coil.z>.02||coil.w<30.)?1.:0.;
      c=mix(c,coat[5]*(1.1+.5*sin(9.*atan(at.y,at.x)+3.*r)),lip*smoothstep(.075,.05,hoop));
      c*=1.+lip*1.1*exp(-hoop*2.4);
      dark*=1.-stage.w*.7;
    }
    c*=dark;
    c=mix(c,rimColor,rim);
    c*=1.-.34*smoothstep(.62,1.5,length(xy*vec2(.62,1.)));
    return c;
  }
`;

// An animal that has come loose. Home is a place in the tiling. It leaves
// along its own heading, makes a round through the room and comes back to it.
export const body = /* glsl */ `
  uniform vec4 kinds;                  // bird, butterfly, lizard, pegasus: which pair is which
  attribute vec4 home,mood;            // where and which side, how far on its way / pair, dice, reach, lift
  varying vec2 q;
  varying vec3 at,ex,ey;
  varying vec4 kin;                    // pair, side, the tile
  varying float face;
  vec2 turned(vec2 v,float a){float s=sin(a),c=cos(a);return vec2(c*v.x-s*v.y,s*v.x+c*v.y);}
  vec2 heading(float pair,bool pale){
    if(pair==kinds.x)return vec2(pale?-1.:1.,0.);
    if(pair==kinds.y)return vec2(0.,1.);
    if(pair==kinds.z)return normalize(vec2(pale?.8:-.8,.55));
    return vec2(pale||pair==kinds.w?-1.:1.,.0);
  }
  vec3 bend(vec2 p,float pair,bool pale,float a,float t){
    vec3 o=vec3(p,0.);
    if(pair==kinds.x){
      if(pale){
        // Wings turn about the back, the tips a little late.
        float r=abs(p.y),wing=smoothstep(.06,.3,r);
        float f=a*wing*(.16+.82*sin(6.2*t-1.5*r-.5*p.x));
        o.y=sign(p.y)*mix(r,r*cos(f),wing);
        o.z=r*sin(f)+a*.05*sin(6.2*t+2.6);
      }else o.z=a*.2*sin(3.6*p.x+6.*t)*(.3+.7*smoothstep(.7,-1.,p.x));
    }else if(pair==kinds.y){
      float r=abs(p.x);
      if(pale){float f=a*(.35+.85*sin(8.5*t+.4*p.y));o.x=sign(p.x)*r*cos(f);o.z=r*sin(f);}
      else o.z=a*(.42*r*r*sin(2.7*t-2.2*r)+.05*sin(3.*p.y+3.*t));
    }else if(pair==kinds.z){
      vec2 h=heading(pair,pale);
      float s=dot(p,h);
      o.xy+=vec2(-h.y,h.x)*a*.085*sin(4.2*s-7.*t)*(1.2-.6*s);
      o.z=a*.05*sin(8.*s-7.*t);
    }else if(pair==kinds.w){
      float wing=smoothstep(.2,.75,p.y)*smoothstep(-.2,.05,p.x);
      o.z=a*wing*(.35+.6*sin(5.*t-1.2*p.y));
      o.y-=a*wing*.12*(1.-cos(5.*t));
      o.xy=turned(o.xy,a*.09*sin(5.*t+1.));
      o.z+=a*.1*sin(3.*p.x+5.*t)*smoothstep(-.1,-.6,p.y);
    }else{
      float s=pale?p.x:-p.x;
      o.z=a*(.3*smoothstep(.62,1.05,s)*sin(4.*t+3.*p.y)+.1*smoothstep(-.3,-.8,p.y)*sin(6.*t+3.*s));
      o.xy=turned(o.xy,a*.06*sin(6.*t));
    }
    return o;
  }
  vec3 place(vec2 p,float dome){
    float pair=mood.x,way=home.w,s=way*tau;
    bool pale=home.z<.5,round=coil.w>20.&&coil.z<.02;
    float loose=max(smoothstep(0.,.09,way)*(1.-smoothstep(.9,1.,way)),mood.w);
    float time=swift*1.05+mood.y*9.;
    vec3 o=bend(p,pair,pale,loose,time);
    o.z+=dome*loose;
    vec2 h=heading(pair,pale),side=vec2(-h.y,h.x)*(mood.y>.5?1.:-1.);
    float reach=mood.z;
    vec3 away_=vec3(0.);
    bool cat=pair!=kinds.x&&pair!=kinds.y&&pair!=kinds.z&&pair!=kinds.w;
    bool flat_=pair==kinds.x&&pale||pair==kinds.y||pair==kinds.z;
    if(way>0.){
      if(flat_){
        o.xy=turned(o.xy,s*(mood.y>.5?1.:-1.));
        away_.xy=reach*(sin(s)*h+(1.-cos(s))*side);
        away_.z=pair==kinds.z?(.07+.3*mood.y)*loose:reach*.75*sin(.5*s)*sin(.5*s)+.35*loose;
      }else{
        float d=h.x;
        o=vec3(cos(s)*o.x-sin(s)*o.z*d,o.y,cos(s)*o.z+sin(s)*o.x*d);
        away_=vec3(reach*sin(s)*h.x,.28*reach*sin(s)*(mood.y-.5)+(cat?.2*abs(sin(3.*s))*loose:0.),reach*.62*(1.-cos(s))+.3*loose);
      }
    }
    if(mood.w>0.){
      away_+=mood.w*vec3(h.x*.5+.16*sin(.7*swift+6.*mood.y),.12*sin(.9*swift+11.*mood.y),.35+2.3*mood.y*mood.y+.2*sin(.6*swift+7.*mood.y));
      o.xy=turned(o.xy,.22*mood.w*sin(.5*swift+17.*mood.y));
    }
    vec2 l=home.xy+o.xy;
    vec2 base=toWall(home.xy,round);
    float scale=round?length(base)/length(coil.xy):1.;
    vec2 wall_=mix(toWall(l,round),base+scale*(round?cdiv(cmul(o.xy,base),coil.xy)/scale:turned(o.xy,atan(sheet.y,sheet.x))),loose);
    vec2 go=round?normalize(cdiv(base,coil.xy)):sheet.xy;
    return vec3(wall_+scale*cmul(away_.xy,go),scale*(o.z+away_.z));
  }
`;
