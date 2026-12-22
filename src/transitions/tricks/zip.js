import { clamp, mix, smooth } from '../../random.js';

// The old world was a jacket all along. Brass teeth rattle into place down the
// middle of the picture, the slider is pulled in two long tugs, and the cloth
// parts over the next world that was being kept warm inside. Then both halves
// are drawn aside.
export const zip = {
  name: 'zip',
  proxy: 'ribbons',
  seconds: 5.2,
  calm: true,
  // Two worlds that differ in light or warmth show best where the cloth parts.
  suits: (a, b) => 0.6 + 0.12 * Math.abs(a[3] - b[3]) + 0.1 * Math.abs(a[4] - b[4]),
  make(kit) {
    const mine = {
      line: { value: new kit.T.Vector4() }, // direction down the zip, how far each way it reaches, sewn so far
      pull: { value: new kit.T.Vector4() }, // place and speed of the slider, swing of its tab, halves drawn aside
      cloth: { value: 0 },
      near: { value: 1 },
    };
    const draw = kit.pass(
      `uniform vec4 line,pull;
      uniform float cloth,near;
      const float pitch=.05,big=1.24;   // big: size of all the brass
      vec2 fold(vec2 uv){return 1.-abs(1.-mod(uv,2.));}
      float box(vec2 p,vec2 b,float r){vec2 d=abs(p)-b+r;return length(max(d,0.))+min(max(d.x,d.y),0.)-r;}
      float cover(float d){return clamp(.5-d*height*.5,0.,1.);}
      float metal(float d){return cover(d*big);}
      // Half the width of the opening at the height u.
      float gape(float u){
        float x=max(pull.x-u-.06,0.);
        return .5*x*x/(x+.42)+pull.w*(1.+.1*sin(u*2.3+1.)+.05*sin(u*5.1+age*3.));
      }
      // Brass lit by a window above, and by both worlds.
      vec3 brass(vec2 tilt,vec2 at,float worn){
        vec3 n=normalize(vec3(tilt,.62)),l=normalize(vec3(-.4,.75,.55));
        float sky=smoothstep(-.35,.75,n.y+.25*n.x+.12*sin(at.y*7.+at.x*3.));
        vec3 around=mix(was(fold(frame(at+n.xy*.5))),will(fold(frame(at+n.xy*.5))),.5);
        vec3 c=mix(vec3(.3,.15,.05),vec3(1.,.77,.4),sky)*(.7+.5*max(dot(n,l),0.));
        c=mix(c,c*(.6+1.4*around)+.12*around,.5);
        float shine=pow(max(dot(n,normalize(l+vec3(0.,0.,1.))),0.),30.);
        return c*worn+vec3(1.,.93,.78)*shine*(.75+.5*pulse.w);
      }
      // The teeth of one side. x: coverage, yz: slope of the metal, w: shade under it.
      vec4 teeth(float side,float u,float v,float w,float slope){
        float c=1./sqrt(1.+slope*slope),d=(side*v-w)*c/big;
        u/=big;
        float s=u+d*slope*c-.25*side*pitch;
        float cell=floor(s/pitch),a=s-(cell+.5)*pitch;
        // They drop in one after the other, each a little too large at first.
        float born=clamp((line.w-cell*pitch*big)*4.,0.,1.);
        float grown=born*(1.+.9*(1.-born));
        if(grown<=0.||abs(d)>.09)return vec4(0.);
        vec2 q=vec2(d-.013,a)/grown;
        float head=box(q+vec2(.02,0.),vec2(.0125,.0112),.0055),stem=box(q-vec2(.004,0.),vec2(.027,.0074),.004);
        float e=min(head,stem)*grown;
        vec2 t=vec2(q.x/.031,q.y/.0112);t=t*t*t;
        t=vec2(t.x*side,-t.y);
        float under=1.-smoothstep(-.004,.012,box(q-vec2(.003,.006),vec2(.031,.011),.006));
        return vec4(metal(e),clamp(t,-1.,1.),under);
      }
      void main(){
        vec2 p=plane(st),down=line.xy,over=vec2(-down.y,down.x);
        float u=dot(p,down),v=dot(p,over),side=v<0.?-1.:1.;
        float w=gape(u),slope=(gape(u+.004)-gape(u-.004))/.008,c=1./sqrt(1.+slope*slope);
        float m=abs(v)-w,e=w>0.?m*c:abs(v)+.01;
        // Inside: the next world, a little nearer until the jacket is off.
        vec3 inside=will(frame(p*near));
        float deep=max(-e,0.);
        float left=1.-pull.w*.55;
        if(line.w>-9.)inside*=1.-(.62*exp(-deep*7.)+.2*exp(-deep*2.))*left*cloth;
        vec3 color=inside;
        // Outside: the old one on cloth, gathered beside the opening.
        float far=line.z,hold=min(w,.5*far);
        float gather=far/(far-hold),on=max(m,0.)*mix(gather,1.25,ramp(.3,1.,pull.w));
        float ease=clamp(w*3.,0.,1.)*exp(-m*1.1);
        float wave=on*17.+1.7*sin(u*2.1+side)+side*u*2.+age*.8*pull.w;
        float pleat=sin(wave)*.62+sin(wave*1.73+u*3.)*.38;
        vec2 home=down*(u-.035*w*pleat*ease)+over*side*(on+.012*ease*pleat);
        vec3 pic=was(fold(frame(mix(p,home,step(1e-5,w)))));
        // The closed seam pulls small dimples into the cloth.
        float seam=cloth*gauss(m*9.)*(1.-clamp(w*8.,0.,1.));
        float fall=(cos(wave)*.62+cos(wave*1.73+u*3.)*.65)*ease*side;
        float light=1.+cloth*(-.46*fall-.16*ease*(1.-pleat)+.1*seam*sin(u*tau/pitch*.25));
        float curl=clamp(1.-m/.16,0.,1.);
        light+=cloth*clamp(w*6.,0.,1.)*(.34*curl*curl*(side>0.?1.:-.55));
        // Threads, only where the screen can show them.
        vec2 yarn=vec2(on*side,u)*190.;
        float fine=clamp(height/1500.,.25,1.);
        float twill=sin((yarn.x+yarn.y)*3.1)*.5+.5*sin((yarn.x-yarn.y)*1.1);
        light+=cloth*fine*.055*twill;
        vec3 jacket=mix(pic,pic*light+.012*cloth*max(light-1.,0.),cloth);
        // The tape that carries the teeth, and the seam beside it.
        float sewn=smoothstep(-.02,.1,line.w-u);
        vec3 band=mix(vec3(.1,.085,.1),pic,.22)*(.85+.25*sin(yarn.y*2.2)*fine)*(1.+.3*(light-1.));
        band*=.72+.5*smoothstep(0.,.05,e);
        jacket=mix(jacket,jacket*.6,sewn*cloth*(1.-smoothstep(.0,.03,abs(e-.076))));
        jacket=mix(jacket,band,sewn*cover(e-.069));
        float stitch=box(vec2(e-.09,mod(u,.034)-.017),vec2(.0022,.0105),.002);
        jacket=mix(jacket,mix(vec3(.93,.86,.72),pic,.25)*light,.8*sewn*cover(stitch));
        color=mix(color,jacket,cover(-e));
        for(int i=0;i<2;i++){
          vec4 t=teeth(i==0?-1.:1.,u,v,w,slope);
          color*=1.-.55*t.w*(1.-t.x);
          if(t.x>0.)color=mix(color,brass(over*t.y+down*-t.z,p,.92),t.x);
        }
        // The slider, with a bridge that carries the tab.
        vec2 b=vec2(v,u-pull.x)/big;
        if(max(abs(b.x),abs(b.y))<.62){
          float wide=mix(.112,.078,smoothstep(-.1,.12,b.y));
          vec2 k=vec2(b.x*.1/wide,b.y);
          float body=box(k,vec2(.1,.118),.045)*.8;
          float notch=length((b-vec2(0.,-.142))*vec2(1.,.8))-.05;
          body=max(body,-notch);
          float a=pull.z,cs=cos(a),sn=sin(a);
          vec2 pivot=vec2(0.,.045),r=b-pivot;
          r=vec2(cs*r.x+sn*r.y,cs*r.y-sn*r.x);
          float reach=.36;
          float tab=box(r-vec2(0.,.5*reach),vec2(mix(.034,.056,clamp(r.y/reach,0.,1.)),.5*reach+.02),.03);
          tab=max(tab,.022-length(r-vec2(0.,.012)));
          tab=max(tab,-box(r-vec2(0.,.262),vec2(.027,.062),.026));
          float bridge=box(b-vec2(0.,.01),vec2(.019,.075),.019);
          // Shade on the cloth, longer below the tab.
          vec2 o=vec2(.02,-.035);
          float dim=1.-smoothstep(-.02,.06,box(k-o.yx*.5,vec2(.1,.118),.045));
          vec2 ro=r-vec2(.018,.03);
          dim=max(dim,.8*(1.-smoothstep(-.02,.05,box(ro-vec2(0.,.5*reach),vec2(.05,.5*reach+.02),.03))));
          color*=1.-.6*dim;
          vec2 t=vec2(k.x/.1,b.y/.118);t=t*t*t*t*t;t.x*=sign(b.x);t.y*=sign(b.y);
          t*=sign(t)*sign(vec2(k.x,b.y));
          vec3 gold=brass(over*t.x*.9-down*t.y*.9,p,1.);
          gold*=1.-.35*gauss((body+.02)/.004);
          color=mix(color,gold,metal(body));
          float bevel=clamp(1.+tab/.014,0.,1.);
          vec2 g=vec2(r.x,(r.y-.18)*.35);g/=max(length(g),1e-4);
          g=vec2(cs*g.x-sn*g.y,cs*g.y+sn*g.x);
          color*=1.-.5*metal(tab-.006);
          color=mix(color,brass((over*g.x-down*g.y)*bevel*bevel,p+.2*r,1.05),metal(tab));
          vec2 h=(b-vec2(0.,.01))/vec2(.019,.075);
          color*=1.-.5*metal(bridge-.006);
          color=mix(color,brass(over*h.x*.9-down*h.y*h.y*h.y*.8,p,1.1),metal(bridge));
        }
        gl_FragColor=vec4(land(color),1.);
      }`,
      mine,
    );
    return ({ pass, target }) => {
      const { q, hand, sound } = pass;
      const { x, y } = kit.u.aspect.value;
      const lean = 0.13 * hand * (pass.calm ? 0.4 : 1);
      const down = [Math.sin(lean), -Math.cos(lean)];
      const long = Math.abs(x * down[0]) + Math.abs(y * down[1]);
      const across = Math.abs(x * down[1]) + Math.abs(y * down[0]);
      mine.cloth.value = smooth(0, 0.07, q);
      mine.line.value.set(
        ...down,
        across + 0.25,
        q > 0 ? mix(-long - 0.1, long + 0.4, clamp((q - 0.02) / 0.17)) : -10,
      );
      // Two tugs, the second one longer and bolder.
      const first = smooth(0.16, 0.38, q),
        second = clamp((q - 0.41) / 0.29) ** 1.7;
      const place = -long - 0.5 + 0.6 * smooth(0.09, 0.17, q);
      const slider = mix(place, long + 0.7, 0.36 * first + 0.64 * second);
      const speed = first * (1 - first) * 4 + (second > 0 && second < 1 ? 1 : 0);
      // The tab rattles while it is pulled and swings on the beat.
      const swing = 0.16 * Math.sin(pass.age * 9) * (1 - 0.8 * Math.min(1, speed)) + 0.12 * hand * sound[3];
      const aside = smooth(0.6, 0.92, q);
      mine.pull.value.set(slider, speed, swing * (pass.calm ? 0.4 : 1), aside * aside * (across + 0.35));
      mine.near.value = pass.calm ? 1 : 1 - 0.09 * (1 - smooth(0.3, 0.92, q));
      draw(target);
    };
  },
};
