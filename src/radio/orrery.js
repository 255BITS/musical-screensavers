import * as T from 'three';
import { noCull, shader, uniform } from '../world.js';
import { TAU, mix, random } from '../random.js';
import { gradual } from '../gradual.js';
import { additive, backdrop, stageGLSL, studio } from './stage.js';
import { omens } from './dream.js';
import { high, orbits, rim, sizes, works } from './orrery-works.js';
import { heavensGLSL, lightGLSL, nightGLSL, planetGLSL } from './orrery-light.js';
import { lands, landsGLSL, soilGLSL, village } from './orrery-lands.js';
import { Voyage } from './orrery-voyage.js';
import { signature } from './orrery-words.js';

// A brass model of the planets stands on a small green world. That world is
// itself one of the planets of a larger machine, whose wheels fill the sky, and
// the third planet of ours carries a smaller machine still. The camera falls straight
// towards that small one, which grows into the world where it began.
const shells = 4; // the larger machine, ours, and two smaller

const code = stageGLSL + lightGLSL + heavensGLSL;

function lot(base, n) {
  const g = new T.InstancedBufferGeometry();
  g.index = base.index;
  for (const [key, value] of Object.entries(base.attributes)) g.setAttribute(key, value);
  g.instanceCount = n;
  return g;
}

function* brassworks(w) {
  const varyings = /* glsl */ `
    varying vec3 at,own,nor;
    varying vec2 kind;
    varying float grain,up_;
    varying vec3 sunk;
  `;
  w.scene.add(
    noCull(
      yield* works(shells),
      shader(
        w.uniforms,
        /* glsl */ `
        ${code}
        const float ORBIT[8]=float[8](${orbits.map((r) => r.toFixed(3))});
        const float CUP[8]=float[8](${sizes.slice(0, 8).map((r) => (high - r * 0.93).toFixed(3))});
        attribute vec4 spin;
        attribute vec2 look;
        ${varyings}
        void main(){
          vec3 p=position,n=normal;
          float folded=0.,along=position.x;
          grain=dot(position,vec3(1.7,9.1,2.3));
          int arm=int(spin.w+.5);
          bool great=gl_InstanceID==0;
          float a=great?armsFar[arm]:arms[arm];
          sunk=great?drop:vec3(0.);
          if(abs(spin.x)+abs(spin.y)>0.){
            // A wheel on a side arbor: it does not go round with the arm.
            p=spun(p-vec3(spin.x,0.,spin.y),spin.z*a)+vec3(spin.x,0.,spin.y);
            n=spun(n,spin.z*a);
          }else if(arm<8){
            // Each arm is hinged at its collar and can stand up. The third stays.
            float level=1.62-.074*float(arm),up=great?raiseFar:raise;
            // The stem under the planet draws out, and takes its cup with it.
            if(p.x>ORBIT[arm]-.12&&p.y>level+.03)
              p.y+=(great?postsFar[arm]:posts[arm])*sat((p.y-level-.03)/(CUP[arm]-level-.08));
            // Stood up, the arm itself draws out.
            if(arm!=2) p.x+=(great?reachFar[arm]:reach[arm])*sat((p.x-.35)/(ORBIT[arm]-.47));
            along=p.x;
            if(up!=0.&&arm!=2&&p.y>1.&&p.x>.3){
              vec2 hinge=vec2(.3,level);
              p.xy=hinge+turn(up)*(p.xy-hinge);
              n.xy=turn(up)*n.xy;
              folded=1.;
            }
            p=spun(p,a);n=spun(n,a);
          }
          vec4 shell=levels[gl_InstanceID];
          if(arm<8&&position.x>1.2){
            // An arm that sweeps past the eye is drawn out as thin as a hair,
            // or its shadow would cross the whole picture like a shutter.
            vec3 line=vec3(along,1.62-.074*float(arm),0.);
            if(folded>0.)line.xy=vec2(.3,line.y)+turn(great?raiseFar:raise)*(line.xy-vec2(.3,line.y));
            line=spun(line,a);
            float close_=distance(cameraPosition,shell.xyz-sunk+line*shell.w)/shell.w;
            p=mix(line,p,smoothstep(1.,5.,close_));
          }
          own=p;nor=n;kind=look;up_=folded;
          at=shell.xyz+p*shell.w;
          gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
        }
      `,
        /* glsl */ `
        ${code}
        ${varyings}
        void main(){
          vec3 v=normalize(cameraPosition-at),n=normalize(nor);
          if(dot(n,v)<0.)n=-n;
          int m=int(kind.x+.5);
          float power;
          vec3 l=lampAt(own,power),l2=normalize(dawn.xyz-own);
          // Fine lines of the lathe, and two hundred years of hands.
          float r=length(own.xz);
          float turned=n.y>.7?sin(r*520.):sin(own.y*600.);
          vec4 wear=fieldAt(neuralA,field2,8,own.xz*3.1+own.y*4.+7.*kind.y);
          float cloud=fbm3(own*5.+3.*kind.y);
          float detail=sat(1.6-120.*fwidth(r));
          vec3 m0=normalize(n+(vec3(cloud,noise3(own*9.),noise3(own*9.+5.))-.45)*.07+n.zxy*turned*.012*detail);
          float nv=sat(dot(m0,v));
          vec3 ref=reflect(-v,m0);
          float open=shadowed(own,l,length(vec3(0.,HIGH,0.)-own),-1),day=dawnAt(own,l2);
          float lit=sat(dot(m0,l)),lit2=sat(dot(m0,l2))*day;
          // Under the arms and between the wheels little light comes in.
          float inside=mix(.34,1.,smoothstep(.25,1.05,own.y))*mix(.6,1.,smoothstep(.5,1.7,r));
          if(own.y<.3||r>1.9)inside=1.;
          vec3 f0=m==1?vec3(.62,.3,.13):m==2?vec3(.56,.62,.72):mix(vec3(1.,.56,.17),vec3(1.,.69,.29),kind.y);
          float patina=smoothstep(.47,.66,cloud+.05*wear.x+(m==1?.1:-.05));
          vec3 c;
          if(m<=2||m==6){
            vec3 seen=around(ref,l2)*inside;
            float hot=pow(sat(dot(ref,l)),30.)*1.7+pow(sat(dot(ref,l)),5.)*.3;
            seen+=lampTint*hot*power*open;
            c=f0*(seen*(1.-.55*patina)+(lampTint*lit*power*open*.2+dawnTint*lit2*.13)*(.55+.45*inside)+.01);
            c+=vec3(.07,.2,.16)*patina*(.12+lit*power*open*.5+.4*lit2)*(m==2?0.:.7);
            c+=f0*pow(1.-nv,4.)*around(ref,l2)*.8;
            if(m==6&&n.y>.6){
              // The ring of the year: degrees, days, and twelve enamel fields.
              float a=atan(own.z,own.x)/tau,u=(r-${(rim - 0.3).toFixed(3)})/.3;
              float day_=abs(fract(a*144.)-.5),month=fract(a*12.);
              float w1=fwidth(a*144.)+.02;
              float ticks=smoothstep(.42-w1,.46,day_)*step(u,.34);
              float ten=smoothstep(.47-.1*w1,.49,abs(fract(a*36.)-.5))*step(u,.5);
              float line=smoothstep(.025,.012,abs(u-.52))+smoothstep(.02,.01,abs(u-.08));
              float cut=max(max(ticks,ten),line);
              c*=1.-.82*cut*sat(1.5-3.*w1);
              vec2 e=vec2(abs(month-.5),abs(u-.74));
              float plate_=smoothstep(.4,.385,e.x)*smoothstep(.17,.15,e.y);
              vec3 blue=mix(dye[0]*.4,vec3(.02,.08,.36),.55);
              // Stars in the enamel: each month has its own few.
              vec2 g=vec2(a*12.*9.,u*5.);
              vec2 cell=floor(g);
              float s=hash21(cell+3.);
              float star=step(.55,s)*bell(length((fract(g)-.5-.3*(vec2(s,fract(s*77.))-.5))*vec2(1.,1.1))*7.);
              vec3 field_=blue*(.25+1.5*lit*power*open+lit2)+around(ref,l2)*.16+vec3(1.,.8,.45)*star*(.15+lit*power*open);
              c=mix(c,field_,plate_);
            }
          }else if(m==3||m==4){
            vec3 base=m==3?mix(dye[0]*.2,vec3(.01,.04,.17),.6):vec3(.93,.85,.68);
            c=base*(lampTint*lit*power*open*1.3+dawnTint*lit2+vec3(.05,.08,.16))+around(ref,l2)*(.05+.5*pow(1.-nv,4.));
            c+=lampTint*pow(sat(dot(ref,l)),60.)*power*open;
          }else{
            // Small lamps, one for each voice.
            float note=lightBand(int(kind.y*12.+.5))+.8*beat(int(kind.y*12.+.5));
            c=mix(vec3(.5,.1,.02),vec3(1.,.72,.36),.4+.6*nv)*(.28+1.5*note);
          }
          if(cue.y>0.){
            float far=length(own.xz);
            if(m==6){
              // The ring of the year marks the date: where the line points to,
              // and for a grand moment all the way round.
              float step_=tau/cue.w,off=abs(mod(atan(own.z,own.x)-cue.z+.5*step_,step_)-.5*step_);
              float open_=clamp((cue.x-5.6)*(cue.y>1.2?.9:again>.5?.4:.07),0.,3.2);
              c+=vec3(1.,.6,.2)*min(1.,cue.y)*.7*smoothstep(open_+.04,open_-.04,off)*step(5.6,cue.x);
            }else if(m<=1&&own.y>1.05&&(up_>0.||own.y<2.1&&far>.3&&far<5.82)){
              c+=vec3(1.,.66,.28)*min(1.2,cue.y)*(.28+.5*front(far));
            }
          }
          gl_FragColor=vec4(haze(c,at-sunk),1.);
        }
      `,
        { side: T.DoubleSide, forceSinglePass: true },
      ),
    ),
  );
}

// The other planets and the moon. Balls, so that a line of them looks right
// from any side; what they are made of is worked out in the shader.
function planets(w) {
  const vary = /* glsl */ `
    varying vec3 at,own,q;
    flat varying int kind,shell_;
  `;
  w.scene.add(
    noCull(
      lot(new T.SphereGeometry(1, 72, 48), 8 * 3),
      shader(
        w.uniforms,
        /* glsl */ `
        ${code}
        ${vary}
        void main(){
          kind=gl_InstanceID%8;
          if(kind==2)kind=8;
          int s=gl_InstanceID/8;
          shell_=s;
          vec4 ball=s==0?globesFar[kind]:globes[kind];
          q=position;
          own=ball.xyz+position*ball.w;
          at=levels[s].xyz+own*levels[s].w;
          gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
        }
      `,
        /* glsl */ `
        ${code}
        ${planetGLSL}
        ${vary}
        void main(){
          vec3 n=normalize(q),v=normalize(cameraPosition-at);
          float tip=.1+.42*sin(float(kind)*2.3),turning=swift*(.1+.05*float(kind%3))+float(kind);
          vec3 e=n;
          e.xy=turn(tip)*e.xy;
          e=spun(e,turning);
          float gloss;
          vec3 base=skin(kind,e,gloss);
          float power;
          vec3 l=lampAt(own,power),l2=normalize(dawn.xyz-own);
          float day=dot(n,l),open=1.;
          for(int i=0;i<8;i++){
            if(i==kind)continue;
            vec3 d=globes[i].xyz-own;
            float along=dot(d,l);
            if(along>.05)open*=smoothstep(globes[i].w-.04,globes[i].w+.05,sqrt(max(0.,dot(d,d)-along*along)));
          }
          vec3 pole=normalize(vec3(sin(tip),cos(tip),0.));
          if(kind==5){
            // The shadow of its rings lies over the ball.
            float k=dot(globes[5].xyz-own,pole)/dot(l,pole);
            vec3 hit=own+l*k-globes[5].xyz;
            float r=length(hit)/globes[5].w;
            if(k>0.)open*=1.-.75*smoothstep(1.28,1.34,r)*smoothstep(2.2,2.12,r)*(1.-.8*bell((r-1.83)*22.));
          }
          float lit=smoothstep(-.12,1.,day)*day_(day)*open;
          vec3 h=normalize(l+v);
          float nv=sat(dot(n,v));
          vec3 c=base*(vec3(1.,.83,.62)*lit*power*1.75+dawnTint*sat(dot(n,l2))*.28+vec3(.07,.09,.14)*(.8+.5*n.y));
          c+=vec3(1.,.85,.65)*gloss*pow(sat(dot(n,h)),70.)*power*open;
          // A thin air over the edge that is in the light.
          vec3 air=kind==3?vec3(1.,.5,.3):kind==1?vec3(1.,.8,.5):kind==7||kind==6?vec3(.35,.7,1.):vec3(.8,.75,.7);
          if(kind!=0&&kind!=8)c+=air*pow(1.-nv,3.2)*(.1+.9*smoothstep(-.35,.5,day)*open)*power*.8;
          // Its own note goes round it as a ring of light.
          float note=beat(kind+2);
          c+=base*note*.25;
          // Held up in the dark they glow like lanterns.
          if(dusk>0.&&shell_==1)c+=(base*.35+vec3(1.,.66,.3)*pow(1.-nv,2.))*dusk*.8;
          // And each catches the light as it passes.
          // A planet that fills much of the view keeps its own light.
          if(cue.y>0.&&kind!=8)c+=vec3(1.,.72,.34)*.7*min(1.2,cue.y)*front(length(globes[kind].xz))*(.2+.8*pow(1.-nv,1.5))
            *smoothstep(.15,.07,globes[kind].w*levels[shell_].w/distance(cameraPosition,at));
          gl_FragColor=vec4(haze(c,shell_==0?at-drop:at),1.);
        }
      `.replace('void main(){', 'float day_(float x){return sat(x*1.6+.1);}\n        void main(){'),
      ),
    ),
  );
  // Rings: the broad ones of Saturn, a thin one for Uranus.
  w.scene.add(
    noCull(
      lot(new T.RingGeometry(0.55, 1, 160, 1).rotateX(-TAU / 4), 6),
      shader(
        w.uniforms,
        /* glsl */ `
        ${code}
        varying vec3 at,own,pole;
        varying float r;
        varying vec3 sunk;
        flat varying int which;
        void main(){
          which=gl_InstanceID%2;
          int s=gl_InstanceID/2;
          vec4 ball=s==0?globesFar[which==0?5:6]:globes[which==0?5:6];
          sunk=s==0?drop:vec3(0.);
          float tip=.1+.42*sin((which==0?5.:6.)*2.3);
          vec3 p=position*ball.w*(which==0?2.24:1.9);
          p.xy=turn(-tip)*p.xy;
          pole=vec3(sin(tip),cos(tip),0.);
          r=length(position);
          own=ball.xyz+p;
          at=levels[s].xyz+own*levels[s].w;
          gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
        }
      `,
        /* glsl */ `
        ${code}
        varying vec3 at,own,pole;
        varying float r;
        varying vec3 sunk;
        flat varying int which;
        void main(){
          float power;
          vec3 l=lampAt(own,power),v=normalize(cameraPosition-at);
          vec4 ball=globes[which==0?5:6];
          vec3 d=ball.xyz-own;
          float along=dot(d,l),gap=sqrt(max(0.,dot(d,d)-along*along));
          float open=along<0.?1.:smoothstep(ball.w*.97,ball.w*1.04,gap);
          float fine=.5*noise(vec2(r*230.,3.))+.3*noise(vec2(r*90.,1.))+.2*noise(vec2(r*520.,8.));
          float a=smoothstep(.565,.6,r)*smoothstep(1.,.985,r);
          a*=.45+.75*fine;
          a*=1.-.93*smoothstep(.02,.008,abs(r-.815));
          a*=mix(.4,1.,smoothstep(.6,.7,r));
          if(which==1)a=.75*smoothstep(.012,.004,abs(r-.95))+.3*smoothstep(.01,.004,abs(r-.84));
          float through=dot(l,pole)*dot(v,pole)>0.?1.:.55;
          vec3 base=mix(vec3(.72,.5,.28),vec3(1.,.88,.68),fine+.2*sin(r*40.));
          if(which==1)base=vec3(.7,.9,.95);
          vec3 c=base*(vec3(1.,.83,.62)*power*1.15*open*through+vec3(.03,.05,.09));
          c+=base*pow(sat(dot(-v,l)),8.)*power*open*.8;
          gl_FragColor=vec4(haze(c,at-sunk),sat(a));
        }
      `,
        { transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true },
      ),
      3,
    ),
  );
}

// The lamp in the middle, in its cage of hoops, with a wide soft light.
function suns(w) {
  w.scene.add(
    noCull(
      lot(new T.SphereGeometry(0.46, 64, 40), shells),
      shader(
        w.uniforms,
        /* glsl */ `
        ${code}
        varying vec3 at,q;
        flat varying int shell_;
        void main(){
          shell_=gl_InstanceID;
          vec4 s=levels[gl_InstanceID];
          q=position/.46;
          at=s.xyz+(position*(1.+.03*punch.x)+vec3(0.,HIGH,0.))*s.w;
          gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
        }
      `,
        /* glsl */ `
        ${code}
        varying vec3 at,q;
        flat varying int shell_;
        void main(){
          vec3 n=normalize(q),v=normalize(cameraPosition-at),e=spun(n,.12*swift);
          vec3 warp=vec3(fbm3(e*3.+.1*swift),fbm3(e*3.+4.),fbm3(e*3.+9.-.1*swift))-.5;
          float cell=fbm3(e*8.+2.4*warp),fine=fbm3(e*21.+3.*warp);
          float nv=sat(dot(n,v)),hot=smoothstep(.28,.7,.65*cell+.35*fine);
          vec3 c=mix(vec3(.95,.24,.03),vec3(1.,.66,.2),hot);
          c=mix(c,vec3(1.,.93,.7),smoothstep(.55,.95,hot)*.8);
          c*=(.8+.75*pow(nv,.7))*(1.1+.2*mass.x+.9*bell(1.3*(scope.z-float(shell_)+scope.w)));
          c+=vec3(1.,.42,.1)*pow(1.-nv,2.)*.8;
          c*=1.-.5*pause.y; // It burns low while the clock stands.
          gl_FragColor=vec4(mix(c,haze(c,shell_==0?at-drop:at),.55),1.);
        }
      `,
      ),
    ),
  );
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.instanceCount = shells;
  w.scene.add(
    noCull(
      g,
      shader(
        w.uniforms,
        /* glsl */ `
        ${code}
        varying vec2 st;
        varying float gain;
        void main(){
          vec4 s=levels[gl_InstanceID];
          st=position.xy;
          vec4 eye=viewMatrix*vec4(s.xyz+vec3(0.,HIGH,0.)*s.w,1.);
          float far=length((viewMatrix*vec4(s.xyz+vec3(0.,HIGH,0.)*s.w+(gl_InstanceID==0?-drop:vec3(0.)),1.)).xyz)/scope.x;
          gain=(1.-.6*pause.y)*(.62+.2*mass.x+1.1*bell(1.3*(scope.z-float(gl_InstanceID)+scope.w)))*exp(-pow(far/70.,2.))*smoothstep(1.2*s.w,3.4*s.w,length(eye.xyz));
          eye.xyz*=1.-.52*s.w/max(length(eye.xyz),s.w);
          eye.xy+=st*2.3*s.w;
          gl_Position=projectionMatrix*eye;
        }
      `,
        /* glsl */ `
        ${code}
        varying vec2 st;
        varying float gain;
        void main(){
          float r=length(st),a=atan(st.y,st.x);
          float ray=noise(vec2(a*9.,.3*swift))*noise(vec2(a*23.+4.,-.2*swift));
          float g=.36*exp(-6.*r)+.055*exp(-2.6*r)*(1.+2.6*ray);
          gl_FragColor=vec4(vec3(1.,.55,.19)*g*gain*smoothstep(1.,.55,r),1.);
        }
      `,
        additive,
      ),
      6,
    ),
  );
  // Hoops with the signs of an armillary sphere, turning at their own pace.
  w.scene.add(
    noCull(
      lot(new T.TorusGeometry(1, 0.021, 10, 128), 3 * 3),
      shader(
        w.uniforms,
        /* glsl */ `
        ${code}
        varying vec3 at,own,nor;
        varying vec3 sunk;
        vec3 tilt(vec3 p,int k){
          float f=float(k);
          p.z*=2.6;
          p.yz=turn(swift*(.31-.12*f)+f*1.1+.4*mass[k])*p.yz;
          return spun(p,swift*(.2+.09*f)+f*2.1);
        }
        void main(){
          int k=gl_InstanceID%3;
          vec4 s=levels[gl_InstanceID/3];
          sunk=gl_InstanceID<3?drop:vec3(0.);
          own=tilt(position,k)*(.56+.055*float(k))+vec3(0.,HIGH,0.);
          nor=tilt(normal*vec3(1.,1.,.15),k);
          at=s.xyz+own*s.w;
          gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
        }
      `,
        /* glsl */ `
        ${code}
        varying vec3 at,own,nor,sunk;
        void main(){
          vec3 n=normalize(nor),v=normalize(cameraPosition-at),l=normalize(vec3(0.,HIGH,0.)-own);
          vec3 ref=reflect(-v,n);
          vec3 c=vec3(1.,.68,.3)*(around(ref,normalize(dawn.xyz-own))+lampTint*(1.4*sat(dot(n,l))+2.*pow(sat(dot(ref,l)),8.))+.05);
          gl_FragColor=vec4(haze(c,at-sunk),1.);
        }
      `,
      ),
    ),
  );
}

// The worlds the machines stand on, with what grows and lives there.
function* worlds(w, offsets) {
  const u = w.uniforms;
  u.themes = uniform(new Int32Array(shells));
  u.tides = uniform(new T.Vector4(...offsets, 0));
  const lamplight = /* glsl */ `
    vec3 daylight(vec3 own,vec3 n,vec3 q,out float open,out float power){
      vec3 l=lampAt(own,power),l2=normalize(dawn.xyz-own);
      open=shadowed(own,l,length(vec3(0.,HIGH,0.)-own),-1);
      // The foot of the machine keeps its own lamp off the ground beside it.
      float r=length(own.xz);
      open*=1.-.7*smoothstep(2.35,1.9,r)*step(-1.,own.y);
      // Low on the ball the lamp is behind the hill.
      float over=smoothstep(-.1,.22,dot(q,l));
      float day=smoothstep(-.16,.35,dot(q,l2));
      vec3 c=lampTint*vec3(1.,1.12,1.3)*sat(dot(n,l)*.85+.15)*over*open*2.3/(1.+.09*dot(own-vec3(0.,HIGH,0.),own-vec3(0.,HIGH,0.)));
      c+=vec3(1.,.7,.42)*sat(dot(n,l2)*.9+.1)*day*1.15;
      return c+mix(vec3(.09,.1,.15),vec3(.2,.26,.4),.5+.5*n.y)*1.15;
    }
  `;
  w.scene.add(
    noCull(
      lot(new T.IcosahedronGeometry(1, 42), shells),
      shader(
        w.uniforms,
        /* glsl */ `
        ${code}
        ${landsGLSL}
        uniform int themes[4];
        varying vec3 at,own,q,nor,sunk;
        varying float h;
        flat varying int land;
        void main(){
          vec4 s=levels[gl_InstanceID];
          sunk=gl_InstanceID==0?drop:vec3(0.);
          land=themes[gl_InstanceID];
          q=normalize(position);
          vec3 a=normalize(cross(q,vec3(.31,.2,.93))),b=cross(q,a);
          const float e=.02;
          float g=ground(q,land);
          h=rise(q,land);
          vec3 p=q*(4.6+g),pa=normalize(q+a*e),pb=normalize(q+b*e);
          nor=normalize(cross(pa*(4.6+ground(pa,land))-p,pb*(4.6+ground(pb,land))-p));
          if(dot(nor,q)<0.)nor=-nor;
          own=p-vec3(0.,4.6,0.);
          at=s.xyz+own*s.w;
          gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
        }
      `,
        /* glsl */ `
        ${code}
        ${lamplight}
        ${soilGLSL}
        varying vec3 at,own,q,nor,sunk;
        varying float h;
        flat varying int land;
        void main(){
          vec3 v=normalize(cameraPosition-at),n=normalize(nor),up=normalize(q);
          float wet;
          vec3 base=soil(land,up,h,v,n,wet);
          // Flagstones round the foot of the machine.
          float r=length(own.xz);
          if(own.y>-.6&&r<2.7){
            float ring_=floor((r-1.7)*6.),a=atan(own.z,own.x)/tau*(18.+4.*ring_)+.5*mod(ring_,2.);
            float joint=min(abs(fract((r-1.7)*6.)-.5),.5)+0.;
            float edge=smoothstep(.5,.42,abs(fract((r-1.7)*6.)-.5))*smoothstep(.5,.44,abs(fract(a)-.5));
            vec3 stone=vec3(.42,.36,.3)*(.75+.5*hash21(vec2(ring_,floor(a))))*mix(.4,1.,edge)*(.8+.4*fbm3(own*30.));
            base=mix(base,stone,smoothstep(2.6,2.5,r+.1*fbm3(own*6.)));
          }
          float open,power;
          vec3 lit=daylight(own,wet>.5?up:n,up,open,power);
          vec3 c=base*lit;
          vec3 l=lampAt(own,power),l2=normalize(dawn.xyz-own);
          vec3 rough_=normalize(up+.05*wet*(vec3(noise3(up*90.+clock),noise3(up*90.-clock),noise3(up*80.+3.))-.5));
          vec3 ref=reflect(-v,rough_);
          float shine=land==1?mix(.12,.6,wet):wet;
          c+=shine*(lampTint*pow(sat(dot(ref,l)),50.)*1.2*open+vec3(1.,.72,.4)*pow(sat(dot(ref,l2)),40.)*1.4*smoothstep(-.1,.2,dot(up,l2)));
          c+=shine*around(ref,l2)*pow(1.-sat(dot(up,v)),3.)*.7;
          // Air: a thin bright skin, warm on the side of the sun.
          float rimAir=pow(1.-sat(dot(up,v)),3.);
          c+=mix(vec3(.16,.36,.85),vec3(1.,.55,.28),smoothstep(-.1,.7,dot(up,l2)))*rimAir*(.35+.9*smoothstep(-.4,.6,dot(up,l2)));
          gl_FragColor=vec4(haze(c,at-sunk),1.);
        }
      `,
      ),
    ),
  );
  yield;
  const props = [];
  for (let land = 0; land < lands; land++) {
    const place = uniform(new T.Vector4());
    const mesh = noCull(
      yield* village(land, w.seed, offsets),
      shader(
        { ...w.uniforms, shell: place },
        /* glsl */ `
        ${code}
        uniform vec4 shell;
        attribute vec3 tint;
        attribute vec2 trait;
        varying vec3 at,own,q,nor,hue;
        varying float glow;
        void main(){
          vec3 p=position;
          hue=tint;nor=normal;glow=trait.y;
          p+=trait.x*(.5*sin(1.3*clock+7.*p.x+5.*p.z)+.7*punch.x*sin(5.*p.x+3.*clock))*vec3(.5,0.,.5)*.4;
          q=normalize(position+vec3(0.,4.6,0.));
          own=p;
          at=shell.xyz+p*shell.w;
          gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
        }
      `,
        /* glsl */ `
        ${code}
        ${lamplight}
        uniform vec4 shell;
        varying vec3 at,own,q,nor,hue;
        varying float glow;
        void main(){
          vec3 n=normalize(nor),v=normalize(cameraPosition-at),up=normalize(q);
          if(dot(n,v)<0.)n=-n;
          float open,power;
          vec3 c=hue*daylight(own,n,up,open,power)*(.86+.3*noise3(own*40.));
          c+=hue*pow(1.-sat(dot(n,v)),3.)*vec3(.25,.3,.45)*.5;
          if(glow>-.5)c=hue*(.7+1.5*lightBand(int(glow+.5))+.6*beat(int(glow+.5)));
          gl_FragColor=vec4(haze(c,shell.w>5.?at-drop:at),1.);
        }
      `,
        { side: T.DoubleSide, forceSinglePass: true },
      ),
    );
    w.scene.add(mesh);
    props.push([mesh, place.value]);
    yield;
  }
  // Clouds, in rows as they are painted on old maps.
  w.scene.add(
    noCull(
      lot(new T.IcosahedronGeometry(1, 3), 3 * 60),
      shader(
        w.uniforms,
        /* glsl */ `
        ${code}
        varying vec3 at,own,q,nor,sunk;
        void main(){
          sunk=gl_InstanceID<60?drop:vec3(0.);
          int i=gl_InstanceID%60,bank=i/6,puff=i%6;
          vec4 s=levels[gl_InstanceID/60];
          float b=float(bank),k=float(puff);
          float y=-.1+.5*hash21(vec2(b,salt))-.75*mod(b,2.),a=b*2.4+.05*swift*(1.+.3*hash21(vec2(b,2.)));
          vec3 c=normalize(vec3(cos(a)*sqrt(1.-y*y),y,sin(a)*sqrt(1.-y*y)));
          vec3 side=normalize(cross(vec3(0.,1.,0.),c)),front=cross(c,side);
          float size=(.3-.055*abs(k-2.4))*(.75+.5*hash21(vec2(b,k)));
          vec3 mid=c*(5.25+.25*hash21(vec2(b,5.))+.06*size)+side*(k-2.5)*.27+front*.12*sin(k*2.+b);
          q=c;nor=position;
          own=mid+(side*position.x*1.15+c*position.y*.72+front*position.z)*size-vec3(0.,4.6,0.);
          // One soft heap, not six balls.
          nor=normalize(side*(position.x+.35*(k-2.5))+c*(position.y+.5)+front*position.z);
          at=s.xyz+own*s.w;
          gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
        }
      `,
        /* glsl */ `
        ${code}
        ${lamplight}
        varying vec3 at,own,q,nor,sunk;
        void main(){
          vec3 n=normalize(nor),v=normalize(cameraPosition-at);
          float open,power;
          vec3 c=vec3(1.,.96,.92)*daylight(own,n,normalize(q),open,power)*.95;
          vec3 l2=normalize(dawn.xyz-own);
          c+=vec3(1.,.6,.3)*pow(1.-sat(dot(n,v)),2.5)*sat(.3+dot(n,l2))*.8;
          gl_FragColor=vec4(haze(c,at-sunk),1.);
        }
      `,
      ),
    ),
  );
  return props;
}

export const orrery = gradual(function* (models, seed) {
  const w = studio(models, seed, 'orrery', { bloom: 0.085, exposure: 1 });
  w.palette([0x2f7de0, 0xff7a2a, 0xffdf99], [0x3a55d8, 0xe85a48, 0xffd08a], [0x1f9aa8, 0xff8a3a, 0xffe2a8]);
  const u = w.uniforms;
  const rng = random(seed ^ 0x0a77);
  const list = (n) => uniform(Array.from({ length: n }, () => new T.Vector4()));
  Object.assign(u, {
    levels: list(shells),
    globes: list(9),
    dawn: uniform(new T.Vector4()),
    scope: uniform(new T.Vector4(1, 0, 0, 0)),
    arms: uniform(new Float32Array(9)),
    cue: uniform(new T.Vector4()),
    again: uniform(0),
    raise: uniform(0),
    raiseFar: uniform(0),
    armsFar: uniform(new Float32Array(9)),
    globesFar: list(9),
    posts: uniform(new Float32Array(8)),
    postsFar: uniform(new Float32Array(8)),
    reach: uniform(new Float32Array(8)),
    reachFar: uniform(new Float32Array(8)),
    drop: uniform(new T.Vector3()),
    dusk: uniform(0),
  });
  const omen = omens(w, { rest: 40, first: 24, rise: 2.4, hold: 10.4, fall: 2.6, ready: () => w.time > 3 && !w.inscription?.live && !w.inscription?.due });
  const quiet = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const voyage = new Voyage(w, omen, quiet);
  backdrop(
    w,
    /* glsl */ `
    ${lightGLSL}
    ${nightGLSL}
    vec3 sky(vec3 ray,vec2 xy){return night(ray);}`,
  );
  yield;
  yield* brassworks(w);
  yield;
  planets(w);
  yield;
  suns(w);
  yield;
  const props = yield* worlds(
    w,
    Array.from({ length: 3 }, () => TAU * rng()),
  );
  yield;
  w.updates.push((_, fraction) => {
    voyage.show(fraction);
    for (let i = 0; i < shells; i++) u.themes.value[i] = voyage.landOf(i);
    props.forEach(([mesh, place], land) => {
      const i = u.themes.value.indexOf(land);
      mesh.visible = i >= 0;
      if (mesh.visible) place.copy(u.levels.value[i]);
    });
  });
  signature(w);
  w.hero = () => {
    const [x, y, z, radius] = u.globes.value[2].toArray();
    return { at: [x, y, z], radius };
  };
  return w;
});
