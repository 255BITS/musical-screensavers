// A total eclipse. A dark moon slides over the subject of the old scene until
// the whole world lies in dusk under a corona of its own colors. Then a diamond
// flares on the rim and its light falls into the moon, which is not stone at
// all: it is a ball of glass, and it fills with day like the waxing moon, and
// the next world is inside, small and complete. We fly into it.
import { clamp, mix, smooth } from '../../random.js';
import { album, albumGLSL, beats, beatsGLSL } from './parts.js';

const home = [0, 0, 0.5, 0, 1, 1, 0];
const glide = (x) => x * x * x * (x * (6 * x - 15) + 10);

export const match = {
  name: 'match',
  proxy: 'wormhole',
  seconds: 6.4,
  heroes: true,
  // The moon must have something to cover, and the ball something to hold.
  suits(a, b, heroes) {
    const [from, to] = heroes;
    const fair = (r) => smooth(0.12, 0.3, r) * (1 - 0.4 * smooth(0.8, 1.3, r));
    return 0.3 + 0.32 * fair(from[2]) + 0.26 * fair(to[2]) + 0.1 * Math.abs(a[3] - b[3]);
  },
  make(kit) {
    const { T } = kit;
    const pages = album(kit);
    const pulse = beats();
    const own = {
      ...pages.uniforms,
      ...pulse.uniforms,
      moon: { value: new T.Vector3(9, 9, 0.5) },
      seat: { value: new T.Vector2() },
      sun: { value: new T.Vector3() },
      far: { value: 1 },
      closer: { value: 1 },
      dusk: { value: 0 },
      total: { value: 0 },
      day: { value: 0 },
      glass: { value: 0 },
      bead: { value: new T.Vector3() },
    };
    const draw = kit.pass(
      `${albumGLSL}${beatsGLSL}
      uniform vec3 moon;            // x, y, radius
      uniform vec3 sun;             // the old subject, which the moon covers: x, y, radius
      uniform vec2 seat;            // what lies in the middle of the ball
      uniform float far,closer;     // the scale of the new world, and of the old one behind
      uniform float dusk,total,day; // the light of the old world, the corona, the phase of the moon
      uniform float glass;          // 1 while there is a ball at all
      uniform vec3 bead;            // the diamond on the rim: its direction and its strength
      vec2 fold(vec2 uv){return 1.-abs(1.-mod(uv,2.));}
      vec3 behind(vec2 x){return was(fold(frame(moon.xy+(x-moon.xy)/closer)));}
      vec3 inside_(vec2 p){
        float lod=log2(max(1.,1./far))+log2(${1024}./(height*aspect.x));
        return willAt(fold(frame(p)),far>.999?-9.:lod);
      }
      // The light of a sun without its glare: rays as fine as hair, from the
      // colors that the old subject has along its edge.
      vec3 corona(vec2 e,float r,float a){
        vec3 own_=vec3(0.);
        for(int i=0;i<3;i++)own_+=wasSoft(fold(frame(sun.xy+rot(float(i-1)*.3)*e*sun.z*.92)),5.);
        own_/=max(.05,max(own_.r,max(own_.g,own_.b)));
        vec3 pearl=mix(own_,vec3(1.,.9,.74),.3);
        float d=max(r-1.,0.);
        // The angle wraps, so the noise runs around a circle.
        vec2 w=e*3.+salt;
        float broad=noise(w*1.1+vec2(.05*age,0.)),fine=noise(e*26.+salt+d*2.5*vec2(-e.y,e.x));
        float hair=noise(e*90.+7.+d*5.*vec2(-e.y,e.x));
        float reach=.22+1.05*broad*broad+.18*pulse.x;
        float glow=exp(-d/(.42*reach+.03))*(.4+.6*fine)*(.7+.5*hair);
        glow+=.55*exp(-d*30.);
        for(int j=0;j<4;j++)glow*=1.+.8*exp(-2.*beats[j])*gauss((d-.9*beats[j])*5.);
        // Flames stand on the rim where the sun boils.
        float flame=ramp(.62,.8,noise(e*7.+salt*2.))*exp(-pow(d/(.035+.05*hair),2.));
        return pearl*glow+vec3(1.,.22,.3)*flame*.8;
      }
      void main(){
        vec2 x=plane(st),n=(x-moon.xy)/moon.z;
        float r=length(n),a=atan(n.y,n.x),px=2./(height*moon.z);
        vec2 e=n/max(r,1e-5);
        vec3 c=behind(x);
        if(glass>0.){
          // Outside. The world falls into dusk, blue first, and stars come out.
          vec3 night=vec3(luma(c))*vec3(.32,.5,1.)*.3+c*c*.25;
          c=mix(c,night*(1.-.45*total),dusk);
          vec2 cell=floor(x*26.),at=fract(x*26.)-.5;
          float star=ramp(.93,1.,hash21(cell+salt))*gauss(length(at-.6*(vec2(hash21(cell+3.),hash21(cell+9.))-.5))*(16.-6.*hash21(cell+5.)));
          c+=star*total*vec3(.8,.9,1.)*(.7+.3*sin(age*5.+40.*hash21(cell)));
          vec3 ring=vec3(0.);
          if(total>0.&&r<5.){
            ring=corona(e,r,a)*total*smoothstep(1.-2.*px,1.+px,r);
            c=1.-(1.-c)*(1.-clamp(ring,0.,1.));
          }
          // The ball darkens and bends what is close behind its rim.
          c*=1.-.35*glass*exp(-max(r-1.,0.)*7.)*(1.-total);
          float disc=1.-smoothstep(1.-px,1.+px,r);
          if(disc>0.){
            vec2 m=min(r,.9995)*e;
            float z=sqrt(1.-dot(m,m));
            vec3 N=vec3(m,z);
            // The near side of the glass bends the picture into a small whole world.
            float bend=mix(1.,.74+.26*dot(m,m)*dot(m,m),glass);
            float thick=ramp(.8,.985,r)*glass;
            vec2 p=seat+m*moon.z/far*bend;
            vec2 split=e*(.004+.016*thick)*glass;
            vec3 b=vec3(inside_(p+split).r,inside_(p).g,inside_(p-split).b);
            // In the thick of the rim the old world stands on its head.
            vec2 over=moon.xy-m*(1.5+2.*(1.-r))*moon.z/closer;
            vec3 turned=vec3(wasAt(fold(frame(over+split*2.)),1.5).r,wasAt(fold(frame(over)),1.5).g,wasAt(fold(frame(over-split*2.)),1.5).b);
            float light=1.-.72*dusk;
            // Phase: the light comes round from behind and fills the ball.
            float turn_=pi*(1.02-day);
            vec3 L=vec3(bead.xy*sin(turn_),cos(turn_));
            float lit=smoothstep(-.12,.3,dot(N,L)+.55*day*day);
            vec3 dark=vec3(.006,.008,.016)+.05*vec3(.35,.5,1.)*pow(1.-z,2.)*(.4+total);
            // Until then it is a shadow, with the light of the sun along one side.
            vec3 facing=wasSoft(fold(frame(mix(moon.xy,sun.xy,.6))),6.);
            vec2 to=sun.xy-moon.xy;
            dark+=(1.-total)*pow(1.-z,2.5)*(.1*vec3(.4,.55,1.)+1.5*facing*ramp(-.3,1.,dot(e,to/max(length(to),1e-3)))*ramp(0.,.3,length(to)));
            vec3 body=mix(dark,b,lit);
            // Light gathers against the far wall of the ball.
            body+=b*lit*gauss((dot(m,-bead.xy)-.62)*3.4)*.28*glass;
            body*=1.-.3*glass*ramp(.5,1.,r);
            float shown=ramp(0.,.25,day);
            body=mix(body,turned*light*(.35+.9*lit)+b*.12*lit,thick*thick*.85*shown);
            // A thin bright line where the inner wall turns away.
            float wall=gauss((r-.9)*38.)*(.25+.75*max(0.,dot(e,bead.xy)*.5+.5));
            body+=wall*shown*glass*(.2+.5*b+.25*turned)*.6;
            // What the polished skin mirrors: the old world, and one soft lamp.
            vec3 R=reflect(vec3(0.,0.,-1.),N);
            float fresnel=pow(1.-z,3.);
            vec3 sky=wasSoft(fold(frame(moon.xy+R.xy*1.3)),4.);
            body+=(1.-body)*sky*light*(.06+.6*fresnel)*glass*(.25+.75*shown);
            vec2 lamp=rot(-.7854)*(m-vec2(-.42,.56));
            lamp.y+=.45*lamp.x*lamp.x;
            float shine=(1.-smoothstep(.16,.23,abs(lamp.x)*.9))*(1.-smoothstep(.028,.062,abs(lamp.y)));
            shine+=.6*gauss(length(m-vec2(.5,-.62))*13.);
            body+=(1.-body)*shine*.5*glass*shown;
            c=mix(c,mix(b,body,glass),disc);
            c+=ring*(1.-disc);
          }
          // The rim is hot where the light is about to break.
          float rim=exp(-abs(r-1.)*moon.z/.0035);
          c+=(1.-c)*rim*(total*.35+.2*glass*day)*vec3(1.,.95,.88);
          // The diamond: one bead, a few needles and a soft round glow.
          if(bead.z>0.){
            vec2 k=x-moon.xy-bead.xy*moon.z*1.002;
            float l=length(k),t=atan(k.y,k.x);
            float needles=pow(abs(cos(3.*t+.4)),60.)*exp(-l*3.2)+.55*pow(abs(cos(3.*t+1.97)),90.)*exp(-l*6.);
            float arc=pow(sat(dot(e,bead.xy)),24.)*exp(-abs(r-1.)*moon.z*70.);
            float hot=2.2*exp(-l*l*420.)+1.1*exp(-l*10.)+.3*exp(-l*2.8)+1.1*needles+1.2*arc;
            // Ghosts of the lens lie on the line through the middle.
            vec2 from=moon.xy+bead.xy*moon.z;
            vec3 ghost=vec3(.2,.5,1.)*(1.-smoothstep(.07,.075,length(x+from*.45)))*.07
              +vec3(1.,.5,.2)*(1.-smoothstep(.035,.039,length(x+from*.8)))*.1;
            vec3 flare=(mix(vec3(1.,.8,.55),vec3(1.),exp(-l*9.))*hot+ghost)*bead.z*(1.+.25*pulse.w);
            c=1.-(1.-c)*exp(-1.3*flare);
          }
        }else c=mix(c,will(st),step(.5,q));
        gl_FragColor=vec4(land(c),1.);
      }`,
      own,
    );
    let a, b, last;
    return ({ prev, next, pass, target, first }) => {
      const { heroes, q, hand, age } = pass;
      if (first) {
        a = [...(heroes?.[0] ?? home)];
        b = [...(heroes?.[1] ?? home)];
        last = age;
      }
      // Subjects breathe and jump about: follow them gently.
      const k = 1 - Math.exp(-7 * clamp(age - last, 0, 0.1));
      last = age;
      heroes?.[0]?.forEach((v, i) => (a[i] += k * (v - a[i])));
      heroes?.[1]?.forEach((v, i) => (b[i] += k * (v - b[i])));
      const { x: ax, y: ay } = kit.u.aspect.value;
      const [sx, sy] = [clamp(a[0], -0.75 * ax, 0.75 * ax), clamp(a[1], -0.4 * ay, 0.4 * ay)];
      // A speck of a subject is not worth leaving the middle of the next world for.
      const worth = smooth(0.12, 0.24, b[2]);
      const seat = [worth * clamp(b[0], -0.45 * ax, 0.45 * ax), worth * clamp(b[1], -0.3 * ay, 0.3 * ay)];

      const still = clamp(a[2] * 1.05, 0.42, 0.66);
      const huge = 1.04 * Math.hypot(ax + Math.abs(seat[0]), ay + Math.abs(seat[1]));
      const grow = glide(clamp((q - 0.52) / 0.42));
      const radius = Math.exp(mix(Math.log(still), Math.log(huge), grow));
      // The moon comes from beyond the corner and arrives slowly.
      const way = clamp((q - 0.005) / 0.26);
      const near = 1 - (1 - way) ** 1.7;
      const angle = 0.42 * pass.controls[0];
      const from = [-hand * Math.cos(angle), Math.sin(angle) + 0.35];
      const off = (ax + 1.2 * still + Math.abs(sx)) * (1 - near);
      const drift = smooth(0.36, 0.6, q),
        settle = smooth(still, 0.97, radius);
      const x = mix(mix(sx, 0.35 * sx, drift), seat[0], settle),
        y = mix(mix(sy, 0.35 * sy, drift), seat[1], settle);
      own.moon.value.set(x + from[0] * off, y + from[1] * off, radius);
      own.sun.value.set(a[0], a[1], a[2]);
      own.seat.value.fromArray(seat);
      // The ball holds the whole subject from the start, and lets go of its
      // scale once it is larger than the frame.
      const room = 0.97 * Math.min(ay - Math.abs(seat[1]), ax - Math.abs(seat[0]));
      const frame = Math.min(room, Math.max(0.74, b[2] * 1.6));
      const done = q >= 0.94;
      own.far.value = done ? 1 : (1 + (frame / radius) ** 12) ** (-1 / 12);
      own.closer.value = (radius / still) ** 0.75;

      const covered = 1 - smooth(0.05, 1, off / (a[2] + still));
      const back = smooth(0.38, 0.6, q);
      // A small sun is covered in no time, but the dusk takes its time all the same.
      own.dusk.value = (0.5 * covered ** 2.6 + 0.5 * smooth(0.08, 0.25, q)) * (1 - 0.6 * back);
      own.total.value = smooth(0.8, 1, covered) * (1 - smooth(0.4, 0.62, q));
      own.day.value = smooth(0.35, 0.6, q);
      own.glass.value = done || q <= 0 ? 0 : 1 - smooth(0.76, 0.93, q);
      // One diamond as the last light goes, on the side the moon comes to last,
      // and one where it returns.
      const last_ = smooth(0.19, 0.245, q) * (1 - smooth(0.255, 0.31, q)),
        again = smooth(0.335, 0.375, q) * (1 - smooth(0.42, 0.58, q));
      const turned = q < 0.33 ? Math.atan2(-from[1], -from[0]) : 0.72 + (hand < 0 ? 1.7 : 0);
      own.bead.value.set(Math.cos(turned), Math.sin(turned), Math.max(last_, again));
      pages.update(prev, next);
      pulse.listen(pass, first);
      draw(target);
    };
  },
};
