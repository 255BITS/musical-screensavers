import * as T from 'three';
import { noCull, shader } from '../world.js';
import { noiseGLSL } from '../shaders.js';
import { sheet } from './stage.js';
import { bones } from './pond-skin.js';

// The head of the dragon, seen from above. It is carved once, as a solid, into
// two pictures: which way every point faces and how high it is, and what it is
// made of. The light falls on it later, so it can turn.
const size = [1024, 768];
const frame = [2.75, 2.0625];
const middle = -0.13;

const carved = /* glsl */ `
${noiseGLSL}
varying vec2 st;
uniform float page;
float ball(vec3 p,vec3 c,vec3 r){p=(p-c)/r;float k=length(p);return (k-1.)*min(r.x,min(r.y,r.z))*mix(1.,k,.35);}
float rod(vec3 p,vec3 a,vec3 b,float r0,float r1){
  vec3 d=b-a;p-=a;
  float h=clamp(dot(p,d)/dot(d,d),0.,1.);
  return length(p-d*h)-mix(r0,r1,h);
}
float join(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float carve(float a,float b,float k){return -join(-a,-b,k);}
// Forward is x. The two sides are alike.
vec4 parts(vec3 p){
  p.y=abs(p.y);
  // Skull, cheeks and the long muzzle with its flared end.
  float d=ball(p,vec3(-.1,0.,0.),vec3(.44,.4,.3));
  d=join(d,ball(p,vec3(.02,.3,-.05),vec3(.3,.2,.2)),.16);
  d=join(d,rod(p,vec3(.2,0.,.02),vec3(.88,0.,-.02),.27,.185),.16);
  d=join(d,ball(p,vec3(.92,.1,.02),vec3(.17,.14,.13)),.09);
  // The upper lip curls out over the fangs.
  d=join(d,rod(p,vec3(.86,.21,-.07),vec3(.35,.31,-.1),.055,.07),.07);
  d=join(d,rod(p,vec3(.35,.31,-.1),vec3(.02,.44,-.08),.07,.05),.06);
  // A ridge of plates from the nose to the brow.
  float ridge=rod(p,vec3(.78,0.,.16),vec3(.05,0.,.29),.045,.075);
  ridge+=.01*cos(p.x*38.);
  d=join(d,ridge,.05);
  // Folds of skin across the muzzle.
  d+=.005*sin(p.x*36.+9.*p.y)*smoothstep(.75,.5,p.x)*smoothstep(.22,.4,p.x);
  // Nostrils.
  d=carve(d,.055-length((p-vec3(.99,.1,.13))*vec3(1.,1.1,.8)),.05);
  d=join(d,length(vec2(length((p.xy-vec2(.97,.105)))-.075,p.z-.115))-.022,.03);
  // The socket, then the brow that sweeps back over it into a flame.
  d=carve(d,.15-length(p-vec3(.3,.26,.24)),.04);
  float brow=rod(p,vec3(.44,.11,.22),vec3(.17,.17,.34),.045,.07);
  brow=join(brow,rod(p,vec3(.17,.17,.34),vec3(-.02,.41,.33),.07,.055),.05);
  brow=join(brow,rod(p,vec3(-.02,.41,.33),vec3(-.3,.64,.3),.055,.006),.04);
  brow=join(brow,rod(p,vec3(.04,.38,.32),vec3(-.06,.64,.28),.05,.006),.04);
  // Ears.
  float ear=max(ball(p,vec3(-.38,.5,.08),vec3(.27,.085,.13)),-ball(p,vec3(-.36,.52,.19),vec3(.21,.045,.09)));
  d=join(d,ear,.05);
  float eye=length(p-vec3(.3,.27,.19))-.125;
  // Antlers with three points each, spread wide enough to clear the neck.
  float horn=rod(p,vec3(-.14,.17,.27),vec3(-.44,.36,.42),.07,.056);
  horn=join(horn,rod(p,vec3(-.44,.36,.42),vec3(-.8,.5,.5),.056,.044),.05);
  horn=join(horn,rod(p,vec3(-.8,.5,.5),vec3(-1.25,.5,.55),.044,.008),.05);
  horn=join(horn,rod(p,vec3(-.42,.35,.41),vec3(-.6,.7,.5),.05,.007),.05);
  horn=join(horn,rod(p,vec3(-.8,.5,.5),vec3(-1.1,.8,.54),.038,.007),.04);
  // Fangs under the lip.
  float fang=rod(p,vec3(.8,.2,-.1),vec3(.84,.31,-.16),.036,.006);
  fang=min(fang,rod(p,vec3(.62,.25,-.11),vec3(.65,.345,-.16),.027,.005));
  fang=min(fang,rod(p,vec3(.46,.28,-.11),vec3(.48,.375,-.16),.025,.005));
  fang=min(fang,rod(p,vec3(.3,.31,-.12),vec3(.31,.41,-.16),.022,.005));
  return vec4(min(d,1e3),min(horn,fang),eye,brow);
}
float solid(vec3 p){vec4 d=parts(p);return min(min(d.x,d.y),min(d.z,d.w));}
void main(){
  vec2 q=(st-.5)*vec2(${frame[0]},${frame[1]})+vec2(${middle},0.);
  float z=.75;
  bool hit=false;
  for(int i=0;i<90;i++){
    float d=solid(vec3(q,z));
    if(d<.0015){hit=true;break;}
    z-=d*.7;
    if(z<-.24)break;
  }
  if(!hit){
    // Outside, colors run on, so that the edge has no dark fringe.
    gl_FragColor=page<.5?vec4(0.,0.,-.1,0.):vec4(0.);
    return;
  }
  vec3 p=vec3(q,z);
  const vec2 e=vec2(1.,-1.);
  float h=.004;
  vec3 n=normalize(e.xyy*solid(p+h*e.xyy)+e.yyx*solid(p+h*e.yyx)+e.yxy*solid(p+h*e.yxy)+e.xxx*solid(p+h*e.xxx));
  // How open it is to the sky.
  float open=1.;
  for(int i=1;i<6;i++){float r=.055*float(i);open-=max(0.,r-solid(p+normalize(n+vec3(0.,0.,.6))*r))*1.05/float(i);}
  if(page<.5)gl_FragColor=vec4(n.xy,z,1.);
  else{
    vec4 d=parts(p);
    float m=min(min(d.x,d.y),min(d.z,d.w));
    float ivory=step(d.y,m+1e-4),eye=step(d.z,m+1e-4),brow=step(d.w,m+1e-4);
    // Dark for the slit of the eye and for the nostril.
    vec2 g=vec2(p.x-.31,abs(p.y)-.29);
    float dark=eye*max(smoothstep(.034,.022,abs(g.x+.25*g.y)),smoothstep(.052,.082,length(g)))+smoothstep(.05,.03,length(vec2(p.x-.99,(abs(p.y)-.1)*1.1)));
    gl_FragColor=vec4(ivory+2.*eye,sat(dark),brow,max(.05,open));
  }
}
`;

export function carveHead(w) {
  const map = () => {
    const target = new T.WebGLRenderTarget(...size, {
      type: T.HalfFloatType,
      depthBuffer: false,
      generateMipmaps: true,
      minFilter: T.LinearMipmapLinearFilter,
    });
    target.texture.anisotropy = 4;
    return target;
  };
  const targets = [map(), map()];
  const paper = shader(
    { page: { value: 0 } },
    'varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',
    carved,
    { depthTest: false, depthWrite: false },
  );
  const scene = new T.Scene();
  scene.add(noCull(new T.PlaneGeometry(2, 2), paper));
  const camera = new T.Camera();
  w.offstage = [scene];
  w.uniforms.faceForm = { value: targets[0].texture };
  w.uniforms.faceStuff = { value: targets[1].texture };
  const { prepass, dispose } = w;
  let page = 0;
  // One picture a frame, long before the dragon is due.
  w.prepass = (renderer, ...rest) => {
    prepass?.(renderer, ...rest);
    if (page > 1) return;
    paper.uniforms.page.value = page;
    renderer.setRenderTarget(targets[page++]);
    renderer.render(scene, camera);
  };
  w.dispose = () => {
    targets.forEach((t) => t.dispose());
    dispose?.call(w);
  };

  sheet(
    w,
    2,
    110,
    84,
    /* glsl */ `
    if(growOf(idx)<=0.){p=vec3(0.,0.,-99.);alpha=0.;}
    else{
      Bone b=boneAt(idx,.02),c=boneAt(idx,.05);
      float g=smoothstep(.1,1.,growOf(idx))*step(.02,b.grow);
      float nod=.07*sin(1.7*clock+float(idx))+.06*punch.x;
      vec2 q=(st-.5)*vec2(${frame[0]},${frame[1]})+vec2(${middle},0.);
      // Around whatever stands up the sheet stays as high as that; the picture
      // is cut there, so that nothing hangs down from an antler to the neck.
      float high=-9.;
      for(int i=0;i<9;i++)high=max(high,textureLod(faceForm,st+vec2(float(i%3-1)/110.,float(i/3-1)/84.),1.).z);
      high_=high;
      float big=mix(.62,1.32,g);
      vec3 way=normalize(b.way+c.way),side=normalize(b.side+c.side),up=cross(way,side);
      p=b.at+way*(q.x+.02)*big+side*q.y*big+up*(high*big*mix(.6,1.,g)+.1+nod*q.x);
      paint=vec3(float(idx),g,atan(way.y,way.x));
      alpha=smoothstep(.12,.45,growOf(idx))*smoothstep(-.1,.25,b.at.z-surf(b.at.y));
    }
  `,
    {
      code: 'uniform highp sampler2D faceForm;\nvarying float high_;\n' + bones,
      order: 7.5,
      fragmentCode: 'uniform highp sampler2D faceForm,faceStuff;\nvarying float high_;\n' + bones,
      material: { transparent: true },
      fragment: /* glsl */ `
      vec4 form=texture(faceForm,st),stuff=texture(faceStuff,st);
      vec2 q=(st-.5)*vec2(${frame[0]},${frame[1]})+vec2(${middle},0.);
      // The antlers push out from the brow.
      float cover=smoothstep(.45,.62,form.a)*smoothstep(mix(-.1,-1.5,paint.y)-.12,mix(-.1,-1.5,paint.y),q.x);
      cover*=smoothstep(.115,.065,high_-form.z/max(.2,form.a));
      if(cover*alpha<.02)discard;
      stuff/=max(.2,form.a);
      vec3 n=vec3(form.xy/max(.2,form.a),0.);
      n.z=sqrt(max(.02,1.-dot(n.xy,n.xy)));
      n=normalize(n);
      n.xy=turn(paint.z)*n.xy;
      float hour=scene.x,open=stuff.w;
      float ivory=sat(1.-abs(stuff.x-1.)),eye=smoothstep(1.4,1.8,stuff.x),brow=sat(stuff.z)*(1.-ivory);
      // Skin like the rest of the animal, with small scales.
      vec2 g=vec2(q.x*13.,q.y*11.);
      g.x+=.5*mod(floor(g.y+.5),2.);
      vec2 c=vec2(fract(g.x)-.5,fract(g.y+.5)-.5);
      float arc=length(vec2(.5-c.x,c.y*1.1));
      float patches=fbm(q*2.1+salt+paint.x*17.);
      float red=smoothstep(.47,.53,patches+.16*bell(3.*q.y)*step(q.x,.3));
      vec3 base=paint.x<.5?mix(vec3(.72,.67,.58),vec3(.62,.03,.008),red):mix(vec3(.018,.018,.03),vec3(.7,.07,.012),red*.8);
      base*=(.7+.4*arc)*(.5+.75*fbm(q*5.3+9.));
      vec3 metal=vec3(1.,.62,.17);
      float lip=bell(8.*(arc-.62));
      base=mix(base,metal,.35*lip);
      base=mix(base,mix(vec3(1.,.4,.05),metal,.6),.85*brow);
      base=mix(base,mix(vec3(.62,.3,.1),vec3(1.,.88,.66),smoothstep(-.2,-.75,q.x)+step(0.,q.x))*(.9+.1*sin(q.x*60.+20.*abs(q.y))),ivory);
      base=mix(base,vec3(.5,.05,.004),eye);
      base=mix(base,vec3(.006,.003,.008),sat(stuff.y));
      vec3 v=normalize(cameraPosition-at),l=normalize(above);
      vec3 sun=lamp(hour)*1.25;
      float key=sat((dot(n,l)+.25)/1.25);
      vec3 light=base*(sun*(.08+1.12*key)*mix(.35,1.,open)+airy(hour)*1.3*open);
      float shine=pow(sat(dot(n,normalize(v+l))),42.);
      light+=sun*shine*(.35+-.1*eye+.3*brow)*open;
      light+=metal*sun*brow*sq(sat(n.x*l.x+n.y*l.y))*.4;
      light+=vec3(.45,.62,1.)*pow(1.-n.z,2.)*.22*open;
      light+=eye*(1.-sat(stuff.y))*vec3(1.,.2,.015)*(.45+.8*lightLevel.x);
      gl_FragColor=vec4(light,cover*smoothstep(0.,.5,alpha));
    `,
    },
  );
}
