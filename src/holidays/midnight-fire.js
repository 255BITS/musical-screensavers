import { scatter } from '../radio/stage.js';
import { noiseGLSL } from '../shaders.js';
import { additive, billboards, noCull, shader } from '../world.js';
import { floor, houses, planGLSL, wait } from './midnight-plan.js';
import { burstsGLSL } from './midnight-shells.js';

const all = houses + 1;

export const flameGLSL = /* glsl */ `
${noiseGLSL}
uniform float clock;
// Three jets that run together into one. at.y grows down from the bells.
vec3 flame(vec2 at,float long_,float power){
  float v=at.y/(long_*power+.01);
  float wind=noise(vec2(at.x*2.2,at.y*1.1-clock*17.))-.5+.5*(noise(vec2(at.x*5.,at.y*2.4-clock*29.))-.5);
  float x=at.x+wind*(.15+.75*v);
  float apart=.85*smoothstep(.34,.0,v),wide=mix(.24,.62,smoothstep(0.,.5,v))*(1.-.45*v);
  float jet=exp(-sq(x/wide))+exp(-sq((x-apart)/wide))+exp(-sq((x+apart)/wide));
  float tail=smoothstep(1.,.25,v+.25*wind)*smoothstep(-.01,.02,v);
  float knots=.75+.5*pow(.5+.5*cos(at.y*5.2-.4*wind),3.)*exp(-2.5*v);
  float heat=jet*tail*knots*power;
  vec3 c=mix(vec3(1.,.17,.02),vec3(1.,.55,.12),sat(heat*1.1));
  c=mix(c,vec3(1.,.93,.75),smoothstep(.8,2.,heat));
  return c*heat*1.5;
}
`;

// Fire, smoke and sparks under everything that leaves.
export function launches(w) {
  const jets = noCull(
    billboards(all * 2, {}),
    shader(
      w.uniforms,
      /* glsl */ `
      ${planGLSL}
      varying vec2 at;
      varying vec3 burn;
      void main(){
        int k=gl_InstanceID%${all};
        bool roll=gl_InstanceID>=${all};
        float z=since-flight[k].x;
        if(z<=0.||since>=flight[k].y){gl_Position=vec4(2.,2.,2.,1.);return;}
        vec3 foot=wayUp(k,since);
        float room=foot.y-${floor.toFixed(2)};
        if(roll)foot=vec3(foot.x,${floor.toFixed(2)},foot.z+1.5);
        vec4 eye=viewMatrix*vec4(foot,1.);
        float wide=pad[k].z/2.1;
        if(roll){
          // Before it lifts, the fire runs out sideways over the quay.
          at=vec2(position.x*3.4,position.y);
          burn=vec3(1.,smoothstep(0.,.8,z)*(1.-smoothstep(.6,4.5,room)),float(k));
          eye.xy+=vec2(position.x*3.4*wide,.95+position.y*1.2);
        }else{
          float long_=min(1.2+room*1.2,8.);
          at=vec2(position.x*1.5,(1.-position.y)*.5*long_*1.12);
          burn=vec3(0.,smoothstep(0.,.9,z),long_);
          eye.xy+=vec2(position.x*1.5*wide,.02-at.y);
          eye.z+=.3;
        }
        gl_Position=projectionMatrix*eye;
      }`,
      /* glsl */ `
      ${flameGLSL}
      varying vec2 at;
      varying vec3 burn;
      void main(){
        if(burn.x>.5){
          float x=abs(at.x),h=(at.y+.80)*.95;
          float n=fbm(vec2(x*1.6-clock*3.4+burn.z*7.,h*2.2-clock*1.3));
          float shape=smoothstep(.0,.55,(1.25-.33*x)*(.28+n)-h)*smoothstep(-.02,.06,h)*smoothstep(3.4,2.,x);
          float heat=shape*(.35+1.5*n)*burn.y*(1.25-.24*x);
          vec3 c=mix(vec3(1.,.16,.02),vec3(1.,.60,.16),sat(heat*1.2));
          gl_FragColor=vec4(mix(c,vec3(1.,.9,.7),smoothstep(.75,1.7,heat))*heat*1.05,1.);
        }else gl_FragColor=vec4(flame(at*vec2(1.35,1.),burn.z,burn.y),1.);
      }`,
      additive,
    ),
    18,
  );
  w.scene.add(jets);

  // It rolls out over the water, and a column of it hangs along the way up.
  const each = 13,
    low = 8;
  const clouds = noCull(
    billboards(all * each, {}),
    shader(
      w.uniforms,
      /* glsl */ `
      ${planGLSL}
      uniform float windShift;
      varying vec2 st;
      varying vec3 at;
      varying vec4 look;
      flat varying int who;
      float h1(float x){return fract(sin(x*91.17)*4391.37);}
      void main(){
        int k=gl_InstanceID/${each},j=gl_InstanceID%${each};
        float id=float(gl_InstanceID),a=h1(id+1.),b=h1(id+2.7),c=h1(id+5.1);
        bool ground=j<${low};
        float up=flight[k].y-flight[k].x-${wait.toFixed(2)};
        float born=flight[k].x+(ground?.1+1.5*a:${wait.toFixed(2)}+up*(.25+.6*float(j-${low})/${each - low}.));
        float age=since-born;
        if(age<0.||age>5.5){gl_Position=vec4(2.,2.,2.,1.);return;}
        vec3 p;
        float size;
        if(ground){
          float q=3.14159*(float(j)+b)/${low}.,go=1.-exp(-age*(.9+.6*c));
          p=vec3(pad[k].x,.45,pad[k].w+1.2)+vec3(cos(q)*(1.2+2.6*c),.35*c+.14*age,sin(q)*(1.4+2.*c))*go;
          size=(.5+.6*c)*(.6+1.25*go);
        }else{
          p=wayUp(k,born)+vec3((a-.5)*.7,-.5,(b-.5)*.5);
          p.x+=(.2*(a-.5)+.08*windShift)*age;
          size=(.42+.35*c)*(.6+.55*sqrt(age));
        }
        vec4 eye=viewMatrix*vec4(p,1.);
        st=position.xy;
        eye.xy+=st*size;
        at=p;
        who=k;
        look=vec4(age,id,ground?1.:.6,size);
        gl_Position=projectionMatrix*eye;
      }`,
      /* glsl */ `
      ${noiseGLSL}
      ${burstsGLSL}
      ${planGLSL}
      uniform float clock;
      varying vec2 st;
      varying vec3 at;
      varying vec4 look;
      flat varying int who;
      void main(){
        float r=length(st);
        if(r>1.)discard;
        vec2 q=st*1.6+look.y*3.7+.12*clock;
        float f=.86*noise(q)+.40*noise(q*2.3+4.);
        float a=smoothstep(.0,.6,(1.-r)*1.3+1.7*f-1.30)*smoothstep(1.,.45,r);
        a*=smoothstep(0.,.35,look.x)*(1.-smoothstep(1.8,5.2,look.x))*look.z*.5;
        if(a<.004)discard;
        vec3 n=normalize(vec3(st+.9*(vec2(f)-.72),.75));
        vec3 torch=wayUp(who,since)-vec3(0.,.8,0.)-at;
        float burning=step(since,flight[who].y);
        float fire=burning*(.3+max(0.,dot(n,normalize(torch))))/(1.+.16*dot(torch,torch));
        vec3 c=vec3(.050,.040,.085)*(.2+1.4*f)*(1.+.5*n.y);
        c+=vec3(1.,.42,.11)*fire*1.9+burstLight(at,n)*.16;
        gl_FragColor=vec4(c,a);
      }`,
      { transparent: true, depthWrite: false },
    ),
    17,
  );
  w.scene.add(clouds);

  // Gold sparks pour from the bells and hang in the air as a trail.
  const trail = scatter(
    w,
    4200,
    /* glsl */ `
    int k=int(id)%${all};
    float a=fract(id*.61803),b=fract(id*.75488),c=fract(id*.56984);
    float born=mix(flight[k].x+.2,flight[k].y,u),age=since-born,life=1.1+1.9*c;
    if(age<0.||age>life){size=0.;alpha=0.;p=vec3(0.,0.,999.);}
    else{
      vec3 way=wayUp(k,born);
      float q=tau*a;
      vec3 v=vec3(cos(q)*(.4+b),-2.2-2.2*c,sin(q)*.6);
      if(born<flight[k].x+${(wait + 0.4).toFixed(2)})v=vec3(cos(q)*(1.5+3.4*b),.5+2.4*c,abs(sin(q))*2.4);
      float e=1.-exp(-2.2*age);
      p=way+vec3((a-.5)*.7*pad[k].z,-.2,.3)+v*e/2.2-vec3(0.,.42*age*age,0.);
      p.y=max(p.y,.05);
      float k1=age/life;
      paint=mix(vec3(1.,.84,.5),vec3(1.,.30,.05),sqrt(k1))*(1.1+1.2*step(.5,fract(b*9.+clock*4.*a)));
      size=.05*(1.-.5*k1);
      alpha=1.-k1*k1;
    }`,
    { points: true, order: 19, code: planGLSL },
  );
  return () => {
    const now = w.uniforms.act.value.x;
    const { value } = w.uniforms.flight;
    const last = Math.max(...value.map((f) => (f.y < 1e4 ? f.y : -99)));
    jets.visible = now > 0 && now < last;
    clouds.visible = now > 0 && now < last + 5.5;
    trail.visible = now > 0 && now < last + 3;
  };
}
