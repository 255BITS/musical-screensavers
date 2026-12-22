import { stage } from './studio.js';
import { album, albumGLSL, beats, beatsGLSL } from './parts.js';

// The old picture turns out to be knitted. Somebody pulls the loose end: it
// comes undone row by row, back and forth, and the crinkled yarn runs across
// the room and knits itself up as the next picture.
// There is one thread from the first stitch to the last. Its shape in the cloth
// is the usual curve of a knitted loop, so the loops really hold each other,
// and freeing a stitch only lets that curve go slack.
const most = 4400,
  steps = 16;

export const knit = {
  name: 'knit',
  proxy: 'weave',
  seconds: 6,
  calm: true,
  // Broad shapes survive being knitted. Fine lines get lost between stitches.
  suits: (a, b) => 0.66 + 0.1 * a[3] + 0.1 * b[3] - 0.12 * Math.max(0, a[5]) - 0.12 * Math.max(0, b[5]),
  make(kit) {
    const { T } = kit;
    const pages = album(kit);
    const pulse = beats(),
      deep = stage(kit);
    const cloth = { value: new T.Vector4() }; // columns, rows, size of a stitch
    const fronts = { value: new T.Vector4() }; // unravelled up to, knitted up to, relief, zoom
    const shared = `${albumGLSL}${beatsGLSL}
      uniform vec4 cloth,fronts;
      uniform float shading;
      vec2 focus(){return vec2(-hand*.45,.8)*aspect;}
      float ripple(vec2 p){
        float w=0.;
        for(int i=0;i<4;i++){float b=beats[i];w+=exp(-2.*b)*gauss((length(p)-3.2*b)*2.6);}
        return w;
      }`;
    const all = { ...pages.uniforms, ...pulse.uniforms, cloth, fronts };
    const ground = kit.pass(
      `${shared}
      void main(){
        vec2 p=(plane(st)-focus())/fronts.w+focus();
        vec2 uv=frame(p);
        float row=floor((.5*cloth.y*cloth.w-p.y)/cloth.w);
        float way=mod(row,2.)<.5?hand:-hand;
        float s=(row+.5)*cloth.x+way*p.x/cloth.z;
        float held=smoothstep(-1.,1.,s-fronts.x),made=smoothstep(-1.,1.,fronts.y-s);
        vec3 room=mix(wasSoft(uv,7.),willSoft(uv,7.),ramp(.2,.8,q));
        // A blurred wall some way behind, never quite dark.
        room=room*.62*(1.15-1.1*dot(st-.5,st-.5))+vec3(.03,.026,.034);
        // The cloth has a thickness: its cut edges throw a shade on the wall.
        float above=(.5*cloth.y-(fronts.x/cloth.x))*cloth.w,below=(.5*cloth.y-(fronts.y/cloth.x))*cloth.w;
        room*=1.-.5*exp(-max(p.y-above,0.)*14.)-.6*exp(-max(below-p.y,0.)*7.);
        vec3 c=room;
        c=mix(c,was(uv)*(1.-.86*fronts.z),held);
        c=mix(c,will(uv)*(1.-.86*fronts.z),made);
        gl_FragColor=vec4(c,1.);
      }`,
      all
    );
    const { InstancedBufferGeometry, PlaneGeometry } = T;
    const strip = new PlaneGeometry(2, 1, 1, steps);
    const thread = new InstancedBufferGeometry();
    thread.index = strip.index;
    thread.setAttribute('position', strip.attributes.position);
    thread.instanceCount = most;
    const curve = `${shared}
      varying vec2 home;
      varying vec4 lay;     // across, along, depth, looseness
      varying vec3 lean;    // direction on the screen, new color
      // Where the thread is after s stitches: in the cloth, and at large.
      vec3 loop(float s,out float way){
        float row=floor(s/cloth.x),c=s-row*cloth.x,o=tau*fract(s);
        way=mod(row,2.)<.5?hand:-hand;
        return vec3(way*((c-.5*cloth.x)*cloth.z+.235*cloth.z*sin(2.*o)),
          (.5*cloth.y-row-.5-smoothstep(cloth.x-1.,cloth.x,c))*cloth.w+.62*cloth.z*cos(o),-cos(2.*o));
      }
      float tight;
      float slack(float s){
        return smoothstep(0.,5.,fronts.x-s)*smoothstep(0.,5.,s-fronts.y);
      }
      vec3 place(float s,vec3 held,float way){
        float free=slack(s);
        if(free<=0.)return held;
        float o=tau*fract(s);
        // Slack yarn keeps the crinkle of the loop it was.
        vec3 v=held;
        v.x-=way*.17*cloth.z*sin(2.*o)*free;
        v.y-=.36*cloth.z*cos(o)*free;
        float ease=smoothstep(0.,4.*cloth.x,fronts.x-s)*smoothstep(0.,3.*cloth.x,s-fronts.y);
        float f=s-240.*q,k=age*1.7;
        vec2 drift=vec2(.34*sin(f*.021+k)+.12*sin(f*.057-1.3*k),
          .30*sin(f*.0173-.8*k+salt)+.13*sin(f*.049+k)+.05*sin(f*.13));
        // It hangs wider than the cloth, so that it turns back out of sight.
        v.x*=1.+.42*ease;
        v.xy+=drift*ease*(1.+.5*pulse.x);
        // Yarn that has been pulled out waits beside the frame until the pull is
        // over, and then all of it slides in.
        v.x+=hand*2.8*aspect.x*(1.-ramp(.27,.45,q))*smoothstep(0.,2.*cloth.x,fronts.x-s)*free;
        v.z+=free*(5.2+2.*sin(f*.037)+1.5*sin(f*.011+salt));
        // At first the end is pulled hard, across the cloth and out of the frame.
        float taut=1.-ramp(.3,.42,q);
        if(taut>0.){
          float w;
          vec3 from=loop(fronts.x,w);
          vec2 exit=vec2(hand*1.25,-1.35)*aspect,d=exit-from.xy;
          float far=(fronts.x-s)*.62*cloth.z,l=length(d);
          taut*=1.-smoothstep(1.2,1.9,far/l);tight=taut*free;
          vec2 along=d/l,side=vec2(-along.y,along.x);
          float sag=sin(min(far/l,1.)*pi);
          vec2 p=from.xy+along*far+side*(.34*cloth.z*sin(o)+.12*sag*sin(5.*age)*(1.+pulse.x))-vec2(0.,.16)*sag;
          v=mix(v,vec3(p,9.),taut*smoothstep(0.,3.,fronts.x-s));
        }
        return v;
      }
      void main(){
        float s=float(gl_InstanceID)+.5-position.y;
        if(float(gl_InstanceID)>=cloth.x*cloth.y){gl_Position=vec4(2.,2.,2.,1.);return;}
        float way,other;
        tight=0.;
        // Stay in the same row for the second point.
        float t=position.y>0.?s+.02:s-.02;
        vec3 held=loop(clamp(s,float(gl_InstanceID)+.0001,float(gl_InstanceID)+.9999),way);
        vec3 near=loop(clamp(t,float(gl_InstanceID)+.0001,float(gl_InstanceID)+.9999),other);
        vec3 v=place(s,held,way),n=place(t,near,other);
        vec2 dir=normalize((n.xy-v.xy)*(position.y>0.?1.:-1.)+1e-7);
        vec2 rest=normalize((near.xy-held.xy)*(position.y>0.?1.:-1.)+1e-7);
        float free=slack(s);
        float thick=cloth.z*mix(.205,.2,free)*(1.+.35*tight);
        vec2 off=vec2(-dir.y,dir.x)*position.x*thick;
        home=held.xy+vec2(-rest.y,rest.x)*position.x*thick;
        float dyed=s<fronts.y?1.:s>fronts.x?0.:ramp(.15,.85,(fronts.x-s)/max(fronts.x-fronts.y,1.));
        lay=vec4(position.x,s,v.z,free);
        lean=vec3(dir,dyed);
        if(shading>.5){
          // The shade of the slack yarn on whatever lies under it.
          if(free<=.01){gl_Position=vec4(2.,2.,2.,1.);return;}
          v.xy+=vec2(.022,-.034)*free;v.z=1.4;
        }
        vec2 p=(v.xy+off-focus())*fronts.w+focus();
        gl_Position=vec4(p/aspect,-v.z*.06,1.);
      }`;
    const wool = `${shared}
      varying vec2 home;
      varying vec4 lay;
      varying vec3 lean;
      void main(){
        if(shading>.5){gl_FragColor=vec4(0.,0.,0.,.5*lay.w*fronts.z);return;}
        vec2 uv=frame(home);
        vec3 c=lean.z<=0.?was(uv):lean.z>=1.?will(uv):mix(was(uv),will(uv),lean.z);
        // Slack yarn catches more light than the cloth, or a night sky would be lost.
        c=mix(c,pow(c,vec3(.72))*1.12+.035,lay.w*fronts.z);
        float v=lay.x,round=sqrt(max(0.,1.-v*v));
        vec2 dir=normalize(lean.xy);
        vec3 n=normalize(vec3(vec2(-dir.y,dir.x)*v,round+.15));
        // Three plies, twisted, with a few stray fibers.
        float ply=sin(tau*(lay.y*5.+v*.42));
        float hair=noise(vec2(lay.y*34.+v*3.,v*5.+floor(lay.y)));
        n.xy+=dir*.3*cos(tau*(lay.y*5.+v*.42));
        float light=max(dot(normalize(n),normalize(vec3(-.45,.7,.75))),0.);
        float shade=(.34+1.02*light)*(.86+.16*ply)*(.86+.3*hair);
        shade*=mix(mix(.62,1.12,.5+.5*lay.z),1.12,lay.w);
        shade*=1.+.45*ripple(home-focus());
        shade*=.45+.55*smoothstep(0.,.5,round);
        vec3 sheen=vec3(.05,.045,.04)*light*light*(.6+.4*ply);
        gl_FragColor=vec4(land(mix(c,c*shade*1.12+sheen*(.4+luma(c)),fronts.z)),1.);
      }`;
    const yarn = kit.mesh(thread, curve, wool, { ...all, shading: { value: 0 } }, { depth: true });
    const shade = kit.mesh(
      thread,
      curve,
      wool,
      { ...all, shading: { value: 1 } },
      { depth: true, transparent: true }
    );
    const clamp = (x) => Math.max(0, Math.min(1, x));
    const ramp = (a, b, x) => {
      const t = clamp((x - a) / (b - a));
      return t * t * (3 - 2 * t);
    };
    return ({ prev, next, pass, target, first }) => {
      pages.update(prev, next);
      pulse.listen(pass, first);
      const { x, y } = kit.u.aspect.value;
      const { q } = pass;
      // A stitch beyond each edge hides the turns.
      const wide = Math.sqrt((4 * x * y) / (3300 * 0.8));
      const columns = Math.ceil((2 * x) / wide) + 2;
      const rows = Math.min(Math.ceil((2 * y) / (wide * 0.8)) + 1, Math.floor(most / columns));
      const tall = (2 * y) / (rows - 1);
      cloth.value.set(columns, rows, wide, tall);
      // The first rows go one by one, then faster and faster. The last rows of
      // the new cloth are slow again.
      const total = columns * rows;
      fronts.value.set(
        q > 0.07 ? total * clamp((q - 0.07) / 0.58) ** 2.1 : -9,
        q > 0.41 ? total * ramp(0.41, 0.93, q) * 1.001 : -9,
        ramp(0, 0.09, q) * (1 - ramp(0.92, 1, q)),
        1 + (pass.calm ? 0 : 0.3) * ramp(0, 0.16, q) * (1 - ramp(0.26, 0.55, q))
      );
      const solid = deep.open(next);
      ground(solid);
      kit.renderer.autoClear = false;
      yarn(solid);
      if (q > 0.07 && q < 0.96) shade(solid);
      deep.show(target);
    };
  },
};
