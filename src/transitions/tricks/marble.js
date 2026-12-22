// The next world comes rolling in as a glass marble. The old picture gives under
// its weight like the skin of a pond, and rings run off from its way and from the
// edge it strikes. Then it leaps, falls and sinks. The splash throws up beads that
// hold the same world, and where the marble and each bead went in, a pool of it
// opens, until the pools run together and the whole picture has become it.
import { clamp, mix, smooth, TAU } from '../../random.js';

const size = 0.4,
  beads = 9,
  steps = 7; // of the way behind it that still send out rings
const enter = 0.02,
  bounce = 0.24,
  leap = 0.41,
  plunge = 0.54;

export const marble = {
  name: 'marble',
  proxy: 'comet',
  seconds: 7,
  // It wants a calm, light pond to roll over.
  suits: (a, b, heroes) => 0.5 - 0.14 * a[2] + 0.14 * a[3] + (heroes?.[1]?.[2] > 0.16 ? 0.1 : 0),
  make(kit) {
    const { T } = kit;
    const list = (n) => Array.from({ length: n }, () => new T.Vector4());
    const pools = list(beads + 1), // place, size, seconds since it opened
      drops = list(beads), // place, size, height over the picture
      rings = list(steps + 1); // place, seconds since, strength
    const own = {
      pools: { value: pools },
      drops: { value: drops },
      rings: { value: rings },
      ball: { value: new T.Vector4() }, // place, size, height
      roll: { value: new T.Matrix3() },
      sunk: { value: 0 },
      still: { value: 0 },
    };
    const draw = kit.pass(
      `
      uniform vec4 pools[${beads + 1}],drops[${beads}],rings[${steps + 1}],ball;
      uniform mat3 roll;
      uniform float sunk,still;
      const vec3 lamp=vec3(-.478,.717,.507);
      vec2 fold(vec2 uv){return 1.-abs(1.-mod(uv,2.));}
      vec2 slope;
      // One ring on the water, by its center, its age and its strength.
      void ring(vec2 p,vec2 c,float t,float k){
        vec2 d=p-c;float l=length(d),f=l-.62*t-.04;
        k*=exp(-1.5*t)*exp(-f*f*(26./(1.+3.*t)));
        slope+=d/max(l,.02)*k*cos(f*31.);
      }
      // The next world as the skin of a ball. Its back is the mirror image of
      // its front, so there is no seam and no pole.
      vec2 skin(vec3 n){
        vec3 m=transpose(roll)*n;
        float w=length(m.xy);
        vec2 s=m.xy*(w>1e-3?atan(w,abs(m.z))/w:1.)*.72*aspect/min(aspect.x,aspect.y);
        vec2 k=abs(s)/aspect;
        return s/pow(1.+pow(k,vec2(6.)),vec2(1./6.));
      }
      vec3 inner(vec3 n,vec2 split){
        vec2 s=skin(n);vec3 c=vec3(0.);
        for(int i=0;i<4;i++)c+=will(frame(s+(vec2(float(i&1),float(i>>1))-.5)*.014));
        c*=.25;
        return vec3(mix(c.r,will(frame(s+split)).r,.6),c.g,mix(c.b,will(frame(s-split)).b,.6));
      }
      float pane(vec2 p,vec2 at,vec2 half_){
        vec2 d=abs(p-at)-half_;
        return 1.-smoothstep(-.02,.05,max(d.x,d.y));
      }
      vec3 glint(vec3 n){
        return vec3(1.,.97,.9)*pow(max(dot(n,normalize(lamp+vec3(0.,0.,1.))),0.),90.);
      }
      void main(){
        vec2 p=plane(st);
        slope=vec2(0.);
        for(int i=0;i<${steps + 1};i++)if(rings[i].w>0.)ring(p,rings[i].xy,rings[i].z,rings[i].w);
        // The pools run together like drops of oil.
        float shore=9.;vec2 out_=vec2(0.),look=p;
        for(int i=0;i<${beads + 1};i++){
          vec4 o=pools[i];
          if(o.w<0.)continue;
          vec2 d=p-o.xy;float l=length(d);
          float a=atan(d.y,d.x),f=l-o.z*(1.+exp(-2.*o.w)*(.035*sin(a*2.+float(i)*2.+o.w*9.)+.02*sin(a*5.-o.w*7.)));
          float h=clamp(.5+.5*(shore-f)/.13,0.,1.);
          shore=mix(shore,f,h)-.13*h*(1.-h);
          out_=mix(out_,d/max(l,1e-3),h);
          // A bead spills with all of its picture in it, which then finds its place.
          float whole=i==0?0.:1.-smoothstep(.2,.75,o.w);
          look=mix(look,mix(p,.94*aspect*d/max(o.z,.02),whole),h);
          ring(p,o.xy,o.w,i==0?.085:.05);
        }
        slope*=still;
        // Under the marble the skin sinks in, and the picture with it.
        vec2 d=(p-ball.xy)/max(ball.z,1e-3);
        float r=length(d),on=step(1e-3,ball.z)*(1.-sunk);
        float press=on*exp(-ball.w*7.)*exp(-max(r-.8,0.)*2.1);
        slope+=d/max(r,.05)*press*.13;
        vec2 bent=frame(p+slope);
        float px=2./height;
        // The next world has the thickness of oil on the old one.
        float in_=1.-smoothstep(-px,px,shore);
        float lens=exp(-abs(shore+.028)*38.)*still*in_;
        vec3 c;
        if(in_<=0.)c=was(fold(bent));
        else{
          c=will(fold(frame(look+slope-out_*lens*.10)));
          if(in_<1.)c=mix(was(fold(bent)),c,in_);
        }
        float lit=dot(slope,vec2(-.55,.83));
        c*=1.+clamp(lit*7.,-.55,.9);
        c+=(1.-c)*pow(clamp(lit*7.5,0.,1.),3.)*.5;
        float side=dot(out_,vec2(-.55,.83));
        c*=1.-still*(1.-in_)*.5*exp(-max(shore,0.)*(13.+7.*side));
        c+=(1.-c)*lens*(.10+.75*max(side,0.)*max(side,0.));
        c*=1.-.35*lens*max(-side,0.);
        // Beads in the air: first the shade of each, then the glass.
        for(int i=0;i<${beads};i++){
          vec4 o=drops[i];
          if(o.z<=0.)continue;
          vec2 e=(p-o.xy)/o.z;
          vec2 s=e-vec2(.35,-.45)*(.5+2.6*o.w);
          c*=1.-.5/(1.+1.6*o.w)*(1.-smoothstep(.3,1.15+.7*o.w,length(s)));
        }
        if(on>0.){
          vec2 off=vec2(.30,-.36)*(1.+4.2*ball.w);
          float soft=1.+1.6*ball.w;
          c*=1.-on*(.60/(1.+ball.w)*(1.-smoothstep(.35,1.45*soft,length((d-off)*vec2(1.,1.1))))
            +.25*(1.-smoothstep(.9,1.18,r))*exp(-ball.w*6.));
          // The light that the glass gathers, in the color of what is in it.
          vec2 f=(d-vec2(.78,-.92)*(1.+3.*ball.w))*mat2(.76,.65,-.65,.76);
          float focus=exp(-dot(f*vec2(2.2,4.4),f*vec2(2.2,4.4)))+.6*exp(-dot(f*vec2(6.,13.),f*vec2(6.,13.)));
          if(focus>.01)c+=(1.-c)*focus*(will(fold(frame(d*.4)))+.25)*.6*on;
        }
        // Going down, it is seen through the pool that closes over it.
        float mark=2./(height*max(ball.z,1e-3)),cap=sqrt(max(0.,1.-sunk*sunk));
        if(ball.z>0.&&sunk<1.&&r<cap+mark){
          float z=sqrt(max(0.,1.-r*r)),rim=1.-z;
          vec3 n=vec3(d,z);
          vec2 e=d/.9;float re=length(e);
          vec3 world=re<1.?inner(vec3(e,sqrt(max(0.,1.-re*re))),d*rim*.05):vec3(0.);
          // The clear rim turns the old picture upside down.
          vec2 s=ball.xy-ball.z*d*(1.1+1.3*r*r),sp=d*.05*(.4+r);
          vec3 glass=vec3(was(fold(frame(s+sp))).r,was(fold(frame(s))).g,was(fold(frame(s-sp))).b)*(1.+.25*r);
          glass=mix(glass,world*(1.-.42*rim*rim),1.-smoothstep(.98-3.*mark,1.+mark,re));
          vec2 h=(d-vec2(-.42,.5))*mat2(.86,-.5,.5,.86);
          float light=pane(h,vec2(-.11,0.),vec2(.08,.11))+pane(h,vec2(.13,0.),vec2(.08,.11));
          light*=1.-smoothstep(.75,.98,r);
          vec2 low=d+vec2(-.42,.52);
          float fresnel=pow(rim,3.);
          glass=mix(glass,was(fold(frame(ball.xy+n.xy*(.6+1.5*rim))))*1.15+.06,.55*fresnel);
          glass+=(1.-glass)*(.8*light+.4*exp(-dot(low,low)*9.)*(.3+world)+.35*fresnel*max(0.,dot(d,vec2(-.55,.83))));
          glass*=1.-.35*smoothstep(.93,1.,r)*(1.-.6*max(0.,dot(d,vec2(-.55,.83))));
          c=mix(c,glass,1.-smoothstep(cap-mark,cap+mark,r));
        }
        for(int i=0;i<${beads};i++){
          vec4 o=drops[i];
          if(o.z<=0.)continue;
          vec2 e=(p-o.xy)/o.z;float l=length(e),w=2./(height*o.z);
          if(l>1.+w)continue;
          float z=sqrt(max(0.,1.-l*l));
          vec3 n=vec3(e,z);
          // The whole of the next world is in each.
          vec3 g=will(.5+.47*e*(.62+.38*l*l))*(1.08-.55*pow(l,5.));
          g=mix(g,was(fold(frame(o.xy-e*.5)))*1.1+.05,.65*smoothstep(.80,1.,l));
          g+=(1.-g)*(.9*glint(n)+.30*pow(1.-z,2.)*max(0.,dot(e,vec2(-.55,.83)))+.28*exp(-dot(e+vec2(-.4,.5),e+vec2(-.4,.5))*9.));
          c=mix(c,g,1.-smoothstep(1.-w,1.+w,l));
        }
        gl_FragColor=vec4(land(c),1.);
      }`,
      own,
    );
    const spin = new T.Matrix4(),
      tilt = new T.Matrix4();
    let goal = [0, 0];
    return ({ next, pass, target, first }) => {
      const { heroes, q, hand, duration, salt } = pass;
      const short = Math.min(next.width, next.height),
        ax = next.width / short,
        ay = next.height / short;
      // It goes down where the new subject is, or else near the middle.
      const hero = heroes?.[1]?.[2] > 0.16 && heroes[1];
      if (first)
        goal = [
          clamp(hero ? hero[0] : -0.16 * hand, -0.6 * ax, 0.6 * ax),
          clamp(hero ? hero[1] : 0.04, -0.5 * ay, 0.5 * ay),
        ];
      const up = mix(0.2, 0.42, salt % 1) * Math.min(1, ay);
      const start = [-hand * (ax + size + 0.25), up],
        wall = [hand * (ax - size), -up];
      // In from one side, off the other, and back to the middle, a little slower.
      const where = (t) => {
        if (t < bounce) {
          const u = clamp((t - enter) / (bounce - enter));
          const k = u * (1.25 - 0.25 * u);
          return [mix(start[0], wall[0], k), mix(start[1], wall[1], k) + 0.16 * Math.sin(Math.PI * k)];
        }
        const k = 1 - (1 - clamp((t - bounce) / (plunge - bounce))) ** 1.7;
        return [mix(wall[0], goal[0], k), mix(wall[1], goal[1], k)];
      };
      const [x, y] = where(q);
      const jump = clamp((q - leap) / (plunge - leap));
      const height = 1.15 * 4 * jump * (1 - jump) * (1 - 0.25 * jump);
      const sunk = clamp((q - plunge) / 0.055);
      own.ball.value.set(x, y, q > enter && sunk < 1 ? size * (1 + 0.42 * height) : 0, height);
      own.sunk.value = sunk;
      own.still.value = 1 - smooth(0.9, 0.995, q);
      // The world in the glass floats: it sways as the marble rolls, and never
      // turns its back. It is upright again when it goes in.
      spin.makeRotationY(0.85 * Math.sin(1.7 * (x - goal[0])));
      spin.premultiply(tilt.makeRotationX(-0.5 * Math.sin(2.2 * (y - goal[1]))));
      own.roll.value.setFromMatrix4(spin);
      // Rings from the way it has rolled, and one from the edge.
      for (let i = 0; i < steps; i++) {
        const every = 0.2 / duration;
        const t = (Math.floor(q / every) - i) * every;
        const here = t > enter && t < leap ? where(t) : [0, 0];
        rings[i].set(...here, Math.max(0, (q - t) * duration), t > enter && t < leap ? 0.034 : 0);
      }
      const struck = (q - bounce) * duration;
      rings[steps].set(hand * ax, wall[1], Math.max(0, struck), struck > 0 ? 0.075 : 0);
      // Slowly at first, so that each pool is seen; at last they flood the frame.
      const flood = clamp((q - 0.755) / 0.185) ** 2.2;
      const wide = Math.hypot(ax, ay);
      const since = (q - plunge) * duration;
      pools[0].set(
        goal[0],
        goal[1],
        size * 0.9 + 0.3 * (1 - Math.exp(-1.9 * Math.max(0, since))) + flood * wide,
        since,
      );
      for (let i = 0; i < beads; i++) {
        const dice = (n) => (Math.sin((i + 1) * (12.9 + n * 7.7) + salt * 3.1) * 4375.85) % 1;
        const a = (TAU * (i + 0.5 + 0.25 * dice(1))) / beads,
          far = i % 2 ? 0.9 : 0.62;
        const to = [
          clamp(goal[0] + 1.06 * ax * far * Math.cos(a), 0.14 - ax, ax - 0.14),
          clamp(goal[1] + 1.12 * ay * far * Math.sin(a), 0.14 - ay, ay - 0.14),
        ];
        const flight = 0.1 + 0.06 * far + 0.03 * dice(2),
          k = (q - plunge - 0.01 - 0.014 * Math.abs(dice(4))) / flight;
        const big = 0.085 + 0.045 * Math.abs(dice(3)) + 0.03 * (1 - far);
        const h = 4 * k * (1 - k) * (0.8 + 0.4 * far);
        // They leave from the edge of the splash.
        const from = [goal[0] + 0.75 * size * Math.cos(a), goal[1] + 0.75 * size * Math.sin(a)];
        if (k > 0 && k < 1)
          drops[i].set(
            mix(from[0], to[0], k),
            mix(from[1], to[1], k),
            big * (1 + 0.7 * h) * smooth(0, 0.12, k),
            h,
          );
        else drops[i].set(0, 0, 0, 0);
        const opened = (k - 1) * flight * duration;
        pools[i + 1].set(
          ...to,
          big * 0.8 + 0.2 * (1 - Math.exp(-2.4 * Math.max(0, opened))) + flood * wide * 0.7,
          opened,
        );
      }
      draw(target);
    };
  },
};
