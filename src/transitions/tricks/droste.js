import { album, albumGLSL, albumSize, beats, beatsGLSL, glideGLSL } from './parts.js';

// Escher's Print Gallery. A small copy of the old picture opens inside the old
// picture, and inside that a copy of the next one, and so on without end. The
// logarithm of the plane turns this row of frames into a wallpaper. Tilt the
// wallpaper until one turn leads two frames further in, and the nest becomes a
// pair of spiral arms, one for each scene. We fall in along them until the last
// frame, which holds only the next picture, uncoils and lies flat.
export const droste = {
  name: 'droste',
  proxy: 'spiral',
  seconds: 5.4,
  // A subject near the middle of both frames gives the arms something to carry.
  suits: (a, b, heroes) =>
    0.6 + 0.1 * (a[6] > 0) + 0.1 * (b[6] > 0) + 0.1 * Boolean(heroes?.[0]) + 0.1 * a[5],
  make(kit) {
    const pages = album(kit);
    const pulse = beats();
    const draw = kit.pass(
      `${albumGLSL}${beatsGLSL}${glideGLSL}
      const float deep=1.3;            // log of the size of a frame over that of the next
      const float lean=2.*deep/tau;    // two frames in one turn
      // The size of the smallest frame of this shape about the middle that holds p.
      float boxed(vec2 p){vec2 d=abs(p)/aspect;return max(d.x,d.y);}
      vec3 look(bool fresh,vec2 p,float lod){
        vec2 uv=frame(p);
        return fresh?willAt(uv,lod):wasAt(uv,lod);
      }
      // A thin pale edge around a picture that lies on another one. d is the
      // distance to its rim in units of its own size, inside positive.
      vec3 mounted(vec3 c,float d,float px,float on){
        float line=.011;
        float card=1.-smoothstep(line-px,line+px,d);
        // A dark hairline outside hides the steps of the cut.
        vec3 paper=vec3(.93,.9,.83)*mix(.25,1.,smoothstep(0.,1.8*px,d));
        c=mix(c,paper,card*on*.9);
        return c*(1.-.35*on*gauss((d-line)/.012)*step(line,d));
      }
      void main(){
        vec2 goal=heroA.xy*.8;
        vec2 p=plane(st)-goal*(1.-ramp(.15,.8,q));
        float e=glide(q,.24);
        // Log sizes of the opening and of the last frame. They sail past the
        // screen one after the other at one speed.
        float mouth=mix(-2.7,4.4,e)+log(max(ramp(0.,.2,q),1e-6)),last=mouth-4.4;
        float l=log(max(length(p),1e-5)),a=atan(p.y,p.x)*hand;
        float turnIn=ramp(.0,.25,q),turnOut=1.-ramp(.74,.99,q);
        float pixel=2./height;
        // Everything turns by the log of its distance: harder further in.
        float curl=lean*turnIn*hand;
        // Outside of the opening: the old picture, drawn into the whirl.
        float size=length(aspect),open=exp(mouth)*.3+.05;
        float wound=1.3*curl*log((exp(l)+open)/(size+open))*(1.-smoothstep(.65,1.,exp(l)/size));
        float near=exp(-.5*ramp(0.,.5,q));
        vec3 c=look(false,rot(wound)*p*near+goal,log2(${albumSize}.*pixel*near*.5/aspect.x));
        vec2 m=rot(curl*(l-mouth))*p;
        float inside=log(max(boxed(m),1e-6))-mouth;
        c*=1.-.65*exp(-max(inside,0.)*6.)*ramp(.0,.06,q);
        // Every beat falls down the well.
        float wave=0.;
        for(int i=0;i<4;i++){float b=beats[i];wave+=exp(-1.8*b)*gauss((l-.6+5.*b)*1.3);}
        wave*=ramp(.1,.3,q)*(1.-ramp(.8,.95,q));
        if(inside<0.){
          // log z times (1 + i lean): the wallpaper on its slant.
          float u=l-mouth-lean*a,v=a+lean*(l-mouth);
          vec2 z=vec2(cos(v),sin(v)*hand);
          // u counts sizes. Slide it into the nest until the box fits.
          float b=log(boxed(z))+u;
          float k=ceil(-b/deep-1e-5)-1.;
          float depth=b+deep*k;  // -deep..0 within its own frame
          vec2 own=z*exp(u+deep*k);
          bool fresh=mod(k,2.)>.5;
          float grow=exp(u+deep*k-l)*sqrt(1.+lean*lean);
          float px=pixel*grow;
          c=look(fresh,own,log2(${albumSize}.*px*.5/aspect.x));
          float fine=1.-smoothstep(.02,.12,px);
          c=mounted(c,1.-exp(depth),px,fine);
          c=mounted(c,-inside,pixel*exp(-mouth),1.-smoothstep(.02,.12,pixel*exp(-mouth)));
          // The next frame lies on this one and throws a shadow on it.
          c*=1.-.55*fine*exp(-(depth+deep)*9.);
          // Every frame in is a little deeper in the dark.
          c*=mix(1.,.72+.28*ramp(-3.6,-.4,l-last),ramp(.0,.2,q));
        }
        c*=1.+.5*wave*(1.-.85*luma(c));
        // The last frame: the next picture alone. It uncoils as it comes.
        float L=exp(last);
        vec2 w=rot(2.3*curl*turnOut*log((exp(l)/L+.09)/1.6))*p/L;
        float rim=log(max(boxed(w),1e-6));
        float px=pixel/L,on=1.-ramp(.95,.998,q);
        if(rim>0.)c*=1.-.65*exp(-rim*6.)*on;
        else{
          c=look(true,w,log2(${albumSize}.*px*.5/aspect.x));
          c=mounted(c,1.-exp(rim),px,on*(1.-smoothstep(.02,.12,px)));
        }
        gl_FragColor=vec4(land(c),1.);
      }`,
      { ...pages.uniforms, ...pulse.uniforms }
    );
    return ({ prev, next, pass, target, first }) => {
      pages.update(prev, next);
      pulse.listen(pass, first);
      draw(target);
    };
  },
};
