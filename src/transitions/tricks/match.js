// A match cut. The round subject of the old scene is the round subject of the
// new one: we dive at an eclipse and draw back from a pupil, or at a record and
// draw back from a planet. Both pictures are carried whole, like photographs
// under a camera, so that their subjects lie on one moving disc. The new one
// dawns on that disc like a day on a planet, and then the rim lets go and
// carries the change out over the rest of the world.
import { clamp, mix, smooth } from '../../random.js';

const steps = 48;
const home = [0, 0, 0.5, 0, 1, 1, 0];
const glide = (x) => x * x * x * (x * (6 * x - 15) + 10);

export const match = {
  name: 'match',
  proxy: 'wormhole',
  seconds: 4.8,
  heroes: true,
  // Best when the disc has some way to go, or changes its size, but not when a
  // speck would have to fill the frame.
  suits(a, b, heroes) {
    const [from, to] = heroes;
    const way = Math.hypot(from[0] - to[0], from[1] - to[1]) + Math.abs(Math.log(from[2] / to[2]));
    const small = smooth(0.08, 0.24, Math.min(from[2], to[2]));
    return 0.62 * small + 0.3 * smooth(0, 0.9, way) + 0.12 * Math.abs(a[3] - b[3]);
  },
  make(kit) {
    const { T } = kit;
    const own = {
      disc: { value: new T.Vector3() },
      form: { value: new T.Vector3() },
      held: { value: new T.Vector3() },
      formO: { value: new T.Vector3() },
      ringA: { value: new T.Vector3() },
      ringB: { value: new T.Vector3() },
      formA: { value: new T.Vector3() },
      formB: { value: new T.Vector3() },
      twist: { value: new T.Vector2() },
      bulge: { value: 0 },
      cover: { value: 3 },
    };
    const draw = kit.pass(
      `
      uniform vec3 disc,form,held,formO,ringA,ringB,formA,formB;
      uniform vec2 twist;
      uniform float bulge,cover;
      mat2 matrix(vec3 v){return mat2(v.x,v.z,v.z,v.y);}
      vec2 fold(vec2 uv){return 1.-abs(1.-mod(uv,2.));}
      // Where the picture whose subject is \`ring\` has the point n of the disc. It is
      // moved, scaled, turned and seen at a slant, all of it at once, so that a
      // straight edge stays straight.
      vec2 source(vec2 n,vec3 ring,vec3 shape,float angle){
        return ring.xy+matrix(shape)*(rot(-angle)*n)*ring.z;
      }
      vec3 look(sampler2D image,vec2 p,vec2 split){
        // Four taps, because the disc may be much smaller than it was.
        vec2 a=.25*dFdx(p),b=.25*dFdy(p);
        a*=clamp(2.*height*length(a)-1.,0.,1.)*min(1.,.02/max(1e-6,length(a)));
        b*=clamp(2.*height*length(b)-1.,0.,1.)*min(1.,.02/max(1e-6,length(b)));
        vec3 c=vec3(0.);
        c+=textureLod(image,fold(frame(p+a+b)),0.).rgb;
        c+=textureLod(image,fold(frame(p-a-b)),0.).rgb;
        c+=textureLod(image,fold(frame(p+a-b)),0.).rgb;
        c+=textureLod(image,fold(frame(p-a+b)),0.).rgb;
        c*=.25;
        if(dot(split,split)>1e-8){
          c.r=mix(c.r,textureLod(image,fold(frame(p+split)),0.).r,.8);
          c.b=mix(c.b,textureLod(image,fold(frame(p-split)),0.).b,.8);
        }
        return c;
      }
      void main(){
        vec2 p=plane(st);
        // o is the place on the rim that the front has left, n the place on the disc.
        // They are the same until the disc is at its largest.
        vec2 n=inverse(matrix(form))*(p-disc.xy)/disc.z,o=inverse(matrix(formO))*(p-held.xy)/held.z;
        float r=length(o),a=atan(o.y,o.x);
        vec2 dir=o/max(r,1e-5);
        // The front leaves the rim as a wide lens. The turn bends it a little.
        float go=ramp(.46,.9,q);
        float run=cover*pow(go,2.3);
        float d=(r-1.)*held.z;
        float arms=sin(5.*a-hand*5.*log(max(r,.2))+salt)+.5*sin(3.*a+hand*2.1*log(max(r,.2))-salt);
        float front=run*(1.+.03*arms*ramp(0.,.6,run))-d;
        float gap=.12+.3*go;
        float wave=run>0.&&r>1.?gauss(front/gap)*(1.-ramp(.9,1.,q)):0.;
        // Dawn on the disc.
        float day=ramp(.2,.47,q);
        vec2 s=rot(.5*(twist.x+twist.y)+.7*hand)*o;
        float shade=cos(pi*day)*sqrt(max(0.,1.-s.y*s.y));
        float inside=1.-smoothstep(1.-2./(height*held.z),1.+2./(height*held.z),r);
        float line=s.x-shade;
        float dawn=ramp(-.03,.05,line)*step(1e-4,day);
        dawn=mix(dawn,1.,step(1.,day));
        float bend=1.;
        if(r<1.)bend-=bulge*(1.-r*r)*(1.-r*r);
        bend*=1.-.03*wave*sign(front)*(1.-abs(front)/(gap*3.));
        vec2 split=dir*(.022*wave+.016*bulge*r*r*r*inside);
        float isNew=mix(ramp(-.03,.03,front)*step(1e-4,go),dawn,inside);
        vec3 c=vec3(0.);
        vec2 pa=source(o*bend,ringA,formA,twist.x),pb=source(n*bend,ringB,formB,twist.y);
        vec3 ca=look(oldImage,pa,split),cb=look(newImage,pb,split);
        c=mix(ca,cb,isNew);
        // The light on the rim is the light the old subject had there.
        vec3 glow=vec3(0.);
        for(int i=0;i<3;i++){
          vec2 e=rot(float(i-1)*.12)*dir;
          glow+=was(fold(frame(source(e*1.05,ringA,formA,twist.x))));
          glow+=will(fold(frame(source(e*1.05,ringB,formB,twist.y))))*ramp(.4,.8,q);
        }
        glow/=3.;
        glow=glow/max(.35,max(glow.r,max(glow.g,glow.b)));
        glow=mix(glow,vec3(1.,.93,.82),.35);
        // It runs round from both sides of one bead until the ring closes.
        float lit=ramp(.03,.09,q)*(1.-ramp(.47,.62,q));
        float open=abs(mod(a-.7*hand+pi,tau)-pi);
        float close=pi*1.08*ramp(.03,.24,q);
        float arc=1.-smoothstep(close-.25,close,open);
        float px=2./height;
        float rim=exp(-abs(d)/(.004+px))*.95+exp(-abs(d)/.05)*.28*(1.+pulse.w);
        float bead=exp(-dot(o-vec2(cos(.7*hand),sin(.7*hand)),o-vec2(cos(.7*hand),sin(.7*hand)))*held.z*held.z*90.)
          *ramp(.02,.08,q)*(1.-ramp(.2,.42,q));
        vec3 light=glow*rim*arc*lit*.9+mix(glow,vec3(1.),.6)*bead;
        light+=glow*inside*(exp(-abs(line)*26.)*.75+exp(-abs(line)*5.)*.16)*sin(pi*day)*sqrt(max(0.,1.-.8*r*r));
        light+=glow*(exp(-abs(front)/(.012+px))*.42+.08*wave)*step(1e-4,run)*step(1.,r)*(1.-ramp(.8,.97,q))*(.8+.5*pulse.w);
        c=1.-(1.-c)*(1.-clamp(light,0.,1.));
        gl_FragColor=vec4(land(c),1.);
      }`,
      own,
    );
    const a = home.slice(),
      b = home.slice();
    let spin = 1,
      lead = 0,
      before = null;
    return ({ next, pass, target, first }) => {
      const { heroes, q, hand } = pass;
      if (first) before = null;
      if (heroes?.[0]) heroes[0].forEach((v, i) => (a[i] = v));
      if (heroes?.[1]) heroes[1].forEach((v, i) => (b[i] = v));
      // The disc keeps turning the way the old subject was turning.
      if (q <= 0) {
        if (before === null) spin = hand;
        else if (Math.abs(a[3] - before) > 1e-5) spin = Math.sign(a[3] - before);
        before = a[3];
      }
      const k = glide(clamp((q - 0.04) / 0.89));
      // Dive in until the disc nearly fills the frame. A small one is not blown
      // up so far that it blurs, and neither picture ever shrinks.
      const large = Math.max(1.06 * Math.max(a[2], b[2]), Math.min(1.12, 5 * Math.min(a[2], b[2])));
      const dive = Math.log(large / Math.sqrt(a[2] * b[2]));
      const sizeOf = (x) => a[2] ** (1 - x) * b[2] ** x * Math.exp(dive * Math.sin(Math.PI * x) ** 2);
      const r = sizeOf(k);
      // A larger disc turns slower.
      let whole = 0,
        part = 0;
      for (let i = 0; i < steps; i++) {
        const x = (i + 0.5) / steps,
          rate = Math.sin(Math.PI * x) / sizeOf(x) ** 1.2;
        whole += rate;
        part += rate * clamp(k * steps - i);
      }
      const total = 0.9 * spin;
      // The old picture keeps the pose it has when the disc is at its largest.
      const leaving = k <= 0.5 || first;
      if (leaving) lead = (total * part) / whole;
      own.twist.value.set(lead, total * (part / whole - 1));
      const bend = 0.16 * hand * Math.sin(Math.PI * k);
      const dx = b[0] - a[0],
        dy = b[1] - a[1];
      // It passes near the middle of the frame where it is largest.
      const mid = 1 - 0.8 * Math.sin(Math.PI * k) ** 2;
      own.disc.value.set((a[0] + k * dx - bend * dy) * mid, (a[1] + k * dy + bend * dx) * mid, r);
      const form = [4, 5, 6].map((i) => mix(a[i], b[i], k));
      const scale = 1 / Math.sqrt(form[0] * form[1] - form[2] ** 2);
      own.form.value.fromArray(form).multiplyScalar(scale);
      if (leaving) {
        own.held.value.copy(own.disc.value);
        own.formO.value.copy(own.form.value);
      }
      // How far the front has to run to pass the last corner.
      const short = Math.min(next.width, next.height),
        { x, y, z } = own.held.value,
        thin = scale * (form[0] + form[1] - Math.hypot(form[0] - form[1], 2 * form[2]));
      own.cover.value =
        (2.3 / thin) * Math.hypot(next.width / short + Math.abs(x), next.height / short + Math.abs(y)) - z;
      own.ringA.value.fromArray(a);
      own.ringB.value.fromArray(b);
      own.formA.value.fromArray(a, 4);
      own.formB.value.fromArray(b, 4);
      own.bulge.value = 0.12 * Math.sin(Math.PI * clamp((q - 0.08) / 0.4)) ** 2;
      draw(target);
    };
  },
};
