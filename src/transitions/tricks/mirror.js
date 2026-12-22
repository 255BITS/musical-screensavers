import { clamp, mix, random, smooth } from '../../random.js';
import { album, albumGLSL, beats, beatsGLSL } from './parts.js';

// Water rises in front of the old picture, as in a photograph taken half above
// and half below the surface. Under it hangs not the old world but the next
// one, upside down. Then the whole tank tips over, water and all: upside down
// becomes right way up, the reflection is the place itself, and the old world
// is what lies drowned below. It drains away.
//
// The surface is a slab in perspective: a front edge with foam on it, a sheet
// of water behind that mirrors what stands above, and a far edge.
const drops = 300,
  bubbles = 170;
const sheet = 0.21; // how much of the surface we see from above

// Where the water is at a moment of the trick.
function tank(q, y, hand) {
  const flood = smooth(0, 0.4, q),
    drain = smooth(0.64, 0.97, q);
  const over = smooth(0, 1, smooth(0.27, 0.77, q) * 0.5 + clamp((q - 0.27) / 0.5) * 0.5);
  return {
    level: (y * 1.02 + 0.4) * (drain - 1 + flood),
    roll: Math.PI * over * hand,
    zoom: mix(1, 0.8, Math.sin(Math.PI * over) ** 2),
  };
}

export const mirror = {
  name: 'mirror',
  proxy: 'wave',
  seconds: 6.2,
  // Calm pictures leave the water clear, and warm over cold tells them apart.
  suits: (a, b) => 0.6 - 0.1 * (a[5] + b[5]) + 0.1 * Math.abs(a[4] - b[4]),
  make(kit) {
    const { T, renderer } = kit;
    const pages = album(kit),
      pulse = beats();
    const mine = {
      ...pages.uniforms,
      ...pulse.uniforms,
      level: { value: 0 },
      roll: { value: 0 },
      zoom: { value: 1 },
      stir: { value: 0 },
      seatA: { value: new T.Vector3(0, 0, 1) },
      seatB: { value: new T.Vector3(0, 0, 1) },
    };
    const draw = kit.pass(
      `${albumGLSL}${beatsGLSL}
      uniform float level,roll,zoom,stir;
      uniform vec3 seatA,seatB;       // where each picture sits on the line, and its scale
      // Both pictures stand on the line, one on each side.
      vec2 place(bool fresh,vec2 P){return frame(fresh?-P*seatB.z+seatB.xy:P*seatA.z+seatA.xy);}
      vec3 pic(bool fresh,vec2 uv){return fresh?will(uv):was(uv);}
      vec3 soft(bool fresh,vec2 uv,float lod){return fresh?willSoft(uv,lod):wasSoft(uv,lod);}
      // The front edge: a long swell, a chop, a slap from every beat, and a
      // great wave while the tank tips.
      float edge(float x){
        float y=.016*sin(x*2.3+age*2.1)+.006*sin(x*5.1-age*3.3)+.02*(noise(vec2(x*2.6,age*1.3))-.5);
        for(int i=0;i<4;i++){
          float b=beats[i],z=abs(x)-1.7*b;
          y+=.045*cos(z*8.)*gauss(z*2.6)*exp(-1.7*b);
        }
        y+=stir*(.1*sin(x*1.9*hand-age*3.4)+.07*(noise(vec2(x*2.2+age,age*1.9))-.5));
        return y;
      }
      vec2 slope(vec2 w){
        vec2 e=vec2(.1,0.),u=w*vec2(1.7,2.6)+vec2(.3*age,-age*.8);
        float n=noise(u);
        vec2 s=vec2(noise(u+e)-n,noise(u+e.yx)-n)*5.;
        return s+.4*vec2(cos(w.x*2.1+.7*w.y+age*1.4),cos(w.y*2.7-.5*w.x-age*1.7));
      }
      // Light that a moving surface gathers into a net.
      float net(vec2 p){
        p+=.3*vec2(sin(p.y*1.7+age*.9),cos(p.x*1.9-age*.8));
        float a=abs(noise(p*2.1+age*.35)-.5),b=abs(noise(p*2.4-age*.3+7.)-.5);
        return pow(clamp(1.-3.2*min(a,b),0.,1.),5.);
      }
      // Seen through water. depth is measured from the surface, wet is how much
      // of all this there is. The colors stay: water only cools and shades them.
      vec3 drowned(bool fresh,vec2 P,float depth,float wet,float upward){
        vec2 s=slope(P*1.7+3.);
        // Just under the surface the picture is squeezed as by a lens.
        float lens=.07*exp(-depth*13.);
        vec2 q=P+wet*(s*.011+vec2(0.,-upward*lens));
        vec2 split=wet*(vec2(.0035)+.09*vec2(0.,lens));
        vec3 c=pic(fresh,place(fresh,q));
        c.r=pic(fresh,place(fresh,q+split)).r;
        c.b=pic(fresh,place(fresh,q-split)).b;
        vec3 deep=c*mix(vec3(.92,.99,1.01),vec3(.62,.84,.93),1.-exp(-depth*.7))+vec3(.004,.03,.045)*(1.-c);
        float rays=noise(vec2((P.x+.25*upward*P.y)*4.5+age*.25,age*.3))*noise(vec2((P.x+.18*upward*P.y)*11.-age*.4,3.));
        float light=net(P*2.2)*.5*exp(-depth*2.2)+1.5*rays*exp(-depth*1.5);
        deep+=(.12+deep)*vec3(.7,.98,1.)*light*(.55+.5*pulse.x)*(1.-.75*luma(deep));
        return mix(c,deep,wet);
      }
      // Bubbles that crowd together: the distance to the nearest, and its size.
      vec2 crowd(vec2 p){
        vec2 i=floor(p),f=p-i,best=vec2(9.,0.);
        for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
          vec2 g=vec2(float(x),float(y));
          float r=hash21(i+g+3.1);
          vec2 o=g+.5+.38*sin(age*1.4+tau*vec2(r,hash21(i+g+19.7)))-f;
          float d=length(o)/(.42+.4*r);
          if(d<best.x)best=vec2(d,r);
        }
        return best;
      }
      void main(){
        vec2 p=plane(st),P=rot(-roll)*p*zoom;
        float tip=cos(roll),up=tip<0.?-1.:1.;
        float line=level+edge(P.x);
        float h=(P.y-line)*up;            // height over the front edge, towards the air
        float thick=${sheet}*abs(tip)+.004;
        // Which picture stands in the air. As the tank passes upright both are under.
        bool airy=tip<0.;
        float calmly=ramp(.0,.5,abs(tip));
        float px=2.*zoom/height;
        vec3 c;
        vec3 sky=soft(airy,place(airy,vec2(P.x*.8,level+up*.5)),6.);
        vec3 glow=(.35+.65*sky/max(.25,max(sky.r,max(sky.g,sky.b))))*(.4+.6*ramp(0.,.5,luma(sky)));
        if(h<0.){
          c=drowned(!airy,P,-h,mix(.6,1.,calmly),up);
          // The dark lip under the front edge, where water shows its thickness.
          c*=1.-.5*gauss((h+.028)*32.);
        }else{
          float t=h/thick;
          if(t<1.||calmly<1.)c=drowned(airy,P,h,.6*(1.-calmly),up);
          else c=pic(airy,place(airy,P));
          if(t<1.){
            // The surface, running away from us to its far edge.
            float far=1./(1.03-.9*t);
            vec2 on=vec2(P.x*far*.9,far*1.6);
            vec2 s=slope(on);
            float fade=1./(1.+.22*far);
            // It mirrors what stands above the far edge.
            vec2 R=vec2(P.x+s.x*.05*fade,level+up*(thick*.9+(thick-h)*1.7+abs(s.y)*.07*(1.2-t)));
            vec3 mirror_=soft(airy,place(airy,R),1.2+1.6*(1.-t));
            vec3 below=soft(!airy,place(!airy,vec2(P.x+s.x*.03,level-up*(.05+.5*(1.-t)*thick))),3.)*vec3(.4,.66,.74);
            float fres=clamp(.3+.62*t*t+.2*s.y,0.,1.);
            vec3 top=mix(below,mirror_*vec3(.84,.94,.98),fres);
            top+=glow*pow(clamp(s.y*.75+.12,0.,1.),4.)*(.5+.6*pulse.z)*(1.-luma(top));
            top*=.78+.22*ramp(0.,.35,t);
            // Rings run out over it from the beats.
            float k=calmly*(1.-ramp(1.-6.*px/thick,1.,t))*ramp(.03,.12,thick);
            c=mix(c,top,k);
            c+=glow*.16*gauss((t-.97)*14.)*calmly;
          }
        }
        // Foam rides on the front edge, more of it where the water is stirred.
        float live=ramp(0.,.05,q)*ramp(1.,.95,q);
        float heap=noise(vec2(P.x*3.1-age*.7*hand,age*.5)),fine=noise(vec2(P.x*9.+age*.6,age*.8));
        float wide=.004+.05*pow(ramp(.4,.95,heap),1.4)*(.6+.8*fine)+stir*(.012+.05*heap)+.02*pulse.w*heap;
        float w=(h-.3*wide)/wide,froth=0.;
        if(abs(w)<1.6){
          vec2 b=crowd(vec2(P.x,h*1.1)*23.),tiny=crowd(vec2(P.x+.31,h*1.1)*61.);
          float body=1.-ramp(.35,1.5,abs(w)+.7*(fine-.5));
          float ball=(1.-ramp(.88,1.,b.x))*step(1.-body,.15+.8*b.y),small=(1.-ramp(.75,1.,tiny.x))*step(1.-body,.3+.7*tiny.y);
          // Fine froth fills the thick of it, and larger bubbles sit on that.
          float milk=ramp(.2,.8,body)*(.86+.1*tiny.y);
          froth=max(milk,max(.8*small,ball*(.2+.6*pow(b.x,4.))))*live;
          float shell=.78+.2*ramp(-1.,1.,w)+.12*(fine-.5)+ball*(.12*gauss((b.x-.85)*7.)-.06*gauss(b.x*2.))+.12*small*(.5-tiny.x);
          vec3 white=mix(glow/max(.3,luma(glow)),vec3(1.),.6)*(.62+.33*ramp(0.,.35,luma(sky)));
          c=mix(c,white*shell,froth*.92);
        }
        // The meniscus: one thin line of light, not a tube.
        c+=glow*live*(.42*gauss(h/(1.3*px))+.1*exp(-abs(h)*40.))*(1.-froth);
        gl_FragColor=vec4(land(c),1.);
      }`,
      mine,
    );
    // Drops thrown off the edge, and bubbles under it. Each shows the other
    // world in it, upside down, as a drop does.
    const count = drops + bubbles;
    const quads = new T.InstancedBufferGeometry();
    quads.setAttribute(
      'position',
      new T.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3),
    );
    quads.setIndex([0, 1, 2, 0, 2, 3]);
    const seat = new T.InstancedBufferAttribute(new Float32Array(4 * count), 4),
      pull = new T.InstancedBufferAttribute(new Float32Array(4 * count), 4);
    seat.setUsage(T.DynamicDrawUsage);
    pull.setUsage(T.DynamicDrawUsage);
    quads.setAttribute('seat', seat);
    quads.setAttribute('pull', pull);
    quads.instanceCount = count;
    const spray = kit.mesh(
      quads,
      `attribute vec4 seat;   // x, y, size, how solid
      attribute vec4 pull;    // the way it flies, its stretch, and 0 or 1 for the world in it, 2 more for a bubble
      varying vec2 at,on;
      varying vec4 kind;
      void main(){
        at=position.xy;
        vec2 u=pull.xy,v=vec2(-u.y,u.x);
        on=seat.xy+seat.z*(u*at.x*pull.z+v*at.y/sqrt(pull.z));
        kind=vec4(pull.w,seat.w,seat.z,0.);
        gl_Position=vec4(on/aspect,0.,1.);
      }`,
      `${albumGLSL}
      varying vec2 at,on;
      varying vec4 kind;
      void main(){
        float r=length(at);
        if(r>1.||kind.y<=0.)discard;
        bool bubble=kind.x>1.5,fresh=mod(floor(kind.x+.5),2.)>.5;
        float rim=1.-smoothstep(1.-3./(height*kind.z),1.,r);
        // A ball turns what is behind it over and squeezes it.
        vec2 d=(on-kind.z*at)*.75-at*(.55+.5*r*r)*(bubble?.35:.75);
        vec2 uv=frame(d);
        uv=1.-abs(1.-abs(uv));
        vec3 c=fresh?willSoft(uv,2.5):wasSoft(uv,2.5);
        float lit=gauss(length(at-vec2(-.36*hand,.42))*4.6)+.45*gauss((r-.8)*8.)*ramp(.1,.9,dot(at,vec2(.5*hand,-.8)));
        vec3 k=c*(1.2-.45*r*r)+.05+lit*(.55+.5*c)+.18*pow(r,6.);
        float a=bubble?.1+.75*pow(r,5.)+lit:.95;
        gl_FragColor=vec4(k,clamp(a,0.,1.)*rim*kind.y);
      }`,
      pages.uniforms,
      { transparent: true },
    );
    const dice = random(7411);
    const parts = Array.from({ length: count }, (_, i) => {
      const air = i < drops,
        u = dice();
      const born = air
        ? u < 0.22
          ? mix(0.05, 0.3, dice())
          : u < 0.8
            ? 0.36 + 0.3 * (dice() + dice()) * 0.5
            : mix(0.68, 0.9, dice())
        : mix(0.08, 0.86, dice());
      return {
        born,
        x: 2 * dice() - 1,
        speed: mix(0.5, 1.9, dice() ** 1.6),
        lean: dice() - 0.5,
        size: air
          ? mix(0.006, 0.022, dice()) + 0.05 * dice() ** 6
          : mix(0.004, 0.013, dice()) + 0.03 * dice() ** 7,
        deep: dice(),
        life: air ? 1.5 : mix(0.9, 1.7, dice()),
        phase: 6.3 * dice(),
      };
    });
    const heartOf = [
      { x: 0, y: 0 },
      { x: 0, y: 0 },
    ];
    let pair = 0,
      then = 0;
    return ({ prev, next, pass, target, first }) => {
      const { q, age, hand, sound } = pass;
      const { x: ax, y: ay } = kit.u.aspect.value;
      const long = pass.duration;
      pages.update(prev, next);
      pulse.listen(pass, first);
      const now = tank(q, ay, hand);
      const c = Math.abs(Math.cos(now.roll)),
        s = Math.abs(Math.sin(now.roll));
      mine.level.value = now.level;
      mine.roll.value = now.roll;
      mine.zoom.value = now.zoom;
      mine.stir.value = s * s;
      // Two subjects meet on the line and share one middle. Otherwise each
      // picture stands back from it, so that its subject is not cut in two.
      const both = pass.heroes?.[0] && pass.heroes[1];
      const ease = 1 - Math.exp(-4 * Math.max(0, age - then));
      then = age;
      pair = first ? Number(Boolean(both)) : pair + (Number(Boolean(both)) - pair) * ease;
      const wide = now.zoom * (ax * c + ay * s),
        high = now.zoom * (ax * s + ay * c);
      for (const [i, seatOf] of [mine.seatA.value, mine.seatB.value].entries()) {
        const hero = pass.heroes?.[i];
        if (hero) {
          const k = first ? 1 : ease;
          heartOf[i].x += (hero[0] - heartOf[i].x) * k;
          heartOf[i].y += (hero[1] - heartOf[i].y) * k;
        }
        const m = pair * s * s;
        const x = clamp(heartOf[i].x, -0.4 * ax, 0.4 * ax) * m;
        const y = mix(Math.min(0, ay - high), clamp(heartOf[i].y, -0.4 * ay, 0.4 * ay), pair * s);
        seatOf.set(x, y, Math.min(1, (ax - Math.abs(x)) / wide, (ay - y) / high));
      }
      parts.forEach((one, i) => {
        const t = age - one.born * long,
          k = 4 * i;
        seat.array[k + 3] = 0;
        if (t < 0 || t > one.life) return;
        const air = i < drops;
        const from = tank(one.born, ay, hand);
        const fc = Math.cos(from.roll),
          fs = Math.sin(from.roll),
          up = fc < 0 ? -1 : 1;
        const X = one.x * ax * 1.05,
          Y = from.level + (air ? 0 : -up * (0.12 + 1.3 * one.deep));
        let x = (X * fc - Y * fs) / from.zoom,
          y = (X * fs + Y * fc) / from.zoom,
          vx,
          vy,
          alpha;
        if (air) {
          const force = one.speed * (0.65 + 0.55 * fs * fs);
          vx = -fs * up * force + one.lean * 1.1;
          vy = fc * up * force + 0.35 * Math.abs(fs);
          x += vx * t;
          y += vy * t - 1.5 * t * t;
          vy -= 3 * t;
          alpha = Math.min(1, t * 12);
        } else {
          vx = 0.25 * Math.cos(one.phase + 5 * t);
          vy = 0.3 + 0.5 * one.speed;
          x += 0.05 * Math.sin(one.phase + 5 * t);
          y += vy * t;
          alpha = Math.min(1, 4 * t, 5 * (one.life - t)) * 0.9;
        }
        // Where that is from the edge now: a drop is lost under it, a bubble over it.
        const nc = Math.cos(now.roll),
          h = (now.zoom * (-Math.sin(now.roll) * x + nc * y) - now.level) * (nc < 0 ? -1 : 1);
        const loose = 1 - smooth(0.2, 0.6, Math.abs(nc));
        alpha *= Math.max(loose, air ? smooth(-0.06, 0, h) : smooth(-0.01, -0.05, h));
        alpha *= Math.min(1, (1 - q) * 14);
        const v = Math.hypot(vx, vy) || 1;
        seat.array[k] = x;
        seat.array[k + 1] = y;
        seat.array[k + 2] = one.size * (1 + (air ? 0.3 * sound[0] : 0));
        seat.array[k + 3] = alpha;
        pull.array[k] = vx / v;
        pull.array[k + 1] = vy / v;
        pull.array[k + 2] = air ? 1 + Math.min(0.6, 0.22 * v) : 1;
        pull.array[k + 3] = (nc < 0 ? 0 : 1) + (air ? 0 : 2);
      });
      seat.needsUpdate = pull.needsUpdate = true;
      draw(target);
      renderer.autoClear = false;
      spray(target);
    };
  },
};
