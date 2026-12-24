import { stage } from './studio.js';
import { album, albumGLSL, beats, beatsGLSL } from './parts.js';
import { clamp, mix, smooth } from '../../random.js';

// The old picture turns out to be knitted. A ball of wool rolls over it to and
// fro, and winds up every stitch before it. One thread leaves the ball behind,
// for a pair of needles that follow and knit the next picture from it.
// Everything keeps to one path, back and forth in broad lanes. How far along
// that path a stitch lies says whether it is still old, undone, or new.
const most = 2600,
  steps = 14,
  spare = 0.55; // how far each lane goes on beyond the frame

export const knit = {
  name: 'knit',
  proxy: 'weave',
  seconds: 8,
  calm: true,
  // Broad shapes survive being knitted. Fine lines get lost between stitches.
  suits: (a, b) => 0.66 + 0.1 * a[3] + 0.1 * b[3] - 0.12 * Math.max(0, a[5]) - 0.12 * Math.max(0, b[5]),
  make(kit) {
    const { T } = kit;
    const pages = album(kit);
    const pulse = beats(),
      deep = stage(kit);
    const own = {
      cloth: { value: new T.Vector4() }, // columns, rows, size of a stitch
      fronts: { value: new T.Vector4() }, // undone up to, knitted up to, relief, zoom
      lanes: { value: new T.Vector3() }, // how many, their length, the dye in the ball
      focus: { value: new T.Vector2() },
      ball: { value: new T.Vector3(0, 0, 0.1) },
      roll: { value: new T.Matrix3() },
      needle: { value: new T.Vector4() }, // where the points meet, how each one leans
    };
    const shared = `${albumGLSL}${beatsGLSL}
      uniform vec4 cloth,fronts,needle;
      uniform vec3 lanes,ball;
      uniform vec2 focus;
      uniform mat3 roll;
      vec2 seen(vec2 p){return (p-focus)*fronts.w+focus;}
      float heading(float lane){return mod(lane,2.)<.5?hand:-hand;}
      float ripple(vec2 p){
        float w=0.;
        for(int i=0;i<4;i++){float b=beats[i];w+=ramp(0.,.25,b)*exp(-2.*b)*gauss((length(p)-3.2*b)*2.6);}
        return w;
      }
      // Wool has to show its color, even wool out of a night sky.
      vec3 lit(vec3 c){
        float l=luma(c);
        return c*min((.1+.95*pow(l,.75))/max(l,.01),7.)+.012;
      }`;
    const all = { ...pages.uniforms, ...pulse.uniforms, ...own };
    const ground = kit.pass(
      `${shared}
      void main(){
        vec2 p=(plane(st)-focus)/fronts.w+focus,uv=frame(p);
        float lane=clamp(floor((aspect.y-p.y)*.5/aspect.y*lanes.x),0.,lanes.x-1.);
        float s=lane*lanes.y+heading(lane)*p.x+.5*lanes.y;
        float held=smoothstep(-.02,.02,s-fronts.x),made=smoothstep(-.02,.02,fronts.y-s);
        // A wooden table, seen where the wool has just been taken up.
        float board=floor(p.y*2.6+.3),grain=noise(vec2(p.x*1.6+board*7.,p.y*34.));
        float rings=.5+.5*sin(p.y*46.+5.*noise(vec2(p.x*1.1+board*3.,p.y*5.)));
        vec3 wood=mix(vec3(.13,.062,.03),vec3(.30,.155,.075),.55*grain+.35*rings);
        wood*=.55+.45*smoothstep(0.,.03,abs(fract(p.y*2.6+.3)-.5)*-1.+.5);
        wood*=.35+.65*smoothstep(0.,.16,min(fronts.x-s,s-fronts.y));
        vec3 c=mix(wood,was(uv)*(1.-.88*fronts.z),held);
        c=mix(c,will(uv)*(1.-.88*fronts.z),made);
        gl_FragColor=vec4(c,1.);
      }`,
      all,
    );
    const strip = new T.PlaneGeometry(2, 1, 1, steps);
    const thread = new T.InstancedBufferGeometry();
    thread.index = strip.index;
    thread.setAttribute('position', strip.attributes.position);
    thread.instanceCount = most;
    const curve = `${shared}
      uniform float fuzz;
      varying vec2 home;
      varying vec4 lay;     // across, along, height, looseness
      varying vec3 lean;    // direction on the screen, new color
      // One row is one thread, and the usual curve of a knitted loop.
      vec3 loop(float row,float s){
        float o=tau*fract(s);
        return vec3((s-.5*cloth.x)*cloth.z+.235*cloth.z*sin(2.*o),
          (.5*cloth.y-row-.5)*cloth.w+.62*cloth.z*cos(o),-cos(2.*o));
      }
      float free,dyed,wound,state=0.;
      vec3 place(float row,float s){
        float o=tau*fract(s);
        vec3 v=loop(row,s);
        float middle=(.5*cloth.y-row-.5)*cloth.w;
        float lane=clamp(floor((aspect.y-middle)*.5/aspect.y*lanes.x),0.,lanes.x-1.),way=heading(lane);
        float along=lane*lanes.y+way*v.x+.5*lanes.y;
        // No two rows let go at quite the same moment.
        float ragged=(hash21(vec2(row,3.))-.5)*1.6*cloth.z;
        float loose=fronts.x+ragged-along,done=fronts.y-along;
        // A stitch is of one kind from end to end.
        if(state>0.)done=max(done,0.);else if(state<0.)done=min(done,-1e-4);
        free=0.;wound=0.;dyed=step(0.,done);if(state==0.)state=done>=0.?1.:-1.;
        if(done>=0.){
          // Fresh from the needles, a stitch slides home.
          float in_=done/(4.5*cloth.z);
          free=1.-smoothstep(0.,1.,in_);
          vec2 from=needle.xy+vec2(0.,.012)+(v.xy-vec2(v.x,middle))*.7;
          v.xy=mix(v.xy,from,free*free);v.z+=5.*free;
          dyed=smoothstep(.1,1.5,in_);
        }else if(loose>=0.){
          // Undone, it runs straight to the ball, still crinkled from the loop.
          float gone=loose/(4.6*cloth.z);
          free=smoothstep(0.,.16,gone);wound=gone;
          vec2 edge=vec2(way*(fronts.x+ragged-lane*lanes.y-.5*lanes.y),middle);
          vec2 to=ball.xy+vec2(way*.55*ball.z,(middle-ball.y)*.35);
          vec2 p=mix(edge,to,min(gone,1.));
          p.y+=(.42*(1.-.75*gone)*cloth.z)*cos(o)-.05*sin(pi*min(gone,1.))*(1.+pulse.x);
          v=mix(v,vec3(p,4.+2.*sin(row*2.4)),free);
        }else{
          // The rest is tugged that way.
          float near=exp(loose*7.);
          v.xy+=(ball.xy-v.xy)*vec2(.10,.05)*near;v.z+=near;
        }
        return v;
      }
      void main(){
        float id=float(gl_InstanceID),row=floor(id/cloth.x),col=id-row*cloth.x;
        if(row>=cloth.y){gl_Position=vec4(2.,2.,2.,1.);return;}
        float s=col+.5-position.y,t=s+(position.y>0.?.02:-.02);
        // Wound up, and out of sight in the ball.
        place(row,col+.5);
        if(wound>1.25){gl_Position=vec4(2.,2.,2.,1.);return;}
        vec3 n=place(row,t),v=place(row,s);
        float end=position.y>0.?1.:-1.;
        vec3 held=loop(row,s),near=loop(row,t);
        vec2 dir=normalize((n.xy-v.xy)*end+1e-7),rest=normalize((near.xy-held.xy)*end+1e-7);
        float thick=cloth.z*mix(.25,.2,free)*(1.+.85*fuzz);
        // Once it is wool, a strand has one color from side to side.
        home=held.xy+vec2(-rest.y,rest.x)*position.x*thick*(1.-.8*fronts.z);
        lay=vec4(position.x,s+row*7.,v.z,free);
        lean=vec3(dir,dyed);
        vec2 p=seen(v.xy+vec2(-dir.y,dir.x)*position.x*thick);
        gl_Position=vec4(p/aspect,-(v.z+.6*fuzz)*.06,1.);
      }`;
    // The light on a strand of three twisted plies: a warm lamp to the upper left.
    const spun = `
      vec3 lamp=normalize(vec3(-.5,.68,.62));
      vec3 spun(vec3 c,vec2 dir,float v,float along,float low){
        float round=sqrt(max(0.,1.-v*v)),twist=tau*(along*3.+v*.4);
        vec3 n=normalize(vec3(vec2(-dir.y,dir.x)*v+dir*.34*cos(twist),round+.2));
        float light=max(dot(n,lamp),0.);
        float hair=noise(vec2(along*31.+v*4.,v*6.+floor(along)));
        vec3 warm=mix(vec3(.30,.32,.42),vec3(1.34,1.22,1.04),light);
        warm*=(.88+.16*sin(twist))*(.84+.34*hair)*low*(.5+.5*smoothstep(0.,.55,round));
        // Wool glows a little where its edge catches the lamp.
        return c*warm+(.03+.16*c)*pow(1.-round,2.)*light;
      }`;
    const wool = `${shared}${spun}
      uniform float fuzz;
      varying vec2 home;
      varying vec4 lay;
      varying vec3 lean;
      void main(){
        vec2 uv=frame(home);
        vec3 c=lean.z<=0.?was(uv):lean.z>=1.?will(uv):mix(was(uv),will(uv),lean.z);
        c=mix(c,lit(c),lay.w*fronts.z);
        float low=mix(mix(.6,1.14,clamp(.5+.5*lay.z,0.,1.)),1.1,lay.w)*(1.+.4*ripple(home-ball.xy));
        if(fuzz>.5){
          float v=lay.x*1.85,out_=max(abs(v)-.7,0.);
          float hair=noise(vec2(lay.y*17.+v*5.,v*2.3+floor(lay.y)*3.1));
          float a=smoothstep(.42,.8,hair)*exp(-out_*2.3)*(1.-smoothstep(.7,1.,abs(lay.x)))*.42;
          gl_FragColor=vec4(land(c*1.22*low+.018),a*fronts.z);
          return;
        }
        gl_FragColor=vec4(land(mix(c,spun(c,normalize(lean.xy),lay.x,lay.y,low),fronts.z)),1.);
      }`;
    const yarn = kit.mesh(thread, curve, wool, { ...all, fuzz: { value: 0 } }, { depth: true });
    const halo = kit.mesh(
      thread,
      curve,
      wool,
      { ...all, fuzz: { value: 1 } },
      { depth: true, transparent: true, depthWrite: false },
    );
    // The one thread between the ball and the needles.
    const lead = kit.mesh(
      new T.PlaneGeometry(2, 1, 1, 90),
      `${shared}
      varying vec4 lay;
      varying vec2 lean;
      vec2 hang(float s){
        vec2 a=ball.xy+vec2(sign(needle.x-ball.x)*.5,.55)*ball.z,b=needle.xy;
        vec2 p=mix(a,b,s);
        float slack=clamp(1.-.5*length(a-b),.25,1.);
        p.y+=sin(pi*s)*(.10+.05*sin(age*5.))*slack-sin(tau*s)*.12*slack;
        p.x+=sin(tau*s)*.06*slack*sin(age*3.1);
        return p;
      }
      void main(){
        float s=.5-position.y;
        vec2 dir=normalize(hang(s+.01)-hang(s-.01)+1e-6);
        lay=vec4(position.x,s*9.-age*2.,s,0.);lean=dir;
        vec2 p=seen(hang(s)+vec2(-dir.y,dir.x)*position.x*cloth.z*.42);
        gl_Position=vec4(p/aspect,-.7,1.);
      }`,
      `${shared}${spun}
      varying vec4 lay;
      varying vec2 lean;
      void main(){
        vec2 uv=frame(ball.xy),to=frame(needle.xy);
        vec3 c=lit(mix(wasSoft(clamp(uv+.1*sin(lay.y*.7),0.,1.),4.),willSoft(to,3.),ramp(.2,.95,lay.z)));
        gl_FragColor=vec4(spun(c,normalize(lean),lay.x,lay.y,1.12),1.);
      }`,
      all,
      { depth: true },
    );
    // The ball and the needles, with their shade.
    const things = kit.pass(
      `${shared}${spun}
      vec4 over(vec4 a,vec3 c,float k){return vec4(mix(a.rgb,c,k),a.a+(1.-a.a)*k);}
      vec4 stick(vec4 so,vec2 p,float lean){
        vec2 e=vec2(sin(lean),cos(lean)),d=p-needle.xy;
        float along=dot(d,e),across=dot(d,vec2(e.y,-e.x)),px=1.4/(height*fronts.w);
        const float reach=1.28;
        vec2 o=d-vec2(.045,-.06);
        float sa=dot(o,e),so_=abs(dot(o,vec2(e.y,-e.x)));
        so=over(so,vec3(0.),.5*(1.-smoothstep(.0,.055,so_-.012))*smoothstep(-.03,.08,sa)*(1.-smoothstep(reach,reach+.06,sa)));
        float w=.027*sqrt(clamp(along/.17,0.,1.));
        float k=(1.-smoothstep(w-px,w+px,abs(across)))*step(0.,along)*step(along,reach);
        float v=clamp(across/max(w,1e-4),-1.,1.),grain=noise(vec2(along*5.,across*190.));
        vec3 n=normalize(vec3(vec2(e.y,-e.x)*v,sqrt(1.-.96*v*v)));
        float light=max(dot(n,lamp),0.);
        vec3 birch=mix(vec3(.62,.34,.14),vec3(.98,.70,.40),.35+.6*grain)*(.26+.95*light);
        birch+=vec3(1.,.92,.75)*pow(max(dot(n,normalize(lamp+vec3(0.,0.,1.))),0.),42.)*.6;
        so=over(so,birch,k);
        vec2 b=(d-e*reach)/.066;float r=length(b);
        k=1.-smoothstep(1.-px/.066,1.+px/.066,r);
        n=vec3(b/max(r,1.),sqrt(max(0.,1.-r*r)));light=max(dot(n,lamp),0.);
        return over(so,vec3(.72,.09,.07)*(.25+light)+vec3(1.,.9,.8)*pow(max(dot(n,normalize(lamp+vec3(0.,0.,1.))),0.),50.)*.7,k);
      }
      void main(){
        if(fronts.z<=0.){gl_FragColor=vec4(0.);return;}
        vec2 p=(plane(st)-focus)/fronts.w+focus;
        vec4 so=vec4(0.);
        vec2 d=(p-ball.xy)/ball.z;
        float r=length(d);
        // Shade: deep under the ball, and long and soft away from the lamp.
        vec2 o=d-vec2(.34,-.42);
        so=over(so,vec3(.01,.004,.012),.62*(1.-smoothstep(.45,1.45,length(o*vec2(1.,1.08)))));
        so=stick(so,p,needle.z);
        so=stick(so,p,needle.w);
        if(r<1.16){
          float inside=min(r,.999);
          vec3 face=vec3(d/max(r,1e-4)*inside,sqrt(1.-inside*inside)),m=face*roll;
          // Wound in belts, each laid over the ones before.
          float top=0.,lat=0.,dim=1.;
          vec3 pole=vec3(0.,0.,1.);
          const float pitch=.092;
          for(int i=0;i<11;i++){
            float k=float(i);
            float z=1.-2.*fract(k*.381966+.17),h=k*2.39996+salt;
            vec3 a=vec3(sqrt(1.-z*z)*vec2(cos(h),sin(h)),z);
            float l=dot(m,a),w=i==0?2.:pitch*(3.+floor(2.9*fract(k*.618)));
            if(abs(l)<w){top=k;lat=l;pole=a;dim=1.;}
            else dim*=1.-.5*exp(-(abs(l)-w)*16.);
          }
          vec3 side=normalize(cross(pole,abs(pole.z)<.8?vec3(0.,0.,1.):vec3(1.,0.,0.))),up=cross(pole,side);
          float turnd=atan(dot(m,up),dot(m,side));
          float shelf=lat/pitch,id=floor(shelf)+31.*top,v=2.*fract(shelf)-1.;
          float girth=sqrt(max(.05,1.-lat*lat));
          float h1=hash21(vec2(id,salt)),h2=hash21(vec2(id,salt+5.));
          vec2 from=.5+.44*vec2(sin(turnd+tau*h1),sin(turnd*2.+tau*h2));
          vec3 c=lit(h2<lanes.z?willSoft(from,4.):wasSoft(from,4.));
          float round=sqrt(1.-.94*v*v),along=turnd*girth*6.;
          vec3 bend=roll*pole;
          vec3 n=normalize(face+bend*v*.85);
          float twist=tau*(along*.9+v*.4);
          float light=max(dot(n,lamp),0.)*(.35+.65*ramp(-.35,.5,dot(face,lamp)));
          float hair=.5*noise(vec2(along*13.+v*4.,v*5.+id))+.5*noise(vec2(along*5.+v*3.,v*13.+id));
          vec3 warm=mix(vec3(.17,.18,.26),vec3(1.42,1.28,1.06),light);
          warm*=(.88+.15*sin(twist))*(.66+.68*hair)*(.25+.75*smoothstep(.1,.85,round))*dim;
          vec3 wool=c*warm+(.05+.3*c)*pow(1.-face.z,3.)*max(.15,dot(face.xy,lamp.xy));
          // Stray hairs stand off its edge, and roll along with it.
          float px=1.6/(height*ball.z*fronts.w);
          vec3 rim=vec3(d/max(r,1e-4),0.)*roll;
          float fluff=noise(rim.xy*42.+rim.z*29.+(r-1.)*vec2(24.,9.));
          float k=max(1.-smoothstep(1.-px,1.+px,r),smoothstep(.5,.85,fluff)*.6*exp(-max(r-1.,0.)*26.)*(1.-smoothstep(1.08,1.16,r)));
          so=over(so,wool,k);
        }
        gl_FragColor=so;
      }`,
      all,
      {
        transparent: true,
        blending: T.CustomBlending,
        blendSrc: T.OneFactor,
        blendDst: T.OneMinusSrcAlphaFactor,
      },
    );
    const spin = new T.Matrix4(),
      tip = new T.Matrix4();
    return ({ prev, next, pass, target, first }) => {
      pages.update(prev, next);
      pulse.listen(pass, first);
      const { x, y } = kit.u.aspect.value;
      const { q, hand, sound } = pass;
      // A stitch beyond each edge hides the ends of the rows.
      const wide = Math.sqrt((4 * x * y) / (2150 * 0.8));
      const columns = Math.ceil((2 * x) / wide) + 2;
      const rows = Math.min(Math.ceil((2 * y) / (wide * 0.8)) + 1, Math.floor(most / columns));
      own.cloth.value.set(columns, rows, wide, (2 * y) / (rows - 1));
      // Two broad lanes: with more of them the ball has to race to and fro.
      const count = Math.max(2, Math.round(2 * y)),
        length = 2 * (x + spare);
      // The way of the ball: slow at first, so that the first rows are seen to go.
      const u = clamp((q - 0.07) / 0.86);
      const way = 0.72 * u + 0.28 * u * u * (3 - 2 * u);
      const swell = Math.sin(Math.PI * clamp(0.1 + 0.86 * u)) ** 0.8;
      const radius = (0.13 + 0.33 * swell) * Math.min(1, x) * (1 + 0.03 * sound[0]);
      const at = mix(0.1, count * length + 1.75, way);
      const where = (distance) => {
        const lane = clamp(Math.floor(distance / length), 0, count - 1);
        const go = lane % 2 ? -hand : hand;
        return [go * (distance - lane * length - 0.5 * length), y * (1 - (2 * lane + 1) / count)];
      };
      const [bx] = where(at);
      // It comes down to the next lane while it turns, with an edge in sight.
      let by = y * (1 - 1 / count);
      for (let i = 1; i < count; i++) by -= ((2 * y) / count) * smooth(-0.62, 0.62, at - i * length);
      const turning = at > 0.5 * length && at < (count - 0.5) * length;
      const edge = x + (turning ? -0.1 : 1);
      const ballX = Math.abs(bx) > edge ? Math.sign(bx) * edge : bx;
      own.ball.value.set(ballX, by, radius);
      tip.makeRotationX(-by / 0.4);
      own.roll.value.setFromMatrix4(spin.makeRotationY(ballX / 0.36).multiply(tip));
      const undone = at + radius + 0.2,
        made = at - radius - 0.34;
      const relief = smooth(0, 0.08, q) * (1 - smooth(0.94, 1, q));
      const zoom = 1 + (pass.calm ? 0 : 0.12) * smooth(0, 0.25, q) * (1 - smooth(0.6, 0.95, q));
      own.fronts.value.set(q > 0.04 ? undone : -9, q > 0.04 ? made : -9, relief, zoom);
      own.lanes.value.set(count, length, smooth(0.25, 0.85, u));
      // The view leans after the ball, never past the edge of the cloth.
      own.focus.value.set(ballX * 0.4, by * 0.4);
      const [nx, ny] = where(Math.max(made, 0));
      const tick = pass.age * (pass.calm ? 4 : 7);
      own.needle.value.set(
        made < 0 ? -hand * 9 : nx,
        ny,
        -0.62 + 0.07 * Math.sin(tick) - 0.05 * sound[3],
        0.62 + 0.07 * Math.sin(tick + 1.9) + 0.05 * sound[3],
      );
      const solid = deep.open(next);
      ground(solid);
      kit.renderer.autoClear = false;
      yarn(solid);
      if (relief > 0) {
        halo(solid);
        if (made > 0.05) lead(solid);
        things(solid);
      }
      deep.show(target);
    };
  },
};
