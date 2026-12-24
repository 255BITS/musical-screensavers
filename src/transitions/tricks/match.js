// A total eclipse, and then the astronomers' "diamond ring" is one. The Moon,
// lit by the old scene, slides over its subject until the whole world lies in the
// dark under a corona of its own colors. One bead of light runs round the rim,
// comes to rest on top and is a diamond; the rim is a band of gold. The Moon goes
// on its way, and the day that comes back behind it is that of the next world.
// The ring turns once, its stone throws fans of color over the night, and we go
// through it.
import { clamp, mix, smooth } from '../../random.js';
import { band, facets, gem, stone } from './jewel.js';
import { moonEdge, moonMap, moonSize } from './moon.js';
import { album, albumGLSL, beats, beatsGLSL } from './parts.js';
import { stage } from './studio.js';

const home = [0, 0, 0.5, 0, 1, 1, 0];
const glide = (x) => x * x * x * (x * (6 * x - 15) + 10);
const eye = 3.4;
const sides = facets().length;

export const match = {
  name: 'match',
  proxy: 'wormhole',
  seconds: 6.4,
  linger: [[0.75, 0.08, 0.8]],
  heroes: true,
  // The moon must have something to cover, and the ring something to frame.
  suits(a, b, heroes) {
    const [from, to] = heroes;
    const fair = (r) => smooth(0.12, 0.3, r) * (1 - 0.4 * smooth(0.8, 1.3, r));
    return 0.3 + 0.32 * fair(from[2]) + 0.26 * fair(to[2]) + 0.1 * Math.abs(a[3] - b[3]);
  },
  make(kit) {
    const { T, renderer } = kit;
    const pages = album(kit);
    const pulse = beats();
    const deep = stage(kit);
    const moon = moonMap(kit);
    const own = {
      ...pages.uniforms,
      ...pulse.uniforms,
      moon: { value: new T.Vector3(9, 9, 0.5) },
      ring: { value: new T.Vector3(0, 0, 0.5) },
      facing: { value: new T.Matrix3() },
      seat: { value: new T.Vector2() },
      sun: { value: new T.Vector3(0, 0, 0.5) },
      far: { value: 1 },
      closer: { value: 1 },
      dusk: { value: 0 },
      total: { value: 0 },
      gone: { value: 0 },
      dawn: { value: 0 },
      form: { value: 0 },
      heat: { value: 0 },
      cut: { value: 0 },
      bead: { value: new T.Vector3() },
      fire: { value: 0 },
      facet: { value: facets().map((f) => new T.Vector4(...f)) },
      ground: moon.map,
      soft: { value: 0 },
      spin: { value: 0 },
      map: { value: null },
    };
    const shared = `${albumGLSL}${beatsGLSL}
      uniform vec3 moon,ring;       // x, y, radius on the screen
      uniform mat3 facing;          // how the ring is turned
      uniform vec3 sun;             // the old subject, which the moon covers
      uniform vec2 seat;            // what lies in the middle of the ring
      uniform float far,closer;     // the scale of the new world, and of the old one behind
      uniform float dusk,total;     // the light of the old world, the corona
      uniform float gone,dawn;      // how far the moon has sunk back, the light beyond the ring
      uniform float form,heat,cut;  // the band, its glow, the size of the stone
      uniform vec3 bead;            // the diamond: where it is, and how strong its light
      uniform float fire;           // the colors it throws over the old world
      vec2 fold(vec2 uv){return 1.-abs(1.-mod(uv,2.));}
      const float eye=${eye.toFixed(2)};
      // What the polished things mirror. z points to us. Behind us is a dark
      // room with a few lamps; ahead are the two worlds.
      vec3 worlds(vec3 d,float lod){
        vec2 uv=fold(frame(ring.xy*.5+d.xy*vec2(1.25,.95)));
        float side=ramp(-.25,.25,d.x*hand+.5*d.y);
        return mix(wasSoft(uv,lod),willSoft(uv,lod)*(.3+.7*dawn),side);
      }`;
    const sky = kit.pass(
      `${shared}
      uniform sampler2D ground;     // the Moon: height, and how bright its ground is
      uniform float soft,spin;      // how blurred the old world lies behind the ring, its turn
      vec3 behind(vec2 x){
        vec2 uv=fold(frame(ring.xy+(x-ring.xy)/closer));
        if(soft<=0.)return was(uv);
        vec3 c=.28*wasSoft(uv,3.);
        for(int i=0;i<6;i++){
          float a=float(i)*tau/6.+.4;
          c+=.12*wasSoft(fold(uv+.011*vec2(cos(a),sin(a))/aspect),3.);
        }
        return mix(was(uv),c,soft);
      }
      // The stone parts the light into fans of color, which sweep over the night
      // behind it as the ring turns.
      vec3 fans(vec2 x){
        vec2 k=x-bead.xy;
        float l=length(k),a=atan(k.y,k.x);
        vec3 c=vec3(0.);
        for(int i=0;i<7;i++){
          float h=hash21(vec2(float(i),salt)),way=float(i)*tau/7.+.6*h+spin*(i%2==0?.55:-.4);
          float u=(mod(a-way+pi,tau)-pi)/(.1+.1*h);
          if(abs(u)>2.4)continue;
          vec3 hue=vec3(gauss((u+.5)*1.35),.85*gauss((u-.05)*1.5),gauss((u-.65)*1.4));
          c+=hue*(.55+.45*hash21(vec2(float(i),salt+5.)))*(.8+.4*(noise(vec2(u*9.,h*50.))-.5));
        }
        return c*ramp(.05,.3,l)*exp(-.75*l)*(1.+.7*pulse.w);
      }
      vec3 beyond(vec2 x){
        vec2 uv=fold(frame(seat+(x-ring.xy)/far));
        return far>.999?will(uv):willAt(uv,log2(1024./(height*aspect.x*far)));
      }
      // The light of a sun without its glare: rays as fine as hair, from the
      // colors that the old subject has along its edge.
      vec3 corona(vec2 e,float r){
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
        for(int j=0;j<4;j++)glow*=1.+.8*ramp(0.,.25,beats[j])*exp(-2.*beats[j])*gauss((d-.9*beats[j])*5.);
        // Flames stand on the rim where the sun boils.
        float flame=ramp(.62,.8,noise(e*7.+salt*2.))*exp(-pow(d/(.035+.05*hair),2.));
        return pearl*glow+vec3(1.,.22,.3)*flame*.8;
      }
      vec3 moonlit(vec2 m){
        float z=sqrt(max(0.,1.-dot(m,m)));
        vec2 at=rot(.35*sin(salt))*m,uv=.5+.5*${moonEdge}*at;
        float lod=max(0.,log2(${moonSize}./(height*moon.z)));
        float e=exp2(lod)/${moonSize}.;
        vec4 here=textureLod(ground,uv,lod);
        vec2 slope=vec2(textureLod(ground,uv+vec2(e,0.),lod).r-textureLod(ground,uv-vec2(e,0.),lod).r,
          textureLod(ground,uv+vec2(0.,e),lod).r-textureLod(ground,uv-vec2(0.,e),lod).r)/(4.*e/${moonEdge});
        vec3 up=vec3(m,z),g=vec3(transpose(rot(.35*sin(salt)))*slope,0.);
        vec3 n=normalize(up-1.25*(g-dot(g,up)*up));
        // The old subject is the sun. The closer it is, the farther behind the
        // Moon, until only a sickle is left of the day there.
        vec2 to=sun.xy-moon.xy;
        float apart=length(to)/(moon.z+sun.z);
        vec3 glare=wasSoft(fold(frame(sun.xy)),6.5);
        for(int i=0;i<4;i++)glare+=wasSoft(fold(frame(sun.xy+rot(float(i)*pi*.5+.5)*vec2(sun.z,0.))),6.);
        glare/=max(.5,max(glare.r,max(glare.g,glare.b)));
        float down=mix(-.93,.12,ramp(.25,1.7,apart));
        vec3 L=vec3(to/max(length(to),1e-3)*sqrt(1.-down*down),down);
        float day=max(dot(n,L),0.),plain=max(dot(up,L),0.);
        day=1.7*day/(day+z+.12)*ramp(0.,.1,plain+.03);
        vec3 c=mix(vec3(1.,.96,.9),glare,.55)*day*(1.-ramp(0.,.5,total));
        // The night side has the light of the world we stand on.
        c+=mix(vec3(.12,.15,.21),wasSoft(vec2(.5),8.)*.35,.35)*(.35+.65*z)*(.75+.5*dot(n,vec3(-.4*hand,.5,.76)))*(1.-.62*total);
        // As it leaves, the next day breaks behind its edge.
        vec3 other=willSoft(fold(frame(seat+(ring.xy-moon.xy)*.4)),6.5);
        c+=other*ramp(0.,.15,gone)*(.25*pow(1.-z,2.)+1.1*pow(1.-z,1.5)*ramp(-.3,.9,dot(m,normalize(ring.xy-moon.xy+1e-4))));
        return c*here.g*1.25;
      }
      void main(){
        vec2 x=plane(st),n=(x-moon.xy)/moon.z;
        float r=length(n),px=2./(height*moon.z);
        vec3 c=behind(x);
        // Its shadow comes with it, wide and soft, and the old world falls into
        // the night, blue first, until the stars come out.
        float shade=max(dusk,(1.-total)*(1.-ramp(0.,.1,form))*.8*(1.-smoothstep(.6,3.4,r)));
        vec3 night=vec3(luma(c))*vec3(.1,.22,.75)*.16+c*sqrt(c)*.36;
        c=mix(c,night*(1.-.72*total)*(1.-.25*soft),shade);
        vec2 cell=floor(x*26.),at=fract(x*26.)-.5;
        float star=ramp(.93,1.,hash21(cell+salt))*gauss(length(at-.6*(vec2(hash21(cell+3.),hash21(cell+9.))-.5))*(16.-6.*hash21(cell+5.)));
        c+=star*total*vec3(.8,.9,1.)*(.7+.3*sin(age*5.+40.*hash21(cell)));
        if(fire>0.)c+=(1.-c)*fans(x)*fire*.62;
        // Until there is a ring, the corona goes with the Moon.
        vec2 f=(x-(form>0.?ring.xy:moon.xy))/ring.z;
        float away=length(f);
        if(total>0.&&away<5.)c=1.-(1.-c)*(1.-clamp(corona(f/max(away,1e-5),away)*total*smoothstep(.97,1.,away),0.,1.));
        // The opening of the ring, wherever it is turned.
        vec3 E=vec3(0.,0.,eye),d=vec3(x,-eye),N=facing[2],C=vec3(ring.xy,0.);
        float slant=dot(d,N);
        slant=abs(slant)<1e-4?1e-4:slant;
        float t=dot(C-E,N)/slant;
        float inside=t>0.?1.-smoothstep(1.04,1.05,length(E+d*t-C)/ring.z):0.;
        float disc=1.-smoothstep(1.-px,1.+px,r);
        if(form>0.&&inside>0.){
          vec3 b=beyond(x);
          b=mix(b*b*.35,b,dawn);
          if(disc>0.)b=mix(b,moonlit(n),disc);
          c=mix(c,b,inside);
        }else if(form<=0.&&disc>0.)c=mix(c,moonlit(n),disc);
        // The rim is hot where the light is about to break.
        c+=(1.-c)*exp(-abs(away-1.)*ring.z/.0035)*total*.4*(1.-form)*smoothstep(1.-px,1.,r)*vec3(1.,.95,.88);
        gl_FragColor=vec4(c,1.);
      }`,
      own,
    );
    const put = `varying vec3 at,out_,mine;
      varying float part;
      uniform vec3 ring;uniform mat3 facing;uniform float form,cut;
      void place(vec3 v,vec3 n){
        at=vec3(ring.xy,0.)+ring.z*(facing*v);out_=facing*n;
        float w=${eye.toFixed(2)}-at.z;
        gl_Position=vec4(at.xy*${eye.toFixed(2)}/aspect,1.0084*w-.1004,w);
      }`;
    const metal = kit.mesh(
      band(T),
      `${put}
      attribute float late;
      void main(){
        vec3 v=position;
        if(late<.5){
          // The band swells out of the thin line of the eclipse.
          float l=length(v.xy);
          v.xy*=(1.+(l-1.)*(.12+.88*form))/l;v.z*=form;
        }else{vec3 foot=vec3(0.,1.08,0.);v=foot+(v-foot)*cut;}
        mine=v;part=late;
        place(v,normal);
      }`,
      `${shared}
      varying vec3 at,out_,mine;varying float part;
      void main(){
        vec3 v=normalize(vec3(0.,0.,eye)-at),n=normalize(out_);
        if(dot(n,v)<0.)n=-n;
        vec3 d=reflect(-v,n);
        float inner=part<.5?ramp(.35,.9,-dot(normalize(mine.xy),(transpose(facing)*n).xy)):0.;
        vec3 seen=mix(worlds(d,4.5),willSoft(fold(frame(seat+d.xy*.6)),4.5)*(.2+.8*dawn),inner);
        // Two long lamps and a floor of dark make it read as metal.
        float lamp=gauss((d.y-.55+.25*d.x*hand)*6.)*ramp(-.3,.5,d.z)+.7*gauss((d.x*hand+.72)*7.)*ramp(-.6,.2,d.z);
        float dark=ramp(-.95,.15,d.y);
        float f=pow(1.-max(dot(n,v),0.),5.);
        vec3 gold=mix(vec3(1.,.66,.27),vec3(1.,.93,.78),f);
        vec3 c=gold*(seen*1.15*(.35+.65*dark)+.05+.16*dark+1.5*lamp);
        for(int i=0;i<4;i++)c+=gold*.7*ramp(0.,.2,beats[i])*exp(-3.*beats[i])*gauss((abs(atan(mine.x,mine.y))-4.5*beats[i])*2.4);
        c/=1.+.3*luma(c);
        c=mix(c,mix(vec3(1.,.42,.1),vec3(1.,.95,.84),pow(abs(dot(n,v)),1.5)),heat);
        gl_FragColor=vec4(c,1.);
      }`,
      own,
      { depth: true },
    );
    const crystal = kit.mesh(
      gem(T),
      `${put}
      varying vec3 face;
      void main(){
        mine=position;face=normal;part=2.;
        place(vec3(0.,1.08,0.)+(vec3(0.,${stone.y},0.)+position*${stone.size}-vec3(0.,1.08,0.))*cut,normal);
      }`,
      `${shared}
      uniform vec4 facet[${sides}];
      varying vec3 at,out_,mine,face;varying float part;
      vec3 lamps(vec3 d,float w){
        const vec3 a=vec3(-.45,.72,.53),b=vec3(.68,.25,.69),e=vec3(.1,-.52,.85),g=vec3(-.75,-.1,-.65);
        return vec3(pow(max(dot(d,a),0.),w)+pow(max(dot(d,b),0.),w)+pow(max(dot(d,e),0.),w)+pow(max(dot(d,g),0.),w));
      }
      // White light parts into its colors on the way out.
      vec3 light(vec3 d){
        vec3 s=vec3(lamps(normalize(d+vec3(.05,.03,0.)),70.).r,lamps(d,70.).g,lamps(normalize(d-vec3(.05,.03,0.)),70.).b);
        vec3 w=worlds(d,3.5);
        return w*w*1.5+w*.4+vec3(.13,.15,.19)*ramp(-.4,.7,d.y)+s*2.8;
      }
      void main(){
        vec3 v=normalize(vec3(0.,0.,eye)-at),n=normalize(out_);
        if(dot(n,v)<=0.)discard;
        mat3 back=transpose(facing);
        float f=.17+.83*pow(1.-dot(n,v),5.);
        vec3 c=light(reflect(-v,n))*f;
        vec3 p=mine,d=refract(back*-v,normalize(face),1./2.42);
        float left=1.-f;
        for(int i=0;i<4;i++){
          float t=9.;vec3 wall=vec3(0.,1.,0.);
          for(int j=0;j<${sides};j++){
            float k=dot(facet[j].xyz,d);
            if(k>1e-4){float s=(facet[j].w-dot(facet[j].xyz,p))/k;if(s<t){t=max(s,0.);wall=facet[j].xyz;}}
          }
          p+=d*t;
          vec3 o=refract(d,-wall,2.42);
          if(dot(o,o)>.5){c+=light(facing*o)*left*.8;left*=.2;}
          d=reflect(d,wall);
        }
        c+=light(facing*d)*left*.5;
        c/=1.+.25*luma(c);
        gl_FragColor=vec4(c,1.);
      }`,
      own,
      { depth: true },
    );
    const finish = kit.pass(
      `${shared}
      uniform sampler2D map;
      void main(){
        vec3 c=textureLod(map,st,0.).rgb;
        vec2 k=plane(st)-bead.xy;
        float l=length(k),t=atan(k.y,k.x)+.12*sin(age*.8);
        if(bead.z>0.){
          float needles=pow(abs(cos(2.*t)),110.)*exp(-l*3.4)+.5*pow(abs(cos(2.*t+.7854)),160.)*exp(-l*6.5);
          float hot=2.*exp(-l*l*520.)+.9*exp(-l*11.)+.2*exp(-l*3.)+1.2*needles;
          vec3 flare=mix(vec3(1.,.82,.6),vec3(1.),exp(-l*9.))*hot*bead.z*(1.+.25*pulse.w);
          c=1.-(1.-c)*exp(-1.3*flare);
        }
        gl_FragColor=vec4(land(c),1.);
      }`,
      own,
    );
    const m = new T.Matrix4(),
      step = new T.Matrix4(),
      top = new T.Vector3();
    let a, b, last, lit;
    return ({ prev, next, pass, target, first }) => {
      const { heroes, q, hand, age } = pass;
      if (first) {
        a = [...(heroes?.[0] ?? home)];
        b = [...(heroes?.[1] ?? home)];
        last = age;
        lit = 0;
      }
      // Subjects breathe and jump about: follow them gently.
      const dt = clamp(age - last, 0, 0.1),
        k = 1 - Math.exp(-7 * dt);
      last = age;
      heroes?.[0]?.forEach((v, i) => (a[i] += k * (v - a[i])));
      heroes?.[1]?.forEach((v, i) => (b[i] += k * (v - b[i])));
      const { x: ax, y: ay } = kit.u.aspect.value;
      const during = (from, to) => glide(clamp((q - from) / (to - from)));
      const [sx, sy] = [clamp(a[0], -0.75 * ax, 0.75 * ax), clamp(a[1], -0.4 * ay, 0.4 * ay)];
      // A speck of a subject is not worth leaving the middle of the next world for.
      const worth = smooth(0.12, 0.24, b[2]);
      const seat = [worth * clamp(b[0], -0.45 * ax, 0.45 * ax), worth * clamp(b[1], -0.3 * ay, 0.3 * ay)];

      // First the ring is the edge of the moon. Then it comes to the middle, low
      // enough for the stone to stand clear of the frame, and at last over us.
      const still = clamp(a[2] * 1.05, 0.42, 0.62),
        held = 0.54;
      const huge = 1.3 * Math.hypot(ax + Math.abs(seat[0]), ay + Math.abs(seat[1]));
      const show = during(0.29, 0.44),
        grow = during(0.6, 0.94);
      const radius = Math.exp(mix(mix(Math.log(still), Math.log(held), show), Math.log(huge), grow));
      const settle = smooth(held, 1.3, radius);
      const x = mix(mix(sx, 0.25 * sx, show), seat[0], settle),
        y = mix(mix(sy, -0.2, show), seat[1], settle);
      own.ring.value.set(x, y, radius);
      own.sun.value.set(a[0], a[1], a[2]);
      own.seat.value.fromArray(seat);
      const round = during(0.4, 0.83);
      const turn = hand * (pass.calm ? 0.45 * Math.sin(Math.PI * round) : Math.PI * round);
      const lean = 0.3 * during(0.4, 0.55) * (1 - during(0.66, 0.86));
      m.makeRotationX(lean).multiply(step.makeRotationY(turn));
      own.facing.value.setFromMatrix4(m);

      // The moon comes from beyond the corner and arrives slowly. Later it falls
      // away behind the ring, towards the subject of the next world.
      const near = 1 - (1 - clamp((q - 0.004) / 0.235)) ** 1.8;
      const angle = 0.42 * pass.controls[0];
      const from = [-hand * Math.cos(angle), Math.sin(angle) + 0.35];
      const off = (ax + 1.2 * still + Math.abs(sx)) * (1 - near);
      const gone = smooth(0.36, 0.53, q);
      const room = 0.97 * Math.min(ay - Math.abs(seat[1]), ax - Math.abs(seat[0]));
      const frame = Math.min(room, Math.max(0.74, b[2] * 1.6));
      const far = q >= 0.93 ? 1 : (1 + (frame / radius) ** 12) ** (-1 / 12);
      // It never stops: it goes on out of the ring at the far side.
      const past = 2.15 * radius * gone;
      own.moon.value.set(gone < 1 ? x + from[0] * (off - past) : 9, y + from[1] * (off - past), radius);
      own.gone.value = gone;
      own.dawn.value = smooth(0.36, 0.5, q);
      own.far.value = far;
      own.closer.value = (huge / held) ** (0.6 * grow);

      const covered = 1 - smooth(0.05, 1, off / (a[2] + still));
      // A small sun is covered in no time, but the dusk takes its time all the same.
      own.dusk.value = 0.45 * covered ** 2.2 + 0.55 * smooth(0.03, 0.2, q);
      // The last sliver goes within a few frames. The corona takes half a second to come out.
      lit = Math.min(smooth(0.93, 1, covered), lit + 2 * dt);
      own.total.value = smooth(0, 1, lit) * (1 - smooth(0.4, 0.56, q));
      own.soft.value = smooth(0.3, 0.46, q);
      own.spin.value = turn;
      own.form.value = smooth(0.285, 0.375, q);
      own.heat.value = 1 - smooth(0.33, 0.43, q);
      // The stone grows a little too large and settles.
      const grown = clamp((q - 0.335) / 0.075);
      own.cut.value = Math.max(1e-3, 1 - (1 - grown) ** 3 * Math.cos(7 * grown));

      // The bead lights up where the last of the sun is covered, runs round the
      // rim and stops on top.
      const start = Math.atan2(-from[1], -from[0]);
      const run =
        start + hand * (((Math.PI / 2 - start) * hand + 4 * Math.PI) % (2 * Math.PI)) * during(0.215, 0.35);
      const up = Math.sin(run) > 0.999 ? 1 : 0;
      const seated = up * smooth(0.33, 0.39, q);
      top.set(0, 1 + seated * (stone.y + 0.05 - 1), 0).applyMatrix4(m);
      const [bx, by, bz] = seated > 0 ? [top.x, top.y, top.z] : [Math.cos(run), Math.sin(run), 0];
      const eased = eye / Math.max(0.2, eye - bz * radius);
      const strength =
        smooth(0.19, 0.235, q) *
        (1 - 0.8 * smooth(0.39, 0.5, q)) *
        (1 - smooth(0.74, 0.84, q)) *
        (1 + 1.4 * Math.sin(Math.PI * clamp((q - 0.33) / 0.1)));
      own.bead.value.set(
        (x + from[0] * off + bx * radius) * eased,
        (y + from[1] * off + by * radius) * eased,
        strength,
      );
      own.fire.value = smooth(0.39, 0.5, q) * (1 - smooth(0.78, 0.92, q));

      pages.update(prev, next);
      moon.draw();
      pulse.listen(pass, first);
      const solid = deep.open(next);
      renderer.autoClear = true;
      sky(solid);
      renderer.autoClear = false;
      if (own.form.value > 0 && q < 0.96) metal(solid);
      if (grown > 0 && q < 0.96) crystal(solid);
      own.map.value = solid.texture;
      finish(target);
    };
  },
};
