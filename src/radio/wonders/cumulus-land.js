import { backdrop } from '../stage.js';

// Everything behind the meadow: the blue, the sun, the lit clouds from the other
// passes, and a piece of country below them that lies in their shadow.
export function landscape(w) {
  return backdrop(
    w,
    /* glsl */ `
    uniform sampler2D rays,crumpled;
    uniform vec4 frame;
    uniform vec4 sun,disc,moon;
    uniform float aspect;
    uniform vec3 zenithTint,middleTint,lowTint,sunTint,landTint,hazeTint;
    uniform float night;
    // A great moment is coming: storm so far, how much of the bow is drawn, how
    // bright it is, and a second one. And the time of the rain.
    uniform vec4 gale;
    uniform float rain;
    // The colors of a rainbow, red outside (k=0) to violet inside (k=1).
    vec3 spectrumOf(float k){
      return clamp(1.25-abs(vec3(k)-vec3(.16,.47,.8))*3.1,0.,1.)+vec3(.35,0.,.0)*smoothstep(.82,1.,k);
    }
    // Rolling hills: height of the crest of layer k at x.
    float crest(float x,int k){
      float s=salt+float(k)*7.3;
      float a=k==0?.026:k==1?.034:.042;
      return -.33-.052*float(k)+a*(sin(x*(1.9-.3*float(k))+s)+.5*sin(x*4.3+s*1.7))+.004*noise(vec2(x*26.,s));
    }
    vec3 sky(vec3 ray,vec2 xy){
      vec2 q=ray.xy/max(.1,-ray.z)*4.;
      float px=.75*fwidth(q.y);
      float h=(q.y+.36)/1.4;
      vec3 c=mix(lowTint,middleTint,smoothstep(0.,.42,h));
      c=mix(c,zenithTint,smoothstep(.22,1.05,h+.05*q.x*sign(-sun.x)));
      vec2 toSun=q-sun.xy;
      float d=length(toSun);
      // High ice, combed by the wind: two learned fields bend its threads.
      vec4 comb=fieldAt(neuralA,field2,8,q*vec2(1.3,2.1)+vec2(.012*clock+salt,3.));
      vec4 fall=fieldAt(neuralB,field3,8,q*vec2(2.1,1.2)+vec2(-.01*clock,salt));
      vec2 ice=turn(.32+.25*movement.x)*q;
      ice+=.09*comb.xy+.05*fall.zw;
      float thread=texture(crumpled,ice*vec2(.19,1.05)+vec2(.0016*clock,.2*salt)).b;
      thread=.6*thread+.4*texture(crumpled,ice*vec2(.5,2.9)+vec2(.003*clock,.7)).b;
      float veil=smoothstep(.5,.78,thread+.09*comb.z)*smoothstep(-.05,.5,h)*.36;
      c=mix(c,mix(middleTint,sunTint*.8+lowTint*.25,.55),veil*(1.-.55*night));
      // Stars, each with a voice.
      if(night>.02){
        vec2 g=q*34.,cell=floor(g);
        float r=hash21(cell+7.);
        vec2 at=g-cell-.2-.6*vec2(hash21(cell+3.),hash21(cell+11.));
        float star=smoothstep(.84,1.,r)*exp(-dot(at,at)*mix(110.,420.,fract(r*91.)));
        c+=star*night*smoothstep(.1,.5,h)*vec3(.85,.92,1.15)*(.7+2.*lightBand(int(r*977.)));
      }
      vec3 warm=sunTint*(1.-night);
      c+=(1.-night)*(lowTint*(.3*exp(-1.5*d)+.35*exp(-4.5*d))+sunTint*.9*exp(-11.*d));
      // Too bright to have an edge at noon. Low in the haze it is a red ball.
      float k=length(q-disc.xy)/disc.z;
      float low=smoothstep(.35,-.2,disc.y);
      c+=(sunTint*1.8+.3)*disc.w*mix(exp(-1.6*k*k),1.-smoothstep(1.-px/disc.z,1.+px/disc.z,k),low);
      vec2 m=(q-moon.xy)/moon.z;
      float md=length(m);
      if(md<4.){
        float face=(1.-smoothstep(1.-px/moon.z,1.+px/moon.z,md))*moon.w;
        float seas=.72+.5*smoothstep(.35,.65,textureLod(crumpled,m*.09+.3,1.).b);
        c=mix(c,vec3(.95,.95,.88)*seas,face);
        c+=vec3(.32,.38,.6)*exp(-1.6*md)*moon.w*.6;
      }
      vec2 uv=vec2(xy.x/aspect,xy.y)*.5+.5;
      // Shafts: brighter where the way to the sun is open.
      float shaft=texture(rays,uv).r;
      float open=smoothstep(.25,1.,shaft);
      float beam=exp(-1.15*d)*(1.-night);
      c*=1.-.2*beam*(1.-open);
      c+=mix(sunTint,lowTint,.4)*beam*open*open*(.24+.12*mass.x);
      if(gale.x>0.){
        // The lid comes down, billow by billow, and it rains from under it.
        float way=q.x*sign(sun.x)+rain*.02;
        float bulge=abs(noise(vec2(way*2.6,salt))-.5)*.34+abs(noise(vec2(way*7.,salt+4.))-.5)*.13;
        float lip=1.04-.93*gale.x-bulge-.14*way*gale.x;
        float over=q.y-lip;
        // Bent out of its grid, or the billows would be bricks.
        vec2 roll=q*vec2(2.3,3.6)+1.7*vec2(noise(q*4.1+salt),noise(q*4.1+7.))+vec2(rain*.05,salt);
        float billow=noise(roll)*.62+noise(roll*2.4+noise(q*9.))*.38;
        vec3 slate=vec3(.022,.03,.055)+vec3(.11,.125,.17)*billow*billow;
        // A pale rim, where the last light catches it.
        slate+=vec3(.42,.4,.33)*exp(-abs(over)*26.)*(.4+.6*billow);
        c=mix(c,slate,smoothstep(-px*2.,.035,over)*min(1.,gale.x*1.6));
        float slant=(q.x+.24*q.y)*62.;
        float drop=noise(vec2(slant,(q.y+2.*rain)*5.5+noise(vec2(slant*.3,1.))*4.));
        float curtain=smoothstep(.3,.75,noise(vec2(way*1.7+3.,.5)));
        c+=vec3(.13,.16,.21)*smoothstep(.64,.95,drop)*curtain*smoothstep(.02,-.06,over)*smoothstep(.55,1.,gale.x);
      }
      if(q.y<-.2){
        for(int k=0;k<3;k++){
          float top=crest(q.x,k);
          float deep=top-q.y;
          float z=1./(.05+deep*6.);
          vec2 field=vec2(q.x*z*(1.6+.5*float(k)),z*3.+float(k)*5.);
          vec2 cell=floor(field+.35*vec2(noise(field*.8),noise(field*.8+9.)));
          float crop=hash21(cell+salt);
          vec3 green=landTint*(.85+.6*crop);
          green=mix(green,landTint.ggb*vec3(1.35,1.05,.45),step(.68,crop)*.7);
          green=mix(green,landTint*vec3(1.9,1.35,.25),step(crop,.17)*.7);
          float row=(field.x+crop*3.*field.y)*30.;
          green*=1.+.12*sin(row)*smoothstep(.9,.25,fwidth(row));
          // Hedges and little woods stand on the borders and along the crest.
          float wood=noise(vec2(q.x*(74.-14.*float(k)),float(k)*9.));
          float tall=.011*(1.+.45*float(k))*wood*smoothstep(.42,.62,noise(vec2(q.x*7.,float(k)*3.+salt)));
          float edge=deep+tall;
          vec2 seam=abs(fract(field+.35*vec2(noise(field*.8),noise(field*.8+9.)))-.5);
          float hedge=smoothstep(.43,.48,max(seam.x,seam.y))*smoothstep(.01,.04,deep)*.7;
          green=mix(green,landTint*vec3(.22,.32,.24),max(hedge*.8,step(deep,.0015)*.9));
          float slope=(crest(q.x+.02,k)-crest(q.x-.02,k))*12.*sign(sun.x);
          vec3 lit=green*(sunTint*(.8+.6*slope)+(.36*middleTint+.1*lowTint));
          float mist=exp(-float(k)*1.1)*.62*(1.-.5*smoothstep(0.,.09,deep));
          lit=mix(lit,hazeTint,mist);
          c=mix(c,lit,smoothstep(-px,px,edge));
        }
      }
      if(gale.z>0.){
        // The bow springs from one foot to the other.
        vec2 b=q-vec2(0.,-1.02);
        float r=length(b),turned=1.-atan(b.y,b.x)/3.14159;
        if(sun.x>0.)turned=1.-turned;
        float drawn=smoothstep(turned-.08,turned,gale.y*1.08)*gale.z*(1.-.45*night);
        float k=(1.79-r)/.25;
        float band=smoothstep(-.02,.3,k)*smoothstep(1.02,.68,k)*smoothstep(-.42,-.2,q.y);
        c=mix(c,spectrumOf(clamp(k,0.,1.))*.92+.08,band*drawn*.66);
        // Bright within it.
        c+=(sunTint*.5+.2)*.16*drawn*smoothstep(1.56,1.5,r)*smoothstep(.7,1.5,r)*step(-.33,q.y);
        if(gale.w>0.){
          float k2=(r-1.93)/.17;
          c=mix(c,spectrumOf(k2),smoothstep(0.,.2,k2)*smoothstep(1.,.8,k2)*drawn*gale.w*.5*smoothstep(-.42,-.2,q.y));
        }
      }
      return c;
    }
  `,
  );
}
