import * as T from 'three';
import { noCull, shader, uniform } from '../world.js';
import { TAU, mix, random } from '../random.js';
import { gradual } from '../gradual.js';
import { additive, backdrop, stageGLSL, studio } from './stage.js';
import { omens } from './dream.js';
import { high, orbits, rim, sizes, works } from './orrery-works.js';
import { heavensGLSL, lightGLSL, nightGLSL, planetGLSL } from './orrery-light.js';
import { hills, lands, landsGLSL, mantleGLSL, soilGLSL, village } from './orrery-lands.js';
import { glass, squeezeGLSL } from './orrery-glass.js';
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

// A ball of even triangles whose corners are shared, so that each is worked out once.
function ball(radius, detail) {
  const rough = new T.IcosahedronGeometry(radius, detail),
    p = rough.attributes.position,
    seen = new Map(),
    at = [],
    index = [];
  for (let i = 0; i < p.count; i++) {
    const q = [p.getX(i), p.getY(i), p.getZ(i)],
      key = q.map((x) => Math.round((x / radius) * 1e5)).join();
    if (!seen.has(key)) {
      seen.set(key, at.length / 3);
      at.push(...q);
    }
    index.push(seen.get(key));
  }
  rough.dispose();
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(at, 3));
  g.setIndex(index);
  return g;
}

function* brassworks(w, stage) {
  const varyings = /* glsl */ `
    varying vec3 at,own,nor;
    varying vec2 kind;
    varying float grain,up_,thinned;
    flat varying float whole;
  `;
  const brass = yield* works(shells);
  // The smallest machine is a few dark specks for the first third of a fall, and half of
  // what there is to draw. It comes out of the dark when there is something to see.
  w.updates.push(() => (brass.instanceCount = w.uniforms.scope.value.w < 0.3 ? shells - 1 : shells));
  stage.add(
    noCull(
      brass,
      shader(
        w.uniforms,
        /* glsl */ `
        ${code}
        const float ORBIT[8]=float[8](${orbits.map((r) => r.toFixed(3))});
        const float CUP[8]=float[8](${sizes.slice(0, 8).map((r) => (high - r * 0.93).toFixed(3))});
        attribute vec4 spin;
        attribute vec4 look;
        ${varyings}
        void main(){
          vec3 p=position,n=normal;
          float folded=0.,along=position.x;
          bool stem=false;
          grain=dot(position,vec3(1.7,9.1,2.3));
          int arm=int(spin.w+.5);
          bool great=gl_InstanceID==0;
          whole=great?1.:0.;
          vec4 shell=levels[gl_InstanceID];
          // How large a pixel is here, in the measure of this machine.
          float speck=dot(shell.xyz+vec3(0.,1.5*shell.w,0.)-cameraPosition,-vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]))
            *2./(projectionMatrix[1][1]*tall*shell.w)/(great?flung.x:1.);
          // Teeth finer than that run together into a smooth rim, and what is thin is kept
          // a pixel wide and grows dimmer instead.
          p.xz-=normalize(p.xz-spin.xy+1e-5)*look.w*smoothstep(.02,.06,speck);
          float want=.8*max(speck,0.);
          thinned=min(1.,look.z/max(want,1e-5))*(gl_InstanceID==3?smoothstep(.3,.45,scope.w):1.);
          p+=n*max(0.,want-look.z)*step(look.z,1.);
          float a=great?armsFar[arm]:arms[arm];
          if(abs(spin.x)+abs(spin.y)>0.){
            // A wheel on a side arbor: it does not go round with the arm.
            p=spun(p-vec3(spin.x,0.,spin.y),spin.z*a)+vec3(spin.x,0.,spin.y);
            n=spun(n,spin.z*a);
          }else if(arm<8){
            // Each arm is hinged at its collar and can stand up. The third stays.
            float level=1.62-.074*float(arm),up=(great?raiseFar:raise)*FAN[arm];
            // The stem under the planet draws out, and takes its cup with it.
            stem=p.x>ORBIT[arm]-.2&&p.y>level+.025;
            if(stem&&p.y>level+.03)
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
          if(arm<8&&position.x>1.2){
            // An arm that sweeps past the eye is drawn out as thin as a hair,
            // or its shadow would cross the whole picture like a shutter.
            vec3 line=vec3(along,1.62-.074*float(arm),0.);
            if(folded>0.)line.xy=vec2(.3,line.y)+turn((great?raiseFar:raise)*FAN[arm])*(line.xy-vec2(.3,line.y));
            line=spun(line,a);
            float close_=distance(cameraPosition,shell.xyz+line*shell.w)/shell.w;
            // The stem keeps its width, or the planet would hang over an empty cup.
            if(!stem)p=mix(line,p,smoothstep(1.,5.,close_));
          }
          own=p;nor=n;kind=look.xy;up_=folded;
          at=shell.xyz+p*shell.w;
          gl_Position=past(projectionMatrix*viewMatrix*vec4(at,1.),great);
        }
      `,
        /* glsl */ `
        ${code}
        ${varyings}
        void main(){
          vec3 v=normalize(cameraPosition-at),n=normalize(nor);
          if(dot(n,v)<0.)n=-n;
          int m=int(kind.x+.5);
          float power,cut=0.;
          vec3 l=lampAt(own,power),l2=normalize(dawn.xyz-own);
          // Fine lines of the lathe, and two hundred years of hands.
          float r=length(own.xz);
          float turned=n.y>.7?sin(r*520.):sin(own.y*600.),px=length(fwidth(own));
          vec4 wear=fieldAt(neuralA,field2,8,own.xz*3.1+own.y*4.+7.*kind.y);
          float cloud=mix(fbm3(own*5.+3.*kind.y),.5,smoothstep(.03,.1,px));
          float detail=sat(1.6-120.*px);
          vec3 m0=normalize(n+vec3(cloud-.45,.16*wear.y,.16*wear.z)*.07+n.zxy*turned*.012*detail);
          float nv=sat(dot(m0,v));
          vec3 ref=reflect(-v,m0);
          float open=shadowed(own,l,length(vec3(0.,HIGH,0.)-own),-1),day=dawnAt(own,l2);
          float lit=sat(dot(m0,l)),lit2=sat(dot(m0,l2))*day;
          // Under the arms and between the wheels little light comes in.
          float inside=mix(.34,1.,smoothstep(.25,1.05,own.y))*mix(.6,1.,smoothstep(.5,1.7,r));
          if(own.y<.3||r>1.9)inside=1.;
          vec3 f0=m==1?vec3(.4,.17,.075):m==2?vec3(.56,.62,.72):mix(vec3(.7,.36,.12),vec3(.82,.52,.22),kind.y);
          float patina=smoothstep(.42,.64,cloud+.06*wear.x+(m==1?.1:-.03));
          // Soot settles where no hand has polished.
          float soot=mix(smoothstep(.75,.2,noise3(own*vec3(3.3,8.,3.3)+9.)),.45,smoothstep(.04,.12,px));
          vec3 c;
          if(m<=2||m==6){
            vec3 seen=around(ref,l2)*inside;
            float hot=pow(sat(dot(ref,l)),30.)*1.7+pow(sat(dot(ref,l)),5.)*.3;
            seen+=lampTint*hot*power*open;
            c=f0*(seen*(1.-.55*patina)+(lampTint*lit*power*open*.2+dawnTint*lit2*.13)*(.55+.45*inside)+.01);
            c*=1.-.6*soot;
            c+=vec3(.035,.1,.08)*patina*(.12+lit*power*open*.5+.4*lit2)*(m==2?0.:.7);
            c+=f0*pow(1.-nv,4.)*around(ref,l2)*.8;
            if(m==6&&n.y>.6){
              // The ring of the year: degrees, days, and twelve enamel fields.
              float a=atan(own.z,own.x)/tau,u=(r-${(rim - 0.3).toFixed(3)})/.3;
              float day_=abs(fract(a*144.)-.5),month=fract(a*12.);
              float w1=fwidth(a*144.)+.02;
              float ticks=smoothstep(.42-w1,.46,day_)*step(u,.34);
              float ten=smoothstep(.47-.1*w1,.49,abs(fract(a*36.)-.5))*step(u,.5);
              float line=smoothstep(.025,.012,abs(u-.52))+smoothstep(.02,.01,abs(u-.08));
              cut=max(max(ticks,ten)*sat(1.5-3.*w1),line)*smoothstep(.2,.08,length(vec2(dFdx(u),dFdy(u))));
              c*=1.-.82*cut;
              vec2 e=vec2(abs(month-.5),abs(u-.74));
              float plate_=smoothstep(.4,.385,e.x)*smoothstep(.17,.15,e.y);
              vec3 blue=mix(dye[0]*.12,vec3(.008,.02,.1),.6);
              // Stars in the enamel: each month has its own few.
              vec2 g=vec2(a*12.*9.,u*5.);
              vec2 cell=floor(g);
              float s=hash21(cell+3.);
              float star=step(.55,s)*bell(length((fract(g)-.5-.3*(vec2(s,fract(s*77.))-.5))*vec2(1.,1.1))*7.);
              vec3 field_=blue*(.25+1.5*lit*power*open+lit2)+around(ref,l2)*.16+vec3(1.,.8,.45)*star*(.15+lit*power*open);
              // A few pixels wide, the band has no room for months: it is all one dark bronze.
              float narrow=smoothstep(.09,.24,length(vec2(dFdx(u),dFdy(u))));
              c=mix(mix(c,field_,plate_),mix(c,field_,.4),narrow);
              cut*=1.-narrow;
            }
          }else if(m==3||m==4){
            vec3 base=m==3?mix(dye[0]*.07,vec3(.006,.015,.06),.6):vec3(.42,.34,.22);
            c=base*(lampTint*lit*power*open*1.3+dawnTint*lit2+vec3(.05,.08,.16))+around(ref,l2)*(.05+.5*pow(1.-nv,4.));
            c+=lampTint*pow(sat(dot(ref,l)),60.)*power*open;
          }else{
            // Small lamps, one for each voice.
            float note=lightBand(int(kind.y*12.+.5))+.8*beat(int(kind.y*12.+.5));
            c=mix(vec3(.5,.07,.01),vec3(1.,.55,.2),.4+.6*nv)*(.18+1.3*note);
          }
          c*=thinned;
          if(cue.y>0.){
            float far=length(own.xz);
            if(m==6){
              // The ring of the year marks the date: where the line points to,
              // and for a grand moment all the way round.
              float step_=tau/cue.w,off=abs(mod(atan(own.z,own.x)-cue.z+.5*step_,step_)-.5*step_);
              float open_=clamp((cue.x-5.6)*(cue.y>1.2?.9:again>.5?.4:.07),0.,3.2);
              c+=vec3(1.,.46,.11)*min(1.,cue.y)*(.5-.42*cut)*(1.25-.8*patina)*(.75+.5*sat(n.y))*smoothstep(open_+.04,open_-.04,off)*step(5.6,cue.x);
            }else if(m<=1&&own.y>1.05&&(up_>0.||own.y<2.1&&far>.3&&far<5.82)){
              c+=vec3(1.,.66,.28)*min(1.2,cue.y)*(.28+.5*front(far));
            }
          }
          gl_FragColor=squeezed(haze(c,at,whole));
        }
      `,
        { side: T.DoubleSide, forceSinglePass: true },
      ),
    ),
  );
}

// The other planets and the moon. Balls, so that a line of them looks right
// from any side; what they are made of is worked out in the shader.
function planets(w, stage) {
  const vary = /* glsl */ `
    varying vec3 at,own,q;
    flat varying int kind,shell_;
  `;
  stage.add(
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
          gl_Position=past(projectionMatrix*viewMatrix*vec4(at,1.),s==0);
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
          vec3 c=base*(vec3(1.,.8,.56)*lit*power*2.1+dawnTint*sat(dot(n,l2))*.3+vec3(.035,.045,.08)*(.8+.5*n.y));
          c+=vec3(1.,.85,.65)*gloss*pow(sat(dot(n,h)),70.)*power*open;
          // A thin air over the edge that is in the light.
          vec3 air=kind==3?vec3(1.,.5,.3):kind==1?vec3(1.,.8,.5):kind==7||kind==6?vec3(.35,.7,1.):vec3(.8,.75,.7);
          if(kind!=0&&kind!=8)c+=air*pow(1.-nv,3.2)*(.04+.6*smoothstep(-.35,.5,day)*open)*power*.6;
          // Its own note goes round it as a ring of light.
          float note=beat(kind+2);
          c+=base*note*.25;
          // Held up in the dark they glow like lanterns.
          if(dusk>0.&&shell_==1)c+=(base*.5+vec3(1.,.5,.2)*pow(1.-nv,3.)*.5)*dusk*.8;
          // And each catches the light as it passes.
          // A planet that fills much of the view keeps its own light.
          if(cue.y>0.&&kind!=8)c+=vec3(1.,.72,.34)*.7*min(1.2,cue.y)*front(length(globes[kind].xz))*(.2+.8*pow(1.-nv,1.5))
            *smoothstep(.15,.07,globes[kind].w*levels[shell_].w/distance(cameraPosition,at));
          gl_FragColor=squeezed(haze(c,at,shell_==0?1.:0.));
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
        flat varying int which;
        flat varying float whole;
        void main(){
          which=gl_InstanceID%2;
          int s=gl_InstanceID/2;
          vec4 ball=s==0?globesFar[which==0?5:6]:globes[which==0?5:6];
          float tip=.1+.42*sin((which==0?5.:6.)*2.3);
          vec3 p=position*ball.w*(which==0?2.24:1.9);
          p.xy=turn(-tip)*p.xy;
          pole=vec3(sin(tip),cos(tip),0.);
          r=length(position);
          own=ball.xyz+p;
          whole=s==0?1.:0.;
          at=levels[s].xyz+own*levels[s].w;
          gl_Position=past(projectionMatrix*viewMatrix*vec4(at,1.),s==0);
        }
      `,
        /* glsl */ `
        ${code}
        varying vec3 at,own,pole;
        varying float r;
        flat varying int which;
        flat varying float whole;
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
          gl_FragColor=vec4(haze(c,at,whole),sat(a));
        }
      `,
        { transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true },
      ),
      3,
    ),
  );
}

// The lamp in the middle, in its cage of hoops, with a wide soft light.
function suns(w, stage) {
  stage.add(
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
          gl_Position=past(projectionMatrix*viewMatrix*vec4(at,1.),gl_InstanceID==0);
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
          gl_FragColor=squeezed(mix(c,haze(c,at),.55));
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
          float far=length((viewMatrix*vec4(s.xyz+vec3(0.,HIGH,0.)*s.w,1.)).xyz)/scope.x;
          gain=(1.-.6*pause.y)*(.62+.2*mass.x+1.1*bell(1.3*(scope.z-float(gl_InstanceID)+scope.w)))*exp(-pow(far/70.,2.))*smoothstep(1.2*s.w,3.4*s.w,length(eye.xyz));
          eye.xyz*=1.-.52*s.w/max(length(eye.xyz),s.w);
          eye.xy+=st*2.3*s.w;
          gl_Position=past(projectionMatrix*eye,gl_InstanceID==0);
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
  stage.add(
    noCull(
      lot(new T.TorusGeometry(1, 0.021, 10, 128), 3 * 3),
      shader(
        w.uniforms,
        /* glsl */ `
        ${code}
        varying vec3 at,own,nor;
        flat varying float whole;
        vec3 tilt(vec3 p,int k){
          float f=float(k);
          p.z*=2.6;
          p.yz=turn(swift*(.31-.12*f)+f*1.1+.4*mass[k])*p.yz;
          return spun(p,swift*(.2+.09*f)+f*2.1);
        }
        void main(){
          int k=gl_InstanceID%3;
          vec4 s=levels[gl_InstanceID/3];
          whole=gl_InstanceID<3?1.:0.;
          own=tilt(position,k)*(.56+.055*float(k))+vec3(0.,HIGH,0.);
          nor=tilt(normal*vec3(1.,1.,.15),k);
          at=s.xyz+own*s.w;
          gl_Position=past(projectionMatrix*viewMatrix*vec4(at,1.),gl_InstanceID<3);
        }
      `,
        /* glsl */ `
        ${code}
        varying vec3 at,own,nor;
        flat varying float whole;
        void main(){
          vec3 n=normalize(nor),v=normalize(cameraPosition-at),l=normalize(vec3(0.,HIGH,0.)-own);
          vec3 ref=reflect(-v,n);
          vec3 c=vec3(1.,.68,.3)*(around(ref,normalize(dawn.xyz-own))+lampTint*(1.4*sat(dot(n,l))+2.*pow(sat(dot(ref,l)),8.))+.05);
          gl_FragColor=squeezed(haze(c,at,whole));
        }
      `,
      ),
    ),
  );
}

// The worlds the machines stand on, with what grows and lives there.
function* worlds(w, stage, offsets) {
  const u = w.uniforms;
  u.themes = uniform(new Int32Array(shells));
  u.tides = uniform(new T.Vector4(...offsets, 0));
  offsets.hills = hills(w.seed);
  u.hills = uniform(offsets.hills.map((h) => new T.Vector4(...h)));
  const weather = /* glsl */ `
    ${mantleGLSL}
    // The weather lies on the ground: smoke, drift, dust, fog or spores in the hollows,
    // and what stands high stands out of it. up on the ball, how high above it.
    vec4 vapour(int land,vec3 up,vec3 own,float high_){
      vec4 m=mantle(land,up);
      m.a*=smoothstep(land==1?.36:.6,.06,high_);
      // Both lights, without the shadows of the planets: they would be lost in it.
      float power;
      vec3 l=lampAt(own,power),l2=normalize(dawn.xyz-own);
      vec3 c=m.rgb*(lampTint*sat(dot(up,l))*power*1.4+vec3(1.,.62,.33)*smoothstep(-.1,1.,dot(up,l2))+vec3(.045,.06,.1));
      // Fire under smoke.
      if(land==0)c+=vec3(.5,.06,.01)*(1.-m.a)*m.a*(.6+.6*lightBand(1));
      return vec4(c,m.a);
    }
  `;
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
      vec3 c=lampTint*vec3(1.05,1.05,1.1)*sat(dot(n,l)*.92+.08)*over*open*3.4/(1.+.09*dot(own-vec3(0.,HIGH,0.),own-vec3(0.,HIGH,0.)));
      c+=vec3(1.,.62,.33)*sat(dot(n,l2)*.95+.05)*day*1.7;
      return c+mix(vec3(.03,.03,.05),vec3(.11,.15,.27),.5+.5*n.y);
    }
    // The air of each world, seen edge on.
    const vec3 AIR[6]=vec3[6](vec3(.5,.13,.04),vec3(.12,.3,.45),vec3(.42,.2,.08),vec3(.08,.3,.25),vec3(.42,.06,.2),vec3(.16,.07,.1));
  `;
  stage.add(
    noCull(
      lot(ball(1, 42), shells),
      shader(
        w.uniforms,
        /* glsl */ `
        ${code}
        ${landsGLSL}
        uniform int themes[4];
        varying vec3 at,own,q,nor;
        varying float h;
        flat varying int land;
        flat varying float whole;
        void main(){
          vec4 s=levels[gl_InstanceID];
          land=themes[gl_InstanceID];
          whole=gl_InstanceID==0?1.:0.;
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
          gl_Position=past(projectionMatrix*viewMatrix*vec4(at,1.),gl_InstanceID==0);
        }
      `,
        /* glsl */ `
        ${code}
        ${soilGLSL}
        ${weather}
        ${lamplight}
        varying vec3 at,own,q,nor;
        varying float h;
        flat varying int land;
        flat varying float whole;
        void main(){
          vec3 v=normalize(cameraPosition-at),n=normalize(nor),up=normalize(q),ember;
          float wet;
          vec3 base=soil(land,up,h,n,wet,ember);
          // Old flagstones round the foot of the machine, black with oil.
          float r=length(own.xz);
          if(own.y>-.6&&r<2.7){
            float ring_=floor((r-1.7)*8.),a=atan(own.z,own.x)/tau*(26.+6.*ring_)+.5*mod(ring_,2.);
            float edge=smoothstep(.5,.4,abs(fract((r-1.7)*8.)-.5))*smoothstep(.5,.42,abs(fract(a)-.5));
            vec3 stone=vec3(.115,.1,.09)*(.55+.8*hash21(vec2(ring_,floor(a))))*mix(.2,1.,edge)*(.5+noise3(own*37.));
            float laid=smoothstep(2.62,2.45,r+.3*noise3(own*7.));
            base=mix(base,stone,laid);
            n=normalize(mix(n,up,laid));ember*=1.-laid;wet*=1.-laid;
          }
          float open,power;
          vec3 lit=daylight(own,n,up,open,power);
          vec3 c=base*lit;
          vec3 l=lampAt(own,power),l2=normalize(dawn.xyz-own);
          vec3 ref=reflect(-v,n);
          float shine=land==0?.12*wet:land==1?mix(.05,.5,wet):land==3?wet*.3:wet*.8;
          c+=shine*(lampTint*pow(sat(dot(ref,l)),70.)*1.6*open+vec3(1.,.62,.3)*pow(sat(dot(ref,l2)),50.)*1.6*smoothstep(-.1,.2,dot(up,l2)));
          c+=shine*around(ref,l2)*pow(1.-sat(dot(n,v)),3.)*.8;
          c+=ember;
          vec4 fog=vapour(land,up,own,length(own+vec3(0.,4.6,0.))-4.6);
          c=mix(c,fog.rgb,fog.a);
          // Air: a thin skin, warm on the side of the sun.
          float rimAir=pow(1.-sat(dot(up,v)),5.);
          c+=mix(AIR[land],vec3(.7,.34,.14),(land==5?.3:.6)*smoothstep(-.1,.7,dot(up,l2)))*rimAir*(.1+.45*smoothstep(-.3,.6,dot(up,l2)));
          gl_FragColor=squeezed(haze(c,at,whole));
        }
      `,
      ),
      2,
    ),
  );
  yield;
  const props = [];
  for (let land = 0; land < lands; land++) {
    const place = uniform(new T.Vector4());
    const mesh = noCull(
      yield* village(land, w.seed, offsets),
      shader(
        { ...w.uniforms, shell: place, land: uniform(land) },
        /* glsl */ `
        ${code}
        ${weather}
        uniform vec4 shell;
        uniform int land;
        attribute vec3 tint,trait;
        attribute vec2 face;
        varying vec3 at,own,q,nor,hue;
        varying vec4 fog;
        varying vec4 kind;
        varying vec2 wall;
        void main(){
          vec3 p=position;
          hue=tint;nor=normal;kind=vec4(trait,0.);wall=face;
          q=normalize(position+vec3(0.,4.6,0.));
          own=p;
          fog=vapour(land,q,p,length(p+vec3(0.,4.6,0.))-4.6);
          at=shell.xyz+p*shell.w;
          gl_Position=past(projectionMatrix*viewMatrix*vec4(at,1.),shell.w>5.);
        }
      `,
        /* glsl */ `
        ${code}
        ${lamplight}
        uniform vec4 shell;
        uniform int land;
        varying vec3 at,own,q,nor,hue;
        varying vec4 fog;
        varying vec4 kind;
        varying vec2 wall;
        void main(){
          vec3 n=normalize(nor),v=normalize(cameraPosition-at),up=normalize(q);
          if(dot(n,v)<0.)n=-n;
          int m=int(kind.y+.5);
          float voice=kind.x>-.5?lightBand(int(kind.x+.5)):0.;
          if(m==4){
            // Fire, seen through a slit.
            vec3 c=hue*(.9+1.3*voice+.5*beat(int(kind.x+.5)))*(.6+.6*noise3(own*30.+vec3(0.,clock,0.)));
            gl_FragColor=squeezed(haze(c,at,shell.w>5.?1.:0.));
            return;
          }
          float px=length(fwidth(own)),coarse=m==1||m==2?21.:13.;
          vec4 g=rugged(own*coarse+kind.z*7.,px*coarse);
          vec3 slope=g.yzw-n*dot(g.yzw,n);
          n=normalize(n-slope*(m==5?.05:.11));
          vec3 base=hue*(.35+1.3*g.x);
          float shine=0.,rough_=20.,shade=mix(.3,1.,smoothstep(-.02,.2,wall.y));
          vec3 lamps=vec3(0.),inner=vec3(0.);
          if(m==1){
            // Coursed stone, streaked by rain, with narrow pointed windows in rows.
            float w=fwidth(wall.y);
            float joint=smoothstep(.0022+w,.0,abs(fract(wall.y/.024)-.5)*.024)*.0022/(.0022+w);
            base*=1.-.55*joint;
            if(wall.x>-1.){
              base*=.62+.6*noise(vec2(wall.x*5.,wall.y*3.+kind.z*9.));
              const float rows=.092;
              vec2 cell=vec2(wall.x,(wall.y-.03)/rows),id=floor(cell),f=vec2(fract(cell.x)-.5,fract(cell.y));
              vec2 fw=fwidth(cell)+1e-4;
              float half_=.2*sqrt(sat((.93-f.y)/.4)),in_=smoothstep(-fw.x,fw.x,half_-abs(f.x))*smoothstep(.14-fw.y,.14+fw.y,f.y)*smoothstep(.95+fw.y,.95-fw.y,f.y);
              // Leading in the glass, and a stone post in the middle.
              float lead=1.-.6*smoothstep(.05+fw.x,.02,abs(f.x))*sat(1.-3.*fw.x);
              float far=smoothstep(.25,.7,max(fw.x,fw.y));
              float h=hash31(vec3(id,kind.z*31.+kind.x)),lit=smoothstep(.5,.62,h);
              in_=mix(in_,.27,far);lit=mix(lit,.43,far);
              in_*=step(0.,id.y);
              const vec3 PANE[6]=vec3[6](vec3(1.,.3,.05),vec3(.3,.7,.9),vec3(1.,.5,.2),vec3(.75,.8,.38),vec3(1.,.12,.2),vec3(1.,.5,.18));
              vec3 pane=mix(PANE[land],land==5?vec3(.55,.14,.8):land==3?vec3(1.,.55,.2):PANE[land]*vec3(1.,.8,.6),mix(step(.86,h),.2,far));
              base*=1.-.85*in_;
              lamps=pane*in_*lit*lead*(.45+.7*fract(h*7.)+1.*voice)*1.15;
            }
          }else if(m==0){
            base*=.6+.7*noise3(own*vec3(9.,2.,9.)+kind.z*5.);
          }else if(m==2){
            // Bone: pitted, stained at the foot, a little light comes through.
            base=mix(base,base*vec3(.5,.34,.26),smoothstep(.45,.7,g.x));
            inner=hue*vec3(1.,.55,.3)*.07;rough_=12.;shine=.05;
          }else if(m==3){
            shine=.35;rough_=26.;
            base*=mix(vec3(1.),vec3(1.7,.8,.5),smoothstep(.45,.7,noise3(own*17.)));
          }else if(m==5){
            shine=1.1;rough_=60.;
            float edge=1.-sat(abs(dot(n,v)));
            inner=mix(vec3(.004,.02,.035),vec3(.1,.34,.46),edge*edge)*(.35+.9*g.x);
            base*=.5;shade=mix(.6,1.,shade);
          }else{
            shine=.25;rough_=14.;
            float thread=abs(noise3(own*23.)-.5)*2.,wide=.06+px*30.;
            inner=mix(vec3(.9,.03,.16),vec3(.3,.1,1.),step(.6,kind.z))*smoothstep(wide,.0,thread)*.06/wide*(.25+.8*voice+.35*sin(clock+9.*kind.z));
            inner=max(inner,0.);
          }
          float open,power;
          vec3 c=base*shade*daylight(own,n,up,open,power);
          vec3 l=lampAt(own,power),l2=normalize(dawn.xyz-own),ref=reflect(-v,n);
          float over=smoothstep(-.1,.22,dot(up,l)),day=smoothstep(-.16,.35,dot(up,l2));
          c+=shine*(lampTint*pow(sat(dot(ref,l)),rough_)*over*open*power*1.2+dawnTint*pow(sat(dot(ref,l2)),rough_)*day*.7)*mix(vec3(1.),hue*3.,.6);
          // A cold edge against the dark.
          c+=AIR[land]*pow(1.-sat(dot(n,v)),4.)*.16*shade;
          c+=inner+lamps;
          c=mix(c,fog.rgb,fog.a);
          gl_FragColor=squeezed(haze(c,at,shell.w>5.?1.:0.));
        }
      `,
        { side: T.DoubleSide, forceSinglePass: true },
      ),
      1,
    );
    stage.add(mesh);
    props.push([mesh, place.value]);
    yield;
  }
  return props;
}

export const orrery = gradual(function* (models, seed) {
  const w = studio(models, seed, 'orrery', { bloom: 0.085, exposure: 1 });
  // The lamp and the brass answer a stroke in brightness; their color stays that of fire.
  w.stain = 0.09;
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
    flung: uniform(new T.Vector2(1, 0)),
    dusk: uniform(0),
  });
  const omen = omens(w, { rest: 40, first: 24, rise: 2.4, hold: 10.4, fall: 2.6, ready: () => w.time > 3 && !w.inscription?.live && !w.inscription?.due });
  const quiet = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const voyage = new Voyage(w, omen, quiet);
  const stage = glass(w);
  const heavens = backdrop(
    w,
    /* glsl */ `
    ${lightGLSL}
    ${nightGLSL}
    ${squeezeGLSL}
    vec3 sky(vec3 ray,vec2 xy){return squeezed(night(ray)).rgb;}`,
  );
  // Last, so that only what is left of the sky has to be painted.
  heavens.renderOrder = 3;
  stage.add(heavens);
  yield;
  yield* brassworks(w, stage);
  yield;
  planets(w, stage);
  yield;
  suns(w, stage);
  yield;
  const props = yield* worlds(
    w,
    stage,
    Array.from({ length: 3 }, () => TAU * rng()),
  );
  yield;
  w.updates.push((_, fraction) => {
    voyage.show(fraction);
    for (let i = 0; i < shells; i++) u.themes.value[i] = voyage.landOf(i);
    props.forEach(([mesh, place], land) => {
      const i = u.themes.value.indexOf(land);
      // On the smallest they would be finer than a pixel, and at the end of a fall the
      // greatest has gone by.
      mesh.visible = i >= 0 && i < 3 && !(i === 0 && u.flung.value.x > 14);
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
