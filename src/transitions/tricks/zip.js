import { clamp, mix, smooth } from '../../random.js';
import { album, albumGLSL } from './parts.js';
import { stage } from './studio.js';
import { block, halves, layout, neck, teeth } from './wings.js';

// The old world was sewn shut over the next one, and something in there wants
// out. The seam puckers, brass teeth give way one by one, and the slider is
// driven down until it sticks halfway. So far it is a zip. But the cloth lets go
// of the frame at its outer edges instead, and gathers on what is left of the
// seam: two wings of heavy velvet with the old picture on them, a body of brass
// teeth, and the loop of the slider springs open into two feelers. The butterfly
// shakes itself, rests on the subject of the new world and is away.
const lens = 3.4;

export const zip = {
  name: 'zip',
  proxy: 'ribbons',
  seconds: 7.6,
  calm: true,
  // Two worlds that differ in light or warmth show best where the cloth parts.
  suits: (a, b) => 0.6 + 0.12 * Math.abs(a[3] - b[3]) + 0.1 * Math.abs(a[4] - b[4]),
  make(kit) {
    const { T, renderer } = kit;
    const pages = album(kit),
      deep = stage(kit);
    const point = layout();
    const cast = kit.buffer(512, 288, {
      generateMipmaps: true,
      minFilter: T.LinearMipmapLinearFilter,
      magFilter: T.LinearFilter,
    });
    const own = {
      ...pages.uniforms,
      cloth: { value: 0 }, // 1 when the picture is cloth
      seam: { value: 0 }, // how far the teeth have come through it
      slider: { value: 9 }, // its height
      press: { value: new T.Vector3() }, // what pushes from behind: height, force, size
      free: { value: 0 }, // 0 on the frame, 1 a pair of wings
      flap: { value: new T.Vector3() }, // angle of the wings at the body, halfway and at the tip
      place: { value: new T.Vector4(0, 0, 1, 0) }, // x, y, size, turn
      pitch: { value: 0 },
      loop: { value: new T.Vector2() }, // swing of the loop, and how far it has sprung open
      look: { value: new T.Vector4(0, 0, 1, 0) }, // what part of the next world is behind the gap
      silhouette: { value: 0 },
    };
    const world = `${albumGLSL}
      uniform float cloth,seam,slider,free,pitch;
      uniform vec3 press,flap;
      uniform vec4 place;
      uniform vec2 loop;
      const float neck=${neck.toFixed(3)};
      float reach(){return min(1.,aspect.x/1.5);}
      vec2 fold(vec2 uv){return 1.-abs(1.-mod(uv,2.));}
      // Half the width of the opening at a height.
      float gape(float y){
        float x=max(y-slider-.05,0.);
        return .62*x*x/(x+.3);
      }
      // How far this part of the cloth has let go. Corners go first.
      float loose(float s,float t){
        float k=clamp(free*1.55-.55*(1.-s*(.35+.65*abs(t))),0.,1.);
        return k*k*k*(k*(6.*k-15.)+10.);
      }
      // The cloth in the hand, before it flies: the right half.
      vec3 drape(float home_,float s,float t,vec2 wing){
        float y=t*aspect.y,w=gape(y),k=1.-s;
        vec2 a=vec2(s*aspect.x+w*k*k,y);
        float near=a.x-w,m=loose(s,t);
        // Pulled in along the seam, it puckers.
        float v0=y+near*.42*sin(y*9.+home_*1.3);
        float gather=.5+.5*sin(v0*33.+2.*sin(v0*4.3+1.));
        float z=.066*seam*gather*gather*exp(-near*(4.6+2.4*sin(y*13.+home_*2.)))*ramp(.0,.12,near);
        z+=.012*seam*sin(v0*61.+home_)*exp(-near*7.)*ramp(.0,.1,near);
        // Folds of strain run out from where the slider holds it.
        vec2 d=a-vec2(0.,slider);
        float r=length(d);
        float ray=.5+.5*sin(atan(d.y,d.x+.06)*11.+home_);
        z+=.085*seam*ray*ray*ray*exp(-r*1.3)*ramp(.1,.4,r)*ramp(.02,.16,near);
        vec2 h=vec2(a.x,y-press.x);
        z+=press.y*exp(-dot(h,h)/(press.z*press.z));
        z*=mix(ramp(0.,.3,k)*ramp(0.,.25,1.-abs(t)),1.,m);
        vec2 v=wing*reach();
        // On the way it hangs, and swings in with some weight.
        float way=sin(pi*m);
        vec3 p=vec3(mix(a,v,m),z*(1.-m));
        p.y-=way*.26*s*(.4+.6*s);
        p.z+=way*(.3*s+.05*sin(t*11.+s*4.));
        // The gathers become the folds of the wing, all from the body outward.
        vec2 g=v-vec2(0.,neck);
        float far=length(g);
        p.z+=m*.016*sin(atan(g.y,g.x+.08)*27.)*ramp(.08,.5,far)*(1.+far);
        float o=clamp(wing.x/1.4,0.,1.);
        float f=m*(o<.5?mix(flap.x,flap.y,o*2.):mix(flap.y,flap.z,o*2.-1.));
        float c=cos(f),e=sin(f);
        return vec3(p.x*c-p.z*e,p.y,p.x*e+p.z*c);
      }
      // And where it flies.
      vec3 fly(vec3 p){
        p*=place.z;
        float c=cos(pitch),s=sin(pitch);
        p.yz=vec2(c*p.y-s*p.z,s*p.y+c*p.z);
        c=cos(place.w);s=sin(place.w);
        p.xy=vec2(c*p.x-s*p.y,s*p.x+c*p.y);
        return p+vec3(place.xy,0.);
      }
      vec3 half_(vec3 home,vec2 wing){
        vec3 p=drape(home.x,home.y,home.z,wing);
        p.x*=home.x;
        return fly(p);
      }
      vec4 project(vec3 p){
        float w=1.-p.z/${lens.toFixed(1)};
        return vec4(p.xy/aspect,-.25*p.z*w,w);
      }
      // The point the slider sits on.
      vec3 hold(){
        float m=loose(0.,neck);
        float z=press.y*exp(-(slider-press.x)*(slider-press.x)/(press.z*press.z))*(1.-m);
        return vec3(0.,mix(slider,neck*reach(),m),z);
      }
      float box(vec2 p,vec2 b,float r){vec2 d=abs(p)-b+r;return length(max(d,0.))+min(max(d.x,d.y),0.)-r;}`;
    // Brass lit by a window above, and by both worlds.
    const metal = `
      vec3 brass(vec3 n,vec2 at){
        vec3 l=normalize(vec3(-.4,.75,.55));
        n=normalize(n);
        float sky=smoothstep(-.35,.8,n.y+.25*n.x+.12*sin(at.y*7.+at.x*3.));
        vec2 uv=fold(frame(at+n.xy*.5));
        vec3 around=mix(wasSoft(uv,4.),willSoft(uv,4.),.5);
        vec3 c=mix(vec3(.24,.11,.035),vec3(1.,.76,.38),sky)*(.62+.55*max(dot(n,l),0.));
        c=mix(c,c*(.6+1.4*around)+.12*around,.45);
        float shine=pow(max(dot(n,normalize(l+vec3(0.,0.,1.))),0.),42.);
        return c*(.45+.55*max(n.z,0.))+vec3(1.,.93,.78)*shine*(.8+.5*pulse.w);
      }`;

    const back = kit.pass(
      `${world}
      uniform sampler2D shadow;
      uniform vec4 look;
      void main(){
        vec2 p=plane(st);
        vec3 c=will(fold(frame(look.xy+p*look.z)));
        // The shade of the cloth, close and dark, then farther and soft.
        vec2 off=vec2(.03,-.05)*(1.+free);
        float dim=.6*textureLod(shadow,st+off/aspect,3.2).r+.4*textureLod(shadow,st+off*1.6/aspect,4.6).r;
        c*=1.-mix(.62,.36,free)*dim*cloth;
        gl_FragColor=vec4(c,1.);
      }`,
      { ...own, shadow: { value: cast.texture } },
    );
    const nothing = kit.pass('void main(){gl_FragColor=vec4(0.,0.,0.,1.);}');

    const sheet = kit.mesh(
      halves(T, point),
      `${world}
      attribute vec3 home;
      attribute vec2 wing;
      attribute vec4 slope;
      attribute float rim;
      varying vec3 own_,normal_;   // home of this point; its normal
      varying vec4 at;             // place on the wing, distance to its margin, how loose
      varying vec2 rest;           // place on the closed picture
      void main(){
        const float e=.012;
        vec3 p=half_(home,wing);
        float s=home.y>.5?-e:e,t=home.z>0.?-e:e;
        vec3 a=(half_(home+vec3(0.,s,0.),wing+slope.xy*s)-p)/s;
        vec3 b=(half_(home+vec3(0.,0.,t),wing+slope.zw*t)-p)/t;
        normal_=normalize(cross(a,b)*home.x+vec3(0.,0.,1e-5));
        own_=home;
        at=vec4(wing,rim,loose(home.y,home.z));
        rest=vec2(home.y*aspect.x,home.z*aspect.y);
        gl_Position=project(p);
      }`,
      `${world}${metal}
      uniform float silhouette;
      varying vec3 own_,normal_;
      varying vec4 at;
      varying vec2 rest;
      void main(){
        if(silhouette>.5){gl_FragColor=vec4(1.);return;}
        vec2 uv=frame(vec2(rest.x*own_.x,rest.y));
        vec2 size=fwidth(uv)*1024.;
        vec3 pic=wasAt(uv,log2(max(max(size.x,size.y),1e-3)));
        float m=at.w,wingish=ramp(.35,.95,m);
        vec3 n=normalize(normal_);
        bool under=n.z<0.;
        if(under)n=-n;
        vec3 l=normalize(vec3(-.45,.62,.64));
        float lit=max(dot(n,l),0.);
        float light=(.34+lit)/(.34+l.z);
        light=mix(light,min(light,1.45),.8);
        light=mix(max(light,.5+.25*light),min(light,1.5),m);
        light*=mix(1.,.55+.45*clamp(n.z*1.6,0.,1.),.7);
        // Fine stitches of the weave, only where the screen can show them.
        vec2 yarn=rest*190.;
        float fine=clamp(height/1500.,.25,1.)*(1.-ramp(.8,2.,max(size.x,size.y)));
        light+=fine*.05*(sin((yarn.x+yarn.y)*3.1)*.5+.5*sin((yarn.x-yarn.y)*1.1));
        vec3 deepest=mix(vec3(.018,.012,.022),wasSoft(vec2(.5),8.),.10);
        vec3 gold=vec3(.95,.66,.3);
        // The tape that carries the teeth.
        float y=rest.y,w=gape(y),edge=rest.x;
        float on=ramp(0.,.15,seam)*(1.-wingish*.45*step(neck,own_.z));
        float wide=.069*ramp(0.,1.,seam*2.2-abs(own_.z)*1.2);
        float tape=(1.-smoothstep(wide-.003,wide+.003,edge))*step(.004,wide);
        vec3 band=mix(deepest,pic,.12)*(.9+.3*sin(yarn.y*2.2)*fine);
        pic=mix(pic,pic*.55,seam*(1.-smoothstep(0.,.05,abs(edge-wide-.006))));
        pic=mix(pic,band,on*tape);
        float stitch=box(vec2(edge-wide-.023,mod(y,.036)-.018),vec2(.0024,.011),.002);
        pic=mix(pic,mix(gold,vec3(1.,.9,.7),.5),.8*on*step(.02,wide)*(1.-smoothstep(-.001,.002,stitch)));
        // The veins are sewn on, and a margin of dark velvet with pale dots.
        if(wingish>0.){
          vec2 g=at.xy-vec2(0.,neck);
          float r=length(g),a=atan(g.y,g.x+.04)*4.6+.15,k=fract(a)-.5;
          float cell=.47+.1*sin(g.y*3.+.6);
          float vein=(.5-abs(k))/4.6*r;
          vein=mix(1.,vein,step(cell,r));
          vein=min(vein,abs(r-cell));
          float width=.0085+.007*ramp(.3,0.,at.z);
          float line=1.-smoothstep(width-.002,width+.003,vein);
          float deep_=.105+.055*(1.-ramp(0.,.05,vein))+.03*ramp(.3,1.,at.y);
          float hem=1.-smoothstep(deep_-.004,deep_+.006,at.z);
          float dark=max(line,hem)*wingish;
          vec3 velvet=deepest*(1.+.8*pow(1.-clamp(n.z,0.,1.),2.));
          pic=mix(pic*mix(1.,1.18,wingish),velvet,dark);
          float dot_=length(vec2(k/4.6*r,at.z-.062));
          pic=mix(pic,mix(vec3(1.,.93,.8),wasSoft(uv,5.),.35),wingish*step(.62,r)*(1.-smoothstep(-.002,.002,dot_-.0205*ramp(-.92,-.7,at.y))));
          // A thread of gold round every pane.
          float thread=gauss((vein-width-.004)/.0028)*(1.-hem)+gauss((at.z-deep_-.006)/.003);
          pic+=(gold-pic)*clamp(thread,0.,1.)*.75*wingish;
        }
        // Its outer edge is bound with cord.
        float bound=min((1.-own_.y)*aspect.x,(1.-abs(own_.z))*aspect.y);
        bound=mix(bound,at.z,wingish);
        pic=mix(pic,gold*.8,ramp(.02,.2,free)*(1.-smoothstep(.009,.013,bound)));
        // The slider and the hump throw their shade on it.
        vec2 b=vec2(rest.x*own_.x,y-slider)-vec2(.025,-.04);
        float dim=(1.-smoothstep(-.03,.09,box(b,vec2(.13,.15),.05)))*seam*(1.-m);
        light*=1.-.5*dim;
        light*=1.-.35*seam*(1.-smoothstep(.0,.16,edge));
        if(under)light*=.62;
        vec3 c=pic*mix(1.,light,cloth);
        // The other world shines out along the opening.
        vec3 spill=willSoft(fold(frame(vec2(0.,.55))),6.);
        c+=(1.-c)*spill*(.2+pic)*cloth*min(1.,w*7.)*exp(-edge*4.)*(.7+.5*pulse.x)*(1.-m);
        // Velvet catches light where it turns away.
        c+=(1.-c)*pow(1.-clamp(n.z,0.,1.),3.)*.22*cloth*(.3+pic);
        gl_FragColor=vec4(c,1.);
      }`,
      own,
      { depth: true },
    );

    const row = kit.mesh(
      teeth(T, point),
      `${world}
      attribute vec3 home;
      attribute vec2 wing;
      attribute vec4 slope;
      varying vec3 normal_;
      varying vec2 at;
      void main(){
        const float e=.012;
        float m=loose(0.,home.z);
        vec3 p=half_(home,wing);
        vec3 b=half_(home+vec3(0.,e,0.),wing+slope.xy*e)-p;
        vec3 a=half_(home+vec3(0.,0.,e),wing+slope.zw*e)-p;
        float long_=length(a)/e;
        a=normalize(a);
        vec3 n=normalize(cross(b,a)*home.x);
        b=cross(a,n)*home.x;
        // Each springs as it gives way, and the ones below strain.
        float y=home.z*aspect.y,past=y-slider;
        float jolt=exp(-max(past,0.)*9.)*step(0.,past)*(1.-free);
        float shown=ramp(0.,1.,seam*2.2-abs(home.z)*1.2);
        // Below the slider they are its body, plump in the middle.
        float tail=clamp((neck-home.z)/(1.+neck),0.,1.);
        float isBody=step(home.z,neck);
        float plump=mix(1.,mix(mix(1.,.55,ramp(neck,1.,home.z)),.8+1.7*sin(pi*pow(tail,.75)*.95),isBody),m);
        float unit=mix(1.,place.z,1.);
        vec3 q=position*vec3(.047*plump,min(.0135*long_/unit,.0175),.026*mix(1.,plump,m*isBody))*unit*shown;
        q.x*=1.+.5*jolt;
        q.x-=.012*unit*shown*(1.-isBody*m);
        q.y*=1.+.3*smoothstep(0.,-1.,position.x);
        float c=cos(1.1*jolt),s=sin(1.1*jolt);
        q.xz=vec2(c*q.x+s*q.z,c*q.z-s*q.x);
        vec3 k=normal/vec3(1.,.4,.6);
        p+=b*q.x+a*q.y+n*(q.z+.012*unit);
        normal_=b*k.x+a*k.y+n*k.z;
        at=p.xy;
        gl_Position=project(p);
      }`,
      `${world}${metal}
      varying vec3 normal_;
      varying vec2 at;
      void main(){gl_FragColor=vec4(brass(normal_,at),1.);}`,
      own,
      { depth: true },
    );

    const tool = kit.mesh(
      slide(T),
      `${world}
      attribute float stuff;       // 0 the plate, 1 its eyes, 2 the wire
      varying vec3 normal_;
      varying vec2 at;
      flat varying float kind;
      // The loop hangs from the bridge in two halves. Each is a line that bends
      // as it goes, and they bend the other way to become feelers.
      vec3 wire(float u,float side){
        float o=loop.y;
        vec2 p=vec2(mix(.012,.045,o),mix(.03,.1,o));
        for(int i=0;i<16;i++){
          float k=(float(i)+.5)/16.*u;
          float shut=-.95-.62*ramp(0.,.3,k)-1.45*ramp(.8,1.,k);
          float open=1.32-.5*k-1.5*k*k*k;
          float a=mix(shut,open,o);
          p+=vec2(cos(a),sin(a))*mix(.4,.52,o)*u/16.;
        }
        float c=cos(loop.x*(1.-o)),s=sin(loop.x*(1.-o));
        p.x*=side;
        vec2 q=p-vec2(0.,.02);
        p=vec2(c*q.x-s*q.y,s*q.x+c*q.y)+vec2(0.,.02);
        return vec3(p,.122+.03*o*u);
      }
      void main(){
        vec3 p=position,n=normal;
        if(stuff>1.5){
          float side=sign(position.z),u=abs(position.z)-1.;
          vec3 a=wire(u,side),d=wire(min(u+.02,1.02),side)-wire(max(u-.02,0.),side);
          d=normalize(d);
          vec3 x=normalize(vec3(-d.y,d.x,0.)),z=cross(d,x);
          float thick=.0165*(1.-.3*loop.y)+.016*loop.y*ramp(.9,.96,u);
          thick*=mix(1.,sqrt(max(0.,1.-pow(max(u-.965,0.)/.035,2.))),loop.y);
          n=x*position.x+z*position.y;
          p=a+n*thick;
        }
        p*=1.12*mix(1.,.94,free);
        p.z+=.035;
        vec3 h=hold();
        p+=h;
        vec3 o=fly(h);
        normal_=fly(h+n)-o;
        p=fly(p);
        at=p.xy;kind=stuff;
        vec4 g=project(p);
        if(seam<=0.)g=vec4(2.,2.,2.,1.);
        gl_Position=g;
      }`,
      `${world}${metal}
      varying vec3 normal_;
      varying vec2 at;
      flat varying float kind;
      void main(){
        vec3 n=normalize(normal_);
        vec3 c=brass(n,at);
        if(abs(kind-1.)<.5){
          // Two rivets, until they look at you.
          vec3 jet=vec3(.02,.018,.03)+.25*willSoft(fold(frame(at+n.xy*.8)),4.)*pow(1.-max(n.z,0.),1.5);
          jet+=pow(max(dot(n,normalize(vec3(-.35,.6,.9))),0.),60.)*1.2;
          c=mix(c,jet,ramp(.3,.8,free));
        }
        gl_FragColor=vec4(c,1.);
      }`,
      own,
      { depth: true },
    );

    const show = kit.pass(
      `uniform sampler2D map;
      void main(){
        vec3 c=textureLod(map,st,0.).rgb;
        gl_FragColor=vec4(land(q<.5?mix(was(st),c,ramp(0.,.02,q)):mix(c,will(st),ramp(.965,.995,q))),1.);
      }`,
      { map: { value: null } },
    );

    return ({ prev, next, pass, target }) => {
      const { q, age, hand, sound, heroes, calm } = pass;
      const { x: ax, y: ay } = kit.u.aspect.value;
      const hero = heroes?.[1]?.[2] > 0.08 ? heroes[1] : [0.25 * hand, -0.05, 0.5];
      own.cloth.value = smooth(0, 0.05, q);
      own.seam.value = smooth(0.012, 0.085, q);

      // Tooth after tooth: it goes down in jerks, and sticks.
      const run = clamp((q - 0.095) / 0.2),
        steps = 6;
      const jerk = calm ? run : (Math.floor(run * steps) + smooth(0.15, 0.7, (run * steps) % 1)) / steps;
      const top = mix(ay + 0.35, ay - 0.13, smooth(0.02, 0.09, q));
      const slider = mix(top, neck * ay, 0.35 * jerk + 0.65 * jerk * jerk);
      own.slider.value = slider;

      // Two knocks from inside, then it leans on the cloth ahead of the slider.
      const knock = (at) => (q > at ? Math.sin(Math.PI * clamp((q - at) / 0.05)) : 0);
      const push = 0.2 * knock(0.05) + 0.3 * knock(0.1) + 0.24 * smooth(0.13, 0.22, q) + 0.06 * sound[0];
      own.press.value.set(mix(0.25, slider - 0.35, smooth(0.1, 0.25, q)), push * (calm ? 0.6 : 1), 0.5);

      const free = clamp((q - 0.3) / 0.17);
      own.free.value = free;

      // Heavy at first: one slow stroke that lifts it, quicker as it gets away.
      const flight = Math.max(0, q - 0.44) * zip.seconds;
      const rest = smooth(0.7, 0.74, q) * (1 - smooth(0.795, 0.82, q));
      const phase = 2 * Math.PI * (0.62 * flight + (calm ? 0.1 : 0.2) * flight * flight);
      const goes = smooth(0.52, 0.72, q);
      const force = smooth(0, 0.5, flight) * (calm ? 0.45 : 1) * (1 - 0.72 * rest);
      const wingAt = (lag) =>
        0.16 * free +
        force * mix(0.5, 1, goes) * (0.26 + 0.56 * Math.sin(phase - lag - 0.9)) +
        0.12 * force * sound[0];
      own.flap.value.set(wingAt(0), wingAt(0.25), wingAt(0.8));

      // Across to the subject of the new world, down on it, and off.
      const leave = clamp((q - 0.8) / 0.16);
      const side = hero[0] > 0.1 ? -1 : hero[0] < -0.1 ? 1 : hand;
      const x = clamp(hero[0], 0.35 - ax, ax - 0.35),
        y = clamp(hero[1] + 0.8 * hero[2], 0.4 - ay, ay - 0.68);
      const arc = Math.sin(Math.PI * goes);
      const off = leave * leave;
      const size = mix(
        mix(1 - 0.17 * smooth(0.3, 0.46, q) - 0.07 * smooth(0.46, 0.53, q), 0.42, goes),
        0.13,
        smooth(0, 1, leave),
      );
      const beat = 0.05 * Math.cos(phase - 0.9) * force * size;
      own.place.value.set(
        x * goes +
          0.42 * side * arc +
          side * off * (ax + 0.3 - side * x) +
          0.12 * side * Math.sin(leave * 7) * leave * (1 - leave),
        y * goes -
          0.05 * smooth(0.3, 0.46, q) * (1 - goes) -
          0.12 * arc +
          beat +
          leave * 0.25 +
          off * (ay + 0.05 - y),
        size,
        -side * (0.3 * arc + 0.22 * goes * (1 - leave) + 0.75 * smooth(0, 0.6, leave)),
      );
      own.pitch.value =
        (calm ? 0.4 : 1) * (-0.42 * smooth(0.4, 0.6, q) + 0.12 * Math.sin(phase * 0.5) * force);

      const swing = 0.32 * Math.sin(age * 8.5) * Math.exp(-3 * Math.max(0, q - 0.33)) + 0.2 * hand * sound[3];
      const spring = clamp((q - 0.38) / 0.12);
      own.loop.value.set(
        swing * (calm ? 0.4 : 1),
        smooth(0, 0.7, spring) +
          (calm ? 0 : 0.12 * Math.sin(spring * 9) * (1 - spring) * smooth(0.5, 0.7, spring)),
      );

      // The subject of the next world is what looks out of the gap first.
      const settled = calm ? 1 : smooth(0.18, 0.36, q);
      const zoom = mix(1.5, 1, settled);
      own.look.value.set(mix(hero[0], 0, settled), mix(hero[1] - 0.6 * zoom, 0, settled), zoom, 0);

      const solid = deep.open(next);
      pages.update(prev, next);
      renderer.autoClear = true;
      own.silhouette.value = 1;
      nothing(cast);
      renderer.autoClear = false;
      if (q < 0.96) sheet(cast);
      own.silhouette.value = 0;
      renderer.autoClear = true;
      back(solid);
      renderer.autoClear = false;
      if (q < 0.96) {
        sheet(solid);
        row(solid);
        tool(solid);
      }
      show.uniforms.map.value = solid.texture;
      show(target);
    };
  },
};

// The slider: a plate with two shoulders, a bridge, two rivets, and the wire
// for the loop, whose place is worked out as it is drawn.
function slide(T) {
  const shape = new T.Shape();
  shape.moveTo(0, 0.085);
  shape.bezierCurveTo(0.03, 0.15, 0.115, 0.165, 0.128, 0.09);
  shape.bezierCurveTo(0.135, 0.02, 0.082, -0.03, 0.078, -0.13);
  shape.bezierCurveTo(0.07, -0.16, -0.07, -0.16, -0.078, -0.13);
  shape.bezierCurveTo(-0.082, -0.03, -0.135, 0.02, -0.128, 0.09);
  shape.bezierCurveTo(-0.115, 0.165, -0.03, 0.15, 0, 0.085);
  const plate = new T.ExtrudeGeometry(shape, {
    depth: 0.022,
    bevelThickness: 0.022,
    bevelSize: 0.016,
    bevelSegments: 5,
    curveSegments: 14,
  }).translate(0, 0, 0.012);
  const bridge = block(T, 0.5, 18).scale(0.021, 0.085, 0.03).translate(0, 0.005, 0.066);
  const eye = (side) => new T.SphereGeometry(0.027, 18, 12).translate(0.082 * side, 0.098, 0.056);
  // Along it 1 to 2 with the sign of its side, around it a unit circle.
  const wire = new T.BufferGeometry(),
    spots = [],
    index = [];
  for (const side of [-1, 1])
    for (let i = 0; i <= 48; i++)
      for (let k = 0; k <= 10; k++) {
        const a = (k / 10) * 2 * Math.PI,
          n = spots.length / 3;
        spots.push(Math.cos(a), Math.sin(a), side * (1 + i / 48));
        if (i < 48 && k < 10) index.push(n, n + 1, n + 11, n + 11, n + 1, n + 12);
      }
  wire.setAttribute('position', new T.Float32BufferAttribute(spots, 3));
  wire.setAttribute('normal', new T.Float32BufferAttribute(spots, 3));
  wire.setIndex(index);

  const data = { position: [], normal: [], stuff: [] },
    all = [];
  for (const [part, stuff] of [
    [plate, 0],
    [bridge, 0],
    [eye(-1), 1],
    [eye(1), 1],
    [wire, 2],
  ]) {
    const first = data.stuff.length,
      { position, normal } = part.attributes;
    data.position.push(...position.array);
    data.normal.push(...normal.array);
    for (let i = 0; i < position.count; i++) data.stuff.push(stuff);
    for (let i = 0; i < (part.index?.count ?? position.count); i++)
      all.push(first + (part.index?.array[i] ?? i));
    part.dispose();
  }
  const geometry = new T.BufferGeometry();
  for (const [key, values] of Object.entries(data))
    geometry.setAttribute(key, new T.Float32BufferAttribute(values, values.length / data.stuff.length));
  geometry.setIndex(all);
  return geometry;
}
