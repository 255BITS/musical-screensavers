import { clamp, mix, smooth } from '../../random.js';

// Still water rises over the old picture, and what it reflects is not the old
// world but the next one. Then the camera tips over the horizon. Upside down
// becomes right way up, the reflection is the place itself, and the old world
// is only an image in the water that drains away.
export const mirror = {
  name: 'mirror',
  proxy: 'wave',
  seconds: 5.6,
  // Calm pictures leave the water clear, and warm over cold tells them apart.
  suits: (a, b) => 0.6 - 0.1 * (a[5] + b[5]) + 0.1 * Math.abs(a[4] - b[4]),
  make(kit) {
    const mine = {
      level: { value: 0 },
      roll: { value: 0 },
      zoom: { value: 1 },
      tipped: { value: 0 },
    };
    const draw = kit.pass(
      `uniform float level,roll,zoom,tipped;
      // Slope of the water at a place on it: a long swell, a fine chop, and
      // rings that spread from where a beat has touched it.
      vec2 slope(vec2 w,float fine){
        vec2 s=.5*vec2(cos(w.x*1.7+.6*w.y+age*1.1),cos(w.y*2.3-.5*w.x-age*1.4));
        vec2 e=vec2(.09,0.);
        vec2 u=w*vec2(1.6,3.1)+vec2(0.,-age*.55);
        float n=noise(u);
        s+=vec2(noise(u+e)-n,noise(u+e.yx)-n)*5.5*fine;
        for(int i=0;i<4;i++){
          float k=float(i),t=age-.5-1.05*k;
          if(t>0.){
            vec2 d=w-vec2(2.6*(hash21(vec2(k,salt))-.5),1.2+1.7*hash21(vec2(salt,k)));
            float r=length(d),z=r-t*1.5;
            s+=d/max(r,.05)*cos(z*11.)*gauss(z*1.6)*exp(-.75*t)*(1.1+2.2*pulse.x);
          }
        }
        return s;
      }
      void main(){
        vec2 p=plane(st),P=rot(-roll)*p*zoom;
        // While the picture lies on its side it is stretched to fill the frame.
        vec2 lie=abs(vec2(cos(roll),sin(roll)));
        vec2 fill=max(vec2(1.),zoom*vec2(dot(aspect,lie),dot(aspect.yx,lie))/aspect);
        // Halfway over, neither side is water: both are simply there.
        float still=1.-ramp(0.,.5,tipped);
        float swell=.012*sin(p.x*3.1+age*2.2)+.008*sin(p.x*7.3-age*3.1);
        float line=level+swell*(1.+2.*pulse.x);
        bool below=P.y<line;
        float d=abs(P.y-line);
        float wet=below?still:ramp(.5,1.,tipped);
        vec2 Q=(below?-P:P)/fill;
        vec2 O=(below?P:-P)/fill;
        // Distance over the water grows towards the horizon.
        float far=1./(d+.16);
        vec2 on=vec2(P.x*far*.75,far);
        vec2 s=wet>.001?slope(on,ramp(.0,.25,d)):vec2(0.);
        vec2 push=s*vec2(.018,.05)*(.12+1.25*d)*wet;
        vec2 look=frame(Q+push);
        vec3 image=below?will(look):was(look);
        // Water smears an image downwards, more so the nearer it is.
        if(wet>.001){
          float jitter=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
          vec3 sum=vec3(0.);
          for(int i=0;i<6;i++){
            vec2 o=look+vec2(0.,((float(i)+jitter)/6.-.5)*.045*d*wet);
            sum+=below?will(o):was(o);
          }
          image=mix(image,sum/6.,.85);
        }
        // Looking down into it we see the drowned picture, out along it the sky.
        float graze=pow(1./(1.+.95*d),2.2);
        float shine=mix(1.,mix(.34,1.,graze)+.16*clamp(s.y,-1.,1.)*ramp(0.,.3,d),wet);
        vec2 deep=frame(O+s*.02*wet);
        vec3 sunk=(below?was(deep):will(deep));
        sunk=mix(vec3(luma(sunk)),sunk,.7)*vec3(.34,.52,.6)*exp(-d*.55);
        vec3 c=mix(sunk,image,clamp(shine,0.,1.));
        // Light along the horizon, drawn from both worlds where they touch.
        vec2 rim=vec2(P.x,line)/fill;
        vec3 glow=(was(frame(rim+vec2(0.,.05)))+will(frame(-rim+vec2(0.,.05)))+was(frame(rim+vec2(.2,.16)))+will(frame(vec2(.2,.16)-rim)))*.25;
        glow=glow*.9+vec3(.3,.34,.38);
        float live=ramp(0.,.06,q)*ramp(1.,.94,q);
        float px=zoom/height*2.;
        float hair=gauss(d/(1.6*px)),bloom=exp(-d*16.)*.4+exp(-d*3.6)*.13;
        c+=glow*live*(hair*.75+bloom*(.8+.6*pulse.w));
        // Sparks of that light on the crests.
        float spark=pow(clamp(s.y*.62,0.,1.),5.)*exp(-d*2.4)*wet;
        c+=glow*live*spark*(.5+pulse.z);
        gl_FragColor=vec4(land(c),1.);
      }`,
      mine
    );
    return ({ pass, target }) => {
      const { q } = pass;
      const deep = kit.u.aspect.value.y * 1.12 + 0.12;
      const flood = smooth(0, 0.4, q),
        drain = smooth(0.66, 1, q);
      const over = smooth(0, 1, smooth(0.27, 0.77, q) * 0.5 + clamp((q - 0.27) / 0.5) * 0.5);
      mine.level.value = deep * (drain - 1 + flood);
      mine.tipped.value = over;
      mine.roll.value = Math.PI * over * pass.hand;
      mine.zoom.value = mix(1, 0.78, Math.sin(Math.PI * over) ** 2);
      draw(target);
    };
  },
};
