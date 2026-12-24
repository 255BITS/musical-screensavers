import { clamp } from '../../random.js';
import { album, albumGLSL, albumSize, beats, beatsGLSL, glideGLSL } from './parts.js';

// Escher's Print Gallery without a frame anywhere. The next picture grows out
// of the heart of the old one, the old one out of the heart of that, and so on
// without end. The logarithm of the plane turns this nest into a wallpaper.
// Tilt the wallpaper until one turn leads two pictures further in, and the nest
// becomes two arms of one spiral, one for each scene. Each melts into the other
// along its whole length, the bright shapes of both reaching across the seam.
// We fall in along them until the last picture uncoils and lies flat.
export const droste = {
  name: 'droste',
  proxy: 'spiral',
  seconds: 9.6,
  linger: [[0.55, 0.12, 1.1]],
  // A subject near the middle of both frames gives the arms something to carry.
  suits: (a, b, heroes) =>
    0.6 + 0.1 * (a[6] > 0) + 0.1 * (b[6] > 0) + 0.1 * Boolean(heroes?.[0]) + 0.1 * a[5],
  make(kit) {
    const pages = album(kit);
    const pulse = beats();
    const { Vector2 } = kit.T;
    const hearts = [new Vector2(), new Vector2()];
    const draw = kit.pass(
      `${albumGLSL}${beatsGLSL}${glideGLSL}
      uniform vec2 heartA,heartB;      // where the old picture opens, and what the new one turns about
      const float deep=1.12;           // log of the size of a picture over that of the next
      const float lean=2.*deep/tau;    // two pictures in one turn
      const float melt=.46;            // the share of that in which one becomes the other
      const vec2 oval=vec2(1.3,1.);
      float round_(vec2 p){return length(p/oval);}
      // How much of a picture around its heart can be shown without its edge.
      float room(vec2 heart){vec2 r=(aspect-abs(heart))/oval;return min(r.x,r.y);}
      // Four reads that blend sixteen texels: a picture ten times its size stays smooth.
      vec3 near4(bool fresh,vec2 uv){
        vec2 size=aspect*height,x=clamp(uv,0.,1.)*size-.5,i=floor(x),f=x-i;
        vec2 w3=f*f*f/6.,w0=(1.-f)*(1.-f)*(1.-f)/6.;
        vec2 w1=2./3.-f*f*(1.-.5*f),w2=1.-w0-w1-w3,g=w0+w1,h=w2+w3;
        vec2 lo=(i-.5+w1/g)/size,hi=(i+1.5+w3/h)/size;
        if(fresh)return g.y*(g.x*will(lo)+h.x*will(vec2(hi.x,lo.y)))+h.y*(g.x*will(vec2(lo.x,hi.y))+h.x*will(hi));
        return g.y*(g.x*was(lo)+h.x*was(vec2(hi.x,lo.y)))+h.y*(g.x*was(vec2(lo.x,hi.y))+h.x*was(hi));
      }
      vec3 look(bool fresh,vec2 p,float lod){
        vec2 uv=frame(p);
        if(lod+log2(height*aspect.x/${albumSize}.)<-.6)return near4(fresh,uv);
        return fresh?willAt(uv,lod):wasAt(uv,lod);
      }
      #define pixel_ (2./height)
      // One picture of the nest. own is 1 at its rim, px the size of a pixel in it.
      vec3 leaf(bool fresh,vec2 own,float px){
        vec2 heart=fresh?heartB:heartA;
        float s=room(heart);
        // What is blown up far beyond its size passes us in the dark, or its own
        // small stirrings would flicker over the whole view.
        float blown=pixel_/(px*s);
        return look(fresh,heart+own*s,log2(${albumSize}.*px*s*.5/aspect.x))*mix(1.,.1,ramp(1.25,3.,blown));
      }
      // Bright shapes reach further over the seam than the dark around them.
      float over(float t,vec3 under,vec3 upper){
        t=clamp(t,0.,1.);
        t+=1.7*t*(1.-t)*clamp(1.6*(luma(upper)-luma(under)),-.75,.75);
        return smoothstep(.06,.94,t);
      }
      void main(){
        vec2 p=plane(st)-heartA*(1.-ramp(.15,.8,q));
        float e=glide(q,.22);
        // Log sizes of the opening and of the last picture. They sail past the
        // screen one after the other at one speed.
        float gone=log(1.8*round_(aspect)),mouth=mix(-1.45,2.*deep+gone,e),last=mouth-2.*deep;
        float l=log(max(length(p),1e-5)),a=atan(p.y,p.x)*hand;
        float turnIn=ramp(.0,.3,q);
        float pixel=2./height;
        // Everything turns by the log of its distance: harder further in.
        float curl=lean*turnIn*hand;
        // Outside of the opening: the old picture, drawn into the whirl.
        float size=length(aspect),open=exp(mouth)*.3+.05;
        float wound=1.5*curl*log((exp(l)+open)/(size+open))*(1.-smoothstep(.65,1.,exp(l)/size));
        float near=exp(-.55*ramp(0.,.5,q));
        vec3 c=look(false,rot(wound)*p*near+heartA,log2(${albumSize}.*pixel*near*.5/aspect.x));
        vec2 m=rot(curl*(l-mouth))*p;
        float inside=mouth-log(max(round_(m),1e-6));
        // Every beat falls down the well.
        float wave=0.;
        for(int i=0;i<4;i++){float b=beats[i];wave+=ramp(0.,.3,b)*exp(-1.8*b)*gauss((l-.6+5.*b)*1.3);}
        wave*=ramp(.1,.3,q)*(1.-ramp(.8,.95,q));
        if(inside>0.&&q>0.){
          // log z times (1 + i lean): the wallpaper on its slant.
          float u=l-mouth-lean*a,v=a+lean*(l-mouth);
          vec2 z=vec2(cos(v),sin(v)*hand);
          // u counts sizes. Slide it into the nest until the picture fits.
          float b=log(round_(z))+u;
          float k=ceil(-b/deep-1e-5)-1.;
          float depth=b+deep*k;  // -deep..0 within its own picture
          vec2 own=z*exp(u+deep*k);
          bool fresh=mod(k,2.)<.5;
          float px=pixel*exp(u+deep*k-l)*sqrt(1.+lean*lean);
          // It lies a little in the shade where the next one rises out of it.
          vec3 upper=leaf(fresh,own,px)*(1.-.42*exp(-3.5*(depth+deep)));
          float t=-depth/(deep*melt);
          if(t<1.){
            vec3 under=leaf(!fresh,own*exp(-deep),px*exp(-deep))*.58;
            float s=over(t,under,upper);
            upper=mix(under,upper,s);
          }
          // The arms sink a little towards the middle, like a funnel.
          upper*=mix(1.,.66+.34*ramp(-3.2,-.2,l-last),ramp(.05,.25,q));
          c=mix(c,upper,over(inside/.6,c,upper)*ramp(0.,.12,q));
        }
        c*=1.+.28*wave*(1.-.85*luma(c));
        // The last one: the next picture alone. It uncoils as it comes. Its soft rim
        // grows past the screen while the picture in it comes to rest at its size.
        float L=exp(last),rim=round_(p)/L;
        if(rim<1.){
          float open=ramp(.3,1.15,L),s=room(heartB)/L;
          vec2 w=rot(2.*curl*(1.-open)*log((exp(l)/L+.09)/1.6))*p;
          s=pow(1.+pow(s,8.),.125)*mix(.86,1.,max(1.-ramp(.0,1.1,L),ramp(.86,1.,q)));
          vec3 fin=look(true,heartB*(1.-open)+w*s,log2(${albumSize}.*pixel*s*.5/aspect.x));
          c=mix(c,fin,over(2.4*(1.-rim),c,fin));
        }
        gl_FragColor=vec4(land(c),1.);
      }`,
      { ...pages.uniforms, ...pulse.uniforms, heartA: { value: hearts[0] }, heartB: { value: hearts[1] } },
    );
    let then = 0;
    return ({ prev, next, pass, target, first }) => {
      pages.update(prev, next);
      pulse.listen(pass, first);
      const { x, y } = kit.u.aspect.value;
      const ease = first ? 1 : 1 - Math.exp(-3 * Math.max(0, pass.age - then));
      then = pass.age;
      // A subject may come, go or jump. The spiral follows it softly.
      hearts.forEach((heart, i) => {
        const [hx, hy] = pass.heroes?.[i] ?? [0, 0];
        heart.x += (clamp(hx, -0.35 * x, 0.35 * x) - heart.x) * ease;
        heart.y += (clamp(hy, -0.3 * y, 0.3 * y) - heart.y) * ease;
      });
      draw(target);
    };
  },
};
