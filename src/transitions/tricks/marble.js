// The old world rolls itself up into a glass marble. It runs over the next
// picture as over a table, bounces off the edge of the screen, and comes to
// rest where the round subject of the new scene is, for that is what it was.
// Without a subject to become it rolls out of the frame on the other side.
import { clamp, mix, smooth } from '../../random.js';

const glide = (x) => x * x * x * (x * (6 * x - 15) + 10);
const size = 0.36;

export const marble = {
  name: 'marble',
  proxy: 'comet',
  seconds: 6.4,
  // It wants a calm, light table, and a place to go to.
  suits: (a, b, heroes) => 0.5 - 0.16 * b[2] + 0.14 * b[3] + (heroes?.[1]?.[2] > 0.16 ? 0.12 : -0.1),
  make(kit) {
    const { T } = kit;
    const own = {
      ball: { value: new T.Vector3() },
      roll: { value: new T.Matrix3() },
      curl: { value: 0 },
      wrap: { value: 1 },
      core: { value: 1 },
      clear: { value: 0 },
      hit: { value: new T.Vector4() },
    };
    const draw = kit.pass(
      `
      uniform vec3 ball;
      uniform mat3 roll;
      uniform float curl,wrap,core,clear;
      uniform vec4 hit;
      vec2 fold(vec2 uv){return 1.-abs(1.-mod(uv,2.));}
      vec3 next(vec2 p){return will(fold(frame(p)));}
      // The old picture as the skin of a ball. Its back is the mirror image
      // of its front, so there is no seam and no pole.
      vec2 skin(vec3 n){
        vec3 m=transpose(roll)*n;
        // At first the ball is so large that acos would lose all its digits.
        float w=length(m.xy);
        vec2 s=m.xy*(w>1e-3?atan(w,abs(m.z))/w:1.)*wrap;
        vec2 edge=mix(vec2(1.),aspect/min(aspect.x,aspect.y),ramp(.3,1.,curl));
        s*=edge;
        vec2 k=abs(s)/aspect;
        vec2 kept=s/pow(1.+pow(k,vec2(6.)),vec2(1./6.));
        return mix(s,kept,ramp(0.,.12,curl));
      }
      vec3 old(vec3 n,vec2 o,vec2 split){
        vec2 s=skin(n);
        vec3 c=vec3(0.);
        for(int i=0;i<4;i++){
          vec2 e=(vec2(float(i&1),float(i>>1))-.5)*o;
          c+=was(fold(frame(s+e)));
        }
        c*=.25;
        c.r=mix(c.r,was(fold(frame(s+split))).r,.6*step(1e-5,length(split)));
        c.b=mix(c.b,was(fold(frame(s-split))).b,.6*step(1e-5,length(split)));
        return c;
      }
      float pane(vec2 p,vec2 at,vec2 half_){
        vec2 d=abs(p-at)-half_;
        return 1.-smoothstep(-.02,.05,max(d.x,d.y));
      }
      void main(){
        vec2 p=plane(st),d=(p-ball.xy)/ball.z;
        float r=length(d),px=2./(height*ball.z);
        float solid=ramp(.55,1.,curl)*(1.-clear);
        // The table: a soft shadow, and the light the glass gathers in it.
        vec3 table=will(st);
        vec2 off=vec2(.3,-.36)*mix(.4,1.,solid);
        float dark=1.-smoothstep(.35,1.5,length((d-off)*vec2(1.,1.1)));
        float touch=1.-smoothstep(.9,1.18,r);
        float here=ramp(.05,.5,curl)*(1.-clear);
        table*=1.-here*(.62*dark+.25*touch);
        vec2 f=(d-vec2(.78,-.92))*mat2(.76,.65,-.65,.76);
        float focus=exp(-dot(f*vec2(2.2,4.4),f*vec2(2.2,4.4)))+.6*exp(-dot(f*vec2(6.,13.),f*vec2(6.,13.)));
        if(solid>0.){
          vec3 stain=old(vec3(0.,0.,1.),vec2(.5),vec2(0.))+.25;
          table+=(1.-table)*solid*core*focus*stain*.62;
        }
        // Where it strikes the edge of the screen a ring runs off.
        if(hit.z>0.){
          float ring=length(p-hit.xy)-hit.z*1.5;
          table+=(1.-table)*hit.w*exp(-abs(ring)*34.)*vec3(1.,.93,.8);
        }
        vec3 c=table;
        if(r<1.+px){
          float z=sqrt(max(0.,1.-r*r));
          vec3 n=vec3(d,z);
          float rim=1.-z;
          // The picture lies inside the glass, which magnifies it.
          float in_=mix(1.,.9*core,ramp(.6,1.,curl));
          vec2 e=d/max(.02,in_);
          float re=length(e);
          vec3 deep=vec3(e,sqrt(max(0.,1.-re*re)));
          vec2 split=d*rim*.05*solid;
          vec3 world=re<1.?old(deep,vec2(.003*ramp(0.,.1,curl)+.012*ramp(.4,1.,curl)),split):vec3(0.);
          // Through the clear glass the table is upside down, and the more so
          // the nearer to the rim.
          vec2 s=ball.xy-ball.z*d*(1.1+1.3*r*r);
          vec2 sp=d*.05*(.4+r);
          vec3 through=vec3(next(s+sp).r,next(s).g,next(s-sp).b)*(1.+.25*r);
          // At rest the glass opens from the middle, and there it is.
          float hole=clear*1.12;
          float lip=exp(-abs(r-hole)*30.)*step(.001,clear)*(1.-ramp(.8,1.,clear));
          float bare=1.-smoothstep(hole-.05-px,hole,r);
          through=mix(through,next(ball.xy+ball.z*d*(1.-.18*lip)),bare);
          through+=(1.-through)*lip*.45;
          float full=(1.-smoothstep(1.-3.*px-.02*solid,1.+px,re))*step(.001,core);
          c=mix(through,world*(1.-.42*rim*rim*ramp(.05,.6,curl)),full);
          // Light from a window above, once on the glass and once inside it.
          vec2 h=d-vec2(-.42,.5);
          h*=mat2(.86,-.5,.5,.86);
          float light=pane(h,vec2(-.11,0.),vec2(.08,.11))+pane(h,vec2(.13,0.),vec2(.08,.11));
          light*=1.-smoothstep(.75,.98,r);
          vec2 low=d+vec2(-.42,.52);
          float back=exp(-dot(low,low)*9.)*.4;
          float fresnel=pow(rim,3.);
          vec3 sky=next(ball.xy+n.xy*(.6+1.5*rim));
          c=mix(c,sky*1.15+.06,.55*fresnel*solid);
          c+=(1.-c)*solid*(.8*light*(1.-bare)+back*(.3+world)+.35*fresnel*max(0.,dot(d,vec2(-.55,.83))));
          c*=1.-.35*solid*smoothstep(.93,1.,r)*(1.-.6*max(0.,dot(d,vec2(-.55,.83))));
          c=mix(c,table,max(smoothstep(1.-px,1.+px,r),step(1.,clear)));
        }
        gl_FragColor=vec4(land(c),1.);
      }`,
      own,
    );
    const axis = new T.Vector3(),
      spin = new T.Matrix4(),
      more = new T.Matrix4();
    let goal = null,
      settles = false;
    return ({ next, pass, target, first }) => {
      const { heroes, q, hand } = pass;
      if (first) {
        goal = null;
        settles = heroes?.[1]?.[2] > 0.16;
      }
      if (settles && heroes?.[1]) goal = heroes[1].slice(0, 3);
      const short = Math.min(next.width, next.height),
        ax = next.width / short,
        ay = next.height / short;
      // Up into a ball, across to the edge, and back to its place.
      const g = glide(clamp((q - 0.005) / 0.31));
      const side = goal ? (goal[0] > 0 ? -1 : 1) : hand;
      const wall = [side * (ax - size), mix(0.42, -0.3, pass.salt % 1) * Math.min(1, ay)];
      const end = goal ?? [-side * (ax + 0.62), -0.7 * wall[1], size];
      const u = clamp((q - 0.24) / 0.27);
      const run = u * u * (1.55 - 0.55 * u);
      const v = clamp((q - 0.51) / (goal ? 0.35 : 0.46));
      const back = goal ? 1 - (1 - v) ** 2.3 : v * (1.12 - 0.12 * v);
      const ease = goal ? smooth(0.1, 1, v) : 0;
      const wide = goal ? size ** (1 - ease) * goal[2] ** ease : size;
      const { ball, roll, curl, wrap, core, clear, hit } = own;
      ball.value.set(
        v > 0 ? mix(wall[0], end[0], back) : run * wall[0],
        v > 0 ? mix(wall[1], end[1], back) : run * wall[1],
        g < 1 ? Math.min(1e4, size / Math.max(1e-5, g)) : wide,
      );
      curl.value = g;
      wrap.value = g < 1 ? ball.value.z + 0.36 * g ** 3 : 0.72;
      // A marble that rolls turns by exactly the way it has gone.
      const turnBy = (dx, dy, way, radius) => {
        axis.set(-dy, dx, 0).normalize();
        return more.makeRotationAxis(axis, way / radius);
      };
      spin.identity();
      spin.premultiply(turnBy(wall[0], wall[1], run * Math.hypot(...wall) * g, size));
      const dx = end[0] - wall[0],
        dy = end[1] - wall[1];
      spin.premultiply(turnBy(dx, dy, back * Math.hypot(dx, dy), Math.sqrt(size * wide)));
      roll.value.setFromMatrix4(spin);
      core.value = goal ? 1 - glide(clamp((q - 0.74) / 0.18)) : 1;
      clear.value = goal ? glide(clamp((q - 0.84) / 0.155)) : 0;
      const since = q - 0.51;
      hit.value.set(side * ax, wall[1], since > 0 ? since * pass.duration : 0, 0.6 * smooth(0.13, 0, since));
      draw(target);
    };
  },
};
