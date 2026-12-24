import { haze } from './studio.js';

// The old picture turns out to be sand. We draw back, and it fills the upper
// bulb of an hourglass; it sinks, all its colors pour through the neck, and in
// the bulb below the same grains heap up into the next picture. We dive into
// the heap, and the sand becomes the world.
//
// The glass is a solid of revolution seen square on, so its normals are exact.
// The sand is followed backwards: every pixel asks where in the old picture its
// grain lay before the bulb began to drain.
const splashes = 620,
  glitter = 150;

// Units: the neck is the origin, a bulb is `tall` high, `heart` is the middle
// of the picture in it. hold() and `free` are half the height of the view.
const glass = /* glsl */ `
const float tall=1.75,wide=1.5,heart=1.,free=2.24,full=1.56,slant=.2;
float hold(){return min(.42,.52/aspect.y);}
float rise(float a,float b,float t){t=clamp((t-a)/(b-a),0.,1.);return t*t*t*(t*(6.*t-15.)+10.);}
// How far we have drawn back from the old picture, and come up to the new.
float leave(){return calm>.5?1.:rise(0.,.36,q);}
float reach(){return calm>.5?0.:rise(.63,.985,q);}
float away(){return calm>.5?1.:ramp(.02,.17,q)*(1.-ramp(.82,.97,q));}
float zoom(){return exp(mix(mix(log(hold()),log(free),leave()),log(hold()),reach()));}
vec2 look(){return vec2(0.,mix(mix(heart,-.06,leave()),-heart,reach()));}
// Half the height of a picture in its bulb. It covers the glass from edge to edge.
float cover(){return max(1.,max(wide/aspect.x,.95/aspect.y));}
float oldSize(){return mix(hold(),cover(),leave());}
float newSize(){return mix(cover(),hold(),reach());}
float girth(float y){
  float u=min(abs(y)/tall,1.);
  float a=pow(sin(.5*pi*min(u/.6,1.)),1.55),b=max(u-.6,0.)/.4;
  return .04+wide*a*(1.-.42*b*b*b);
}
float drained(){float t=clamp((q-.13)/.56,0.,1.);return full*full*pow(t,1.25)*1.02;}
// Height of the sand above the neck at a distance from the axis: it caves in
// over the hole.
float pit(float r){
  float k=drained();
  return sqrt(max(full*full-k,0.))*(1.-.34*exp(-r*r*6.)*ramp(0.,.3,k));
}
// The top of the heap, above the floor of the lower bulb.
float crown(){float t=clamp((q-.19)/.53,0.,1.);return mix(.02,1.62,pow(t,.62));}
float heap(float r){
  float h=crown(),s=mix(.62,.2,ramp(.4,1.55,h));
  return h-s*(sqrt(r*r+.006)-.077)-.03*pulse.w*exp(-r*r*20.);
}
`;

export const alchemy = {
  name: 'alchemy',
  proxy: 'fireflies',
  seconds: 7.4,
  linger: [[0.765, 0.08, 0.9]],
  calm: true,
  suits: (a, b) => 0.6 + 0.2 * Math.abs(a[3] - b[3]),
  make(kit) {
    const { T } = kit;
    const air = haze(kit);
    const scene = kit.pass(
      `${glass}
      uniform sampler2D haze;
      vec2 fold(vec2 uv){return 1.-abs(1.-mod(uv,2.));}
      vec3 soft(vec2 uv){return textureLod(haze,clamp(uv,0.,1.),0.).rgb;}
      // The room, and the lamps that the glass and the brass mirror.
      vec3 room(vec2 p){
        vec2 v=p/free;
        float s=dot(v,vec2(.86*hand,.5));
        float shaft=gauss((s+.25)*1.9)*.8+gauss((s-.95)*4.)*.4+gauss((s+1.15)*4.)*.3;
        vec3 c=soft(frame(v*.9))*(.42+1.5*shaft*ramp(-1.4,.9,v.y));
        // A pool of light behind the glass.
        c+=soft(vec2(.5+.12*v.x,.55))*1.1*exp(-1.6*dot(v,v));
        return c/(1.+1.2*luma(c));
      }
      vec3 lamps(vec3 n){
        float a=-n.x*hand;
        float window=ramp(.6,.615,a)*(1.-ramp(.8,.815,a))*ramp(-.2,-.17,n.y)*(1.-ramp(.34,.37,n.y));
        window*=1.-.85*(1.-ramp(.004,.009,abs(a-.72)))-.85*(1.-ramp(.008,.016,abs(n.y-.1)));
        float strip=ramp(.84,.87,-a)*(1.-ramp(.91,.94,-a))*ramp(-.45,-.2,n.y)*(1.-ramp(.2,.45,n.y));
        return (vec3(1.,.96,.9)+3.*soft(vec2(.3,.7)))*max(window,0.)*.32+(vec3(.7,.8,1.)+3.*soft(vec2(.8,.4)))*strip*.4;
      }
      vec3 brass(vec3 n){
        vec3 r=reflect(vec3(0.,0.,-1.),n);
        float up=.5+.5*r.y;
        vec3 gold=vec3(1.,.72,.36);
        vec3 c=gold*(.05+.34*ramp(.35,1.,up)+.12*gauss((up-.32)*9.));
        c+=gold*lamps(n)*1.6+gold*soft(.5+.45*r.xy)*1.6;
        return c+gold*pow(max(dot(r,normalize(vec3(-.5*hand,.6,.62))),0.),24.)*(.9+.5*pulse.w);
      }
      // One layer of sand: each cell takes a single color from the picture.
      vec3 grain(sampler2D image,vec2 v,float amount){
        vec3 smooth_=textureLod(image,clamp(fold(frame(v)),0.,1.),0.).rgb;
        if(amount<=0.)return smooth_;
        float n=190.;
        vec2 g=v*n;g.x+=.5*mod(floor(g.y),2.);
        vec2 id=floor(g),f=fract(g)-.5;
        float k=hash21(id+salt),k2=hash21(id*1.7+3.1);
        vec2 at=(id+.5)/n;at.x-=.5*mod(id.y,2.)/n;
        vec3 c=textureLod(image,clamp(fold(frame(at)),0.,1.),0.).rgb;
        float round_=1.-1.1*dot(f,f)+.5*dot(f,vec2(-.6*hand,.8));
        float fine=1.-ramp(.22,.5,fwidth(g.y));
        c*=mix(1.,round_,fine)*(.68+.72*k);
        c+=(c*1.6+.05)*step(.982,k2)*(.5+.5*sin(age*5.+40.*k))*1.5;
        return mix(smooth_,c,amount);
      }
      vec3 oldSand(vec2 p,float amount){
        // Back along the ray it slid down, to where it lay.
        float k=drained(),y=max(p.y,.004);
        float t=p.x/y,g=1.+.35*exp(-t*t*3.)*ramp(0.,.3,k);
        float y0=sqrt(y*y+k*g);
        vec2 from=vec2(p.x*mix(1.,y0/y,ramp(0.,.02,k)),y0);
        return grain(oldImage,(from-vec2(0.,heart))/oldSize(),amount);
      }
      vec3 newSand(vec2 p,float amount){return grain(newImage,(p+vec2(0.,heart))/newSize(),amount);}
      float level(bool top,float r){return top?pit(r):heap(r)-tall;}
      vec3 sand(vec2 p,bool top,float R,float open,inout float cover_){
        float lean=slant*open;
        float reach_=sqrt(max(R*R-p.x*p.x,0.));
        float px=2.*zoom()/height;
        float d=p.y-(level(top,R)-lean*reach_);
        cover_=1.;
        vec3 n;float lit;
        vec3 c=top?oldSand(p,open):newSand(p,open);
        if(d>0.){
          // Above the line where it meets the front of the glass we look down on
          // its surface. Walk back over it until the sight line goes under.
          float z=reach_,last=z,over=d,was_=d;bool found=false;
          for(int i=0;i<14;i++){
            last=z;was_=over;
            z=reach_*(1.-float(i+1)/7.);
            over=p.y+lean*z-level(top,length(vec2(p.x,z)));
            if(over<0.){found=true;break;}
          }
          if(!found){cover_=1.-ramp(0.,1.5*px,over);if(cover_<=0.)return c;}
          else z=mix(last,z,was_/max(was_-over,1e-5));
          vec2 h=vec2(p.x,z);
          float r=length(h),e=.02;
          float s=(level(top,r+e)-level(top,max(r-e,0.)))/(r+e-max(r-e,0.));
          n=normalize(vec3(-s*h.x/max(r,1e-4),1.,-s*h.y/max(r,1e-4)));
          lit=.42+1.05*max(dot(n,normalize(vec3(-.62*hand,.6,.35))),0.);
          lit*=top?mix(.55,1.,ramp(0.,.9,r)):1.;
          c=c*lit*1.25+.012;c/=1.+.3*c*c;
        }else{
          // Behind the glass it is a solid body, lit from one side.
          n=vec3(p.x/R,0.,reach_/R);
          lit=.5+.72*max(dot(n,normalize(vec3(-.45*hand,.25,.85))),0.);
          lit*=1.-.3*ramp(.8,1.,abs(p.x)/R)-.22*exp(d*16.);
          c*=mix(1.,lit,open);
        }
        if(!top){
          // The change itself: fresh sand still glows as it lands.
          float deep=heap(0.)-tall-p.y+.35*abs(p.x);
          float hot=exp(-max(deep,0.)*7.)*open*ramp(.19,.24,q)*(1.-ramp(.7,.78,q));
          c+=(c*1.5+soft(vec2(.5,.5))*.9+vec3(.1,.055,.02))*hot*(.8+.8*pulse.w)*(1.-.75*luma(min(c,1.)));
        }
        return c;
      }
      float cap(vec2 p,out vec3 c){
        // A disc with a rounded edge and a groove, seen a little from above.
        float px=2.*zoom()/height,R=1.72;
        float side=p.y>0.?1.:-1.,y=abs(p.y)-tall;
        float x=p.x/R,bow=.07*sqrt(max(1.-x*x,0.));
        float lo=side>0.?-.02-bow:-.01-bow,hi=side>0.?.17+bow:.15+bow;
        y=side>0.?p.y-tall:p.y+tall+.15;
        float a=(1.-ramp(R-px,R+px,abs(p.x)))*ramp(lo-px,lo+px,y)*(1.-ramp(hi-px,hi+px,y));
        if(a<=0.){c=vec3(0.);return 0.;}
        float edge=y-lo,depth=.16,k=clamp(edge/depth,0.,1.);
        if(edge<depth){
          float by=(k-.5)*2.;by=sign(by)*pow(abs(by),5.)+.55*(gauss((k-.42)*14.)-gauss((k-.58)*14.));
          c=brass(normalize(vec3(x,by*.8,sqrt(max(1.-x*x,.02)))));
        }else{
          float ring=length(vec2(x,(edge-depth-bow)/max(.07,.001)));
          c=brass(normalize(vec3(.05*x,1.,.55+.1*sin(ring*24.))))*.7;
          if(side<0.)c*=.35+.65*ramp(.55,1.,ring);
        }
        return a;
      }
      float post(vec2 p,out vec3 c){
        float px=2.*zoom()/height,y=abs(p.y)/tall;
        float r=.045+.022*gauss((y-.5)*3.)+.04*gauss((y-.0)*16.)+.035*(gauss((y-.13)*30.)+gauss((y-.86)*26.)+gauss((y-.95)*30.));
        float x=(abs(p.x)-1.58)*sign(p.x);
        float a=(1.-ramp(r-px,r+px,abs(x)))*step(y,1.);
        c=vec3(0.);if(a<=0.)return 0.;
        float s=clamp(x/r,-1.,1.);
        float e=.01,y2=y+e/tall;
        float r2=.045+.022*gauss((y2-.5)*3.)+.04*gauss((y2-.0)*16.)+.035*(gauss((y2-.13)*30.)+gauss((y2-.86)*26.)+gauss((y2-.95)*30.));
        c=brass(normalize(vec3(s,-(r2-r)/e*sign(p.y),sqrt(max(1.-s*s,.02)))));
        return a;
      }
      vec3 thing(vec2 p,float open){
        float px=2.*zoom()/height;
        float R=girth(p.y),e=.01;
        float inside=(1.-ramp(R-px,R+px,abs(p.x)))*step(abs(p.y),tall);
        vec3 c=inside<1.?room(p):vec3(0.);
        if(inside>0.){
          bool top=p.y>0.;
          float slope=(girth(p.y+e)-girth(p.y-e))/(2.*e);
          float x=clamp(p.x/R,-1.,1.),z=sqrt(max(1.-x*x,0.));
          vec3 n=normalize(vec3(x,-slope,z+.02));
          // Empty glass bends the room behind it.
          vec3 body=room(vec2(-p.x*.8,p.y)-n.xy*.5)*(.72+.2*z);
          float have=0.;
          float inner=R-.035*open;
          if(abs(p.x)<inner){
            vec3 s=sand(p,top,inner,open,have);
            have*=mix(1.,1.-ramp(inner-2.*px,inner,abs(p.x)),open);
            if(top)have*=mix(1.,1.-ramp(.985,1.,drained()/(full*full)),open);
            body=mix(body,s,have);
          }
          // What falls through the neck: a cord of grains that thickens on the beat.
          float flow=ramp(.12,.16,q)*(1.-ramp(.69,.72,q));
          float foot=heap(0.)-tall;
          if(!top||p.y<.12){
            float fall=sqrt(max(.12-p.y,0.));
            float w=(.021+.012*fall)*(1.+.5*pulse.x+.6*pulse.w*gauss((fract(age*1.4)*1.4-fall)*5.));
            float cord=(1.-ramp(w*.45,w,abs(p.x)))*flow*step(foot-.02,p.y);
            vec2 cell=vec2(p.x*150.,(fall*3.2-age*4.2)*24.);cell.y+=9.*hash21(vec2(floor(cell.x),salt));
            float k=hash21(floor(cell)+salt);
            vec3 was_=oldSand(vec2((k-.5)*.03,.03),0.);
            vec3 is=newSand(vec2((k-.5)*1.1,foot-.12),0.);
            vec3 s=mix(was_,is,ramp(.1,-.85,p.y+.25*(k-.5)));
            s*=1.35-1.2*dot(fract(cell)-.5,fract(cell)-.5);
            s=s*(1.+1.1*k)+.16*k*k+soft(vec2(.5))*.5;
            body=mix(body,s,cord*(.72+.28*step(.2,k))*open);
            body+=s*flow*open*.16*exp(-abs(p.x)*16.)*ramp(foot-.1,foot+.1,p.y);
          }
          vec3 r=reflect(vec3(0.,0.,-1.),n);
          float rim=pow(1.-z,2.6);
          float wall=ramp(R-.05,R-.03,abs(p.x));
          vec3 shine=lamps(n)+soft(.5+.5*r.xy)*rim*2.6+vec3(.5,.6,.7)*rim*.16;
          shine+=wall*(.08+.6*soft(vec2(.5+.4*x,.6)));
          vec3 whole=body*(1.-.3*rim*open)+(1.-min(body,1.))*shine*open;
          c=mix(c,mix(body,whole,open),inside);
        }
        if(open>0.){
          vec3 metal;
          float a=post(p,metal);c=mix(c,metal,a*open);
          a=cap(p,metal);c=mix(c,metal,a*open);
        }
        return c;
      }
      void main(){
        vec2 v=plane(st),p=v*zoom()+look();
        float open=away();
        // It stands on something dark and polished.
        float ground=-tall-.27;
        bool below=p.y<ground;
        vec2 at=below?vec2(p.x,2.*ground-p.y+.1):p;
        vec3 c=thing(at,open);
        if(below){
          float deep=ground-p.y;
          c=c*.34*exp(-deep*1.6)+soft(vec2(.5,.4))*.1*exp(-v.x*v.x);
          c+=soft(vec2(.5+.2*v.x,.5))*.3*exp(-deep*9.);
        }
        float far=dot(v/aspect,v/aspect);
        c*=1.-.24*far*open*ramp(.6,2.,zoom());
        c+=(hash21(gl_FragCoord.xy)-.5)/255.*open;
        if(calm>.5)c=mix(mix(was(st),c,ramp(0.,.18,q)),will(st),ramp(.8,.99,q));
        gl_FragColor=vec4(land(c),1.);
      }`,
      { haze: air.map },
    );
    const quad = new T.PlaneGeometry(2, 2);
    const flakes = new T.InstancedBufferGeometry();
    flakes.index = quad.index;
    flakes.setAttribute('position', quad.attributes.position);
    flakes.instanceCount = splashes + glitter;
    // Grains that leap from the heap, and glitter between us and the glass:
    // large and out of focus when it is near.
    const fly = kit.mesh(
      flakes,
      `${glass}
      varying vec2 at;
      varying vec4 tint;
      varying float blur;
      void main(){
        int i=gl_InstanceID;
        float k=hash21(vec2(float(i),salt)),k2=hash21(vec2(float(i)*1.3,7.)),k3=hash21(vec2(float(i)*.7,3.));
        vec2 p;float size,light;
        at=position.xy;
        if(i<${splashes}){
          float t=fract(age*(1.1+.5*k)+k2);
          float side=k3*2.-1.,foot=heap(0.)-tall;
          float leap=(.55+1.1*k)*(1.+.9*pulse.w);
          p=vec2(side*(.16+.75*k)*t,foot+leap*t*(1.-t)*.62-t*.55*abs(side)*(.1+.5*k)*.6);
          p.y=max(p.y,heap(abs(p.x))-tall-.02);
          size=.0035+.008*k*k*k;blur=0.;
          vec3 c=will(frame((p+vec2(0.,heart-.12))/newSize()))*1.1+.03;
          light=ramp(.2,.24,q)*(1.-ramp(.68,.72,q))*(1.-ramp(.75,1.,t))*(.55+.8*pow(abs(sin(age*9.*k+30.*k2)),3.));
          tint=vec4(c,light);
          if(abs(p.x)>girth(p.y)-.06)tint.a=0.;
          p=(p-look())/zoom();
        }else{
          float z=pow(k,1.7);           // 1 is right in front of the lens
          float turn_=age*(.1+.25*z)*hand+6.283*k2;
          p=vec2(cos(turn_)*(1.+.9*k3),1.9*fract(k3*7.1+age*.03*(1.+z))-.95+.12*sin(turn_*2.));
          p*=vec2(max(aspect.x,1.)*.75,aspect.y)*(1.+1.2*z)*mix(1.,free/zoom(),.35+.5*z);
          size=mix(.004,.085,z*z);blur=ramp(.25,.8,z);
          vec3 c=mix(was(vec2(k2,k3)),will(vec2(k3,k2)),ramp(.3,.7,q));
          light=away()*(.35+.65*pow(abs(sin(age*(1.+2.*k)+20.*k3)),4.))*mix(1.,.6,blur)*(1.-calm);
          tint=vec4(c*1.5+.1,light);
        }
        if(tint.a<=0.){gl_Position=vec4(2.,2.,0.,1.);return;}
        gl_Position=vec4((p+position.xy*size)/aspect,0.,1.);
      }`,
      `varying vec2 at;
      varying vec4 tint;
      varying float blur;
      void main(){
        float r=length(at);
        float disc=mix(1.-ramp(.45,1.,r),(1.-ramp(.86,1.,r))*(.55+.45*ramp(.5,.95,r)),blur);
        gl_FragColor=vec4(tint.rgb,tint.a*disc);
      }`,
      {},
      { transparent: true, blending: T.AdditiveBlending },
    );
    return ({ pass, target }) => {
      air.draw();
      scene(target);
      if (pass.q <= 0.02 || pass.q >= 0.98) return;
      kit.renderer.autoClear = false;
      fly(target);
    };
  },
};
