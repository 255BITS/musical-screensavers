import * as T from 'three';
import { stageGLSL } from './stage.js';
import { gallop, points, strides } from './horse.js';
import { rig } from './horse-rig.js';
import { noCull, shader, uniform } from '../world.js';

// What the lit windows of the town show. The pictures are painted here, small
// and unseen, and every window looks up its own spot (metropolis-town.js).

// The part of the plane in front of the town that they cover: left, bottom,
// width, height.
export const plane = [-80, -4, 160, 80];

// Where the silhouette of horse.js has its ground, shoulders and hips.
const form = {
  ground: -0.72,
  roots: [
    [0.4, -0.02],
    [0.4, -0.02],
    [-0.42, 0.02],
    [-0.42, 0.02],
  ],
  bones: [
    [0.27, 0.25],
    [0.27, 0.25],
    [0.28, 0.27],
    [0.28, 0.27],
  ],
};
// How far the horses run in one crossing, and how often they cross in a visit.
const crossing = 231,
  crossings = 4;

// Sixteen steps of one recorded trot, solid, side by side.
function* stable(stride) {
  const card = document.createElement('canvas');
  card.width = 1024;
  card.height = 768;
  const c = card.getContext('2d');
  c.fillStyle = '#fff';
  for (let i = 0; i < strides; i++) {
    const line = gallop(i / strides, rig(stride, i / strides, form));
    c.beginPath();
    for (let k = 0; k < points; k++)
      c.lineTo(
        ((i % 4) + 0.52 + 0.4 * line[3 * k]) * 256,
        Math.floor(i / 4) * 192 + (0.95 - line[3 * k + 1]) * 102.4,
      );
    c.fill();
    if (i % 4 === 3) yield;
  }
  const map = new T.CanvasTexture(card);
  map.flipY = false;
  return map;
}

const faceGLSL = /* glsl */ `
  const float crossing=${crossing}.,crossings=${crossings}.;
  varying vec2 st;
  // mien: which face, how far each lid is down, the tilt of the head.
  // gaze: where the eyes look, how wide the pupils are, how awake it is.
  uniform vec4 mien,gaze;
  uniform float speak,squint;
  uniform vec4 stage;
  float near(vec2 p,vec2 a,vec2 b){
    vec2 d=b-a;
    return length(p-a-d*sat(dot(p-a,d)/dot(d,d)));
  }
  float ink(float d,float wide){return 1.-smoothstep(wide-.45,wide+.45,d);}

  vec4 owl(vec2 p){
    vec2 q=turn(mien.w)*(p-vec2(0.,29.));
    float side=q.x<0.?-1.:1.;
    vec2 m=vec2(abs(q.x),q.y);
    vec2 e=m-vec2(10.6,0.);
    float r=length(e),a=atan(e.y,e.x+.0001);
    float lid=side<0.?mien.y:mien.z;
    vec3 cool=mix(dye[0],vec3(1.),.12);
    // The breast: rows of feathers, each lit along its lower edge.
    float row=p.y/3.3,odd=mod(floor(row),2.);
    vec2 f=vec2(fract(p.x/5.2+.5*odd)-.5,fract(row));
    float scale=bell((length(f*vec2(1.5,.9)-vec2(0.,.75))-.6)*7.);
    float sway=.6+.4*sin(.5*p.y-2.4*swift);
    vec3 c=mix(dye[1],cool,.25+.4*odd)*(.09+.62*scale*sway)*smoothstep(27.,19.,abs(p.x));
    // The head: darker crown, two black dishes round the eyes.
    float head=smoothstep(27.5,26.,length(q*vec2(1.,1.25)-vec2(0.,1.)))+smoothstep(9.5,8.5,abs(m.x-20.))*step(6.,q.y);
    head=sat(head);
    float crown=bell(9.*(fract((q.y+.35*m.x)/4.2)-.5));
    vec3 h=mix(dye[1],cool,.35)*(.1+.42*crown);
    float barbs=.5+.5*sin(26.*a+1.3*sin(.8*r));
    float dish=smoothstep(14.,13.,r);
    h=mix(h,cool*(.012+.3*barbs*smoothstep(9.5,13.5,r)),dish);
    // Brows run from the beak up into the tufts.
    float brow=near(m,vec2(1.2,1.5),vec2(9.,11.));
    brow=min(brow,near(m,vec2(9.,11.),vec2(21.5,22.)));
    h=mix(h,cool*.8,ink(brow,1.3-.25*bell(.2*(m.x-1.))));
    // The beak opens a little on a loud note.
    float down=1.5-q.y,jaw=.6*speak*step(6.,down);
    float broad=down<5.?3.7*sqrt(sat(down/5.)):3.7*(1.-pow(sat((down-5.)/(9.5+jaw)),1.4));
    h=mix(h,cool*(.75-.045*down)*(.6+.4*step(abs(m.x),1.)),ink((m.x-broad)*1.2,.3)*step(0.,down));
    h*=1.-.95*ink(length(m-vec2(1.35,-2.6)),.35);
    c=mix(c,h,head);
    // The eyes.
    // They burn small and deep in the head, under brows that never lift.
    vec3 iris=mix(vec3(1.,.42,.05),vec3(1.,.05,.01),smoothstep(1.5,6.,r))*(1.5+.4*sin(34.*a)*smoothstep(3.,6.,r));
    vec2 look=e*vec2(side,1.)-vec2(gaze.x-side*squint,gaze.y);
    float pupil=length(look);
    iris=mix(iris,vec3(.004),1.-smoothstep(.42*gaze.z-.4,.42*gaze.z+.4,pupil));
    vec3 eye=mix(iris,vec3(.006),smoothstep(5.4,6.4,r));
    // Lids are feathers too. A shut eye is one bright curved line.
    float edge=mix(9.6,-4.4,lid)-.055*e.x*e.x*mix(-1.,1.,sat(1.6*lid));
    vec3 cover=mix(dye[1],cool,.4)*(.2+.25*bell(8.*(fract(.45*(e.y-edge))-.5)));
    cover+=mix(vec3(1.),cool,.4)*1.5*bell(1.1*(e.y-edge-.4))*smoothstep(0.,.15,lid);
    eye=mix(eye,cover,smoothstep(-.4,.4,e.y-edge));
    eye*=smoothstep(.7,-.4,e.y-1.6-.5*e.x);
    c=mix(c,eye,1.-smoothstep(8.5,9.1,r));
    float whole=max(head,smoothstep(28.,26.5,abs(p.x))*step(p.y,30.));
    return vec4(c,whole);
  }

  vec4 cat(vec2 p){
    vec2 q=turn(mien.w)*(p-vec2(0.,27.));
    float side=q.x<0.?-1.:1.;
    vec2 m=vec2(abs(q.x),q.y);
    float lid=side<0.?mien.y:mien.z;
    vec3 cool=mix(dye[0],vec3(1.),.12),warm=vec3(.6,.03,.02);
    vec3 fur=mix(dye[1],cool,.3);
    // A black panther. Scars of light on the brow and the cheeks.
    float head=smoothstep(26.8,26.,length(vec2(m.x,(q.y+1.)*1.28)));
    head=max(head,smoothstep(9.8,9.,abs(m.x-18.5))*step(4.,q.y));
    vec3 c=fur*(.05+.05*noise(vec2(m.x*.4,q.y*1.7)));
    float brow=min(near(m,vec2(0.,10.),vec2(0.,20.)),near(m,vec2(3.6,10.5),vec2(5.6,19.)));
    brow=min(brow,near(m,vec2(7.8,11.),vec2(11.,17.)));
    c+=cool*.95*ink(brow,.85);
    float cheek=min(near(m,vec2(19.5,-1.),vec2(26.,1.)),near(m,vec2(19.,-5.),vec2(25.5,-5.)));
    c+=cool*.7*ink(cheek,.75);
    vec2 ear=m-vec2(19.2,14.);
    c=mix(c,warm*.3,ink(abs(ear.x)*1.75+.62*ear.y,4.6)*step(1.,ear.y));
    // Eyes: almonds that burn, with a slit that opens.
    vec2 e=turn(-.42)*(m-vec2(10.8,2.));
    float open=mix(3.,.5,lid);
    float almond=abs(e.y)-open*(1.-sq(e.x/8.4));
    float rim=ink(almond,1.1);
    vec3 iris=mix(vec3(1.,.3,.02),vec3(1.,.75,.1),bell(.5*e.y))*(1.1+.75*bell(.3*(e.y+2.5)));
    vec2 look=vec2(e.x*side-(gaze.x-side*squint)*.8,e.y-.6*gaze.y);
    iris=mix(iris,vec3(.004),ink(length(look*vec2(1.,.2+.25*bell(gaze.z*.35))),.35+.42*gaze.z));
    c=mix(c,cool*.02,rim);
    c=mix(c,iris,ink(almond,-.35)*smoothstep(.96,.7,lid));
    c+=cool*1.3*bell(1.5*(e.y+.06*e.x*e.x+.5))*smoothstep(8.4,7.,abs(e.x))*smoothstep(.7,1.,lid);
    // The muzzle: a broad nose, and jaws that part when it is loud. Four long teeth.
    vec2 n=q-vec2(0.,-6.8);
    c=mix(c,cool*.34,ink(max(abs(n.x)*.8-n.y-2.2,n.y-1.),.55));
    float jaws=-10.6-.02*m.x*m.x,gape=(1.2+3.4*speak)*sqrt(max(0.,1.-sq(m.x/9.)));
    float maw=ink(abs(q.y-jaws+gape*.5)-gape*.5,.3)*step(m.x,9.);
    c=mix(c,vec3(.5,.02,.01)*(.5+speak),maw);
    c+=cool*.6*ink(abs(q.y-jaws),.4)*step(m.x,9.);
    float fang=min(abs(m.x-5.2)+.33*max(0.,jaws-q.y),9.),low_=abs(m.x-4.)+.4*max(0.,q.y-jaws+gape);
    c=mix(c,vec3(1.,.93,.8)*1.2,max(ink(fang,.9)*step(q.y,jaws),ink(low_,.7)*step(jaws-gape,q.y)*step(q.y,jaws)));
    float mask=max(head,smoothstep(19.,17.5,abs(p.x))*step(p.y,22.));
    c*=mask;
    return vec4(c,mask);
  }

  // The bones of a whale swim through the town and take no notice of the houses.
  vec4 whale(vec2 p){
    float x=mix(-118.,118.,gaze.x);
    vec2 q=(p-vec2(x,17.+2.5*sin(.8*swift)))/1.32;
    q.y-=.0035*q.x*q.x*sin(1.4*swift);
    float t=(q.x+25.)/50.;
    float back=3.2+8.2*pow(sat(t),.75)*sqrt(max(0.,1.-pow(sat(t),7.)));
    float belly=1.1+6.8*pow(sat(t),.9)*sqrt(max(0.,1.-pow(sat(t),9.)));
    float along=step(0.,t)*step(t,1.);
    float inside=along*step(q.y,back-3.)*step(-belly,q.y);
    vec3 cool=mix(dye[0],vec3(1.),.15);
    vec3 bone_=vec3(.95,.86,.68)*(.7+.3*sin(.4*q.x+swift));
    vec3 c=mix(cool,dye[1],.6)*.05;
    // Dead a long time: a chain of vertebrae, ribs that open and close, a long skull.
    float cage=smoothstep(-15.,-11.,q.x)*smoothstep(11.,8.,q.x);
    float rib=abs(fract(.36*(q.x+.09*q.y*q.y*(1.+.25*sin(1.4*swift))))-.5);
    c=mix(c,bone_,smoothstep(.2,.1,rib)*cage*step(q.y,back-4.6));
    float chain=abs(q.y-back+4.2)-1.1*(.65+.35*step(.3,fract(.62*q.x)));
    c=mix(c,bone_,ink(chain,.2)*step(q.x,11.));
    c=mix(c,bone_,smoothstep(10.,11.5,q.x)*step(.0,q.y+4.2-.12*(q.x-11.)));
    c=mix(c,bone_*.8,ink(near(q,vec2(9.,-5.4),vec2(23.,-4.4)),.8));
    // A socket with something red in it.
    vec2 e=q-vec2(14.2,-.4);
    c=mix(c,vec3(.01),ink(length(e*vec2(.8,1.)),2.1));
    c+=vec3(1.6,.12,.03)*ink(length(e),.55);
    vec2 fin=turn(.55+.45*sin(1.4*swift+1.))*(q-vec2(4.,-4.));
    float f=ink(length(vec2(fin.x*.34,fin.y+4.5)*vec2(1.6,.5)),1.7);
    c=mix(c,bone_*(.35+.65*step(.4,fract(1.1*fin.x))),f);
    // The flukes beat up and down, seen from the side.
    float beat_=5.5*sin(1.4*swift+2.2);
    vec2 tail=q-vec2(-25.,.4);
    float fluke=min(near(tail,vec2(2.,0.),vec2(-8.,5.+.6*beat_)),near(tail,vec2(2.,0.),vec2(-8.,-3.+.6*beat_)));
    f=max(f,ink(fluke,1.9-.12*abs(tail.x)));
    c=mix(c,bone_*.8,ink(fluke,1.9-.12*abs(tail.x))*(1.-inside));
    return vec4(c,max(inside,f));
  }

  uniform sampler2D stable;
  uniform float pace;
  float frame(vec2 q,float n){
    n=mod(n,16.);
    vec2 cell=vec2(mod(n,4.),floor(n/4.));
    vec2 uv=(cell+clamp(vec2(q.x,1.-q.y),.01,.99))/4.;
    return texture2D(stable,uv).a;
  }
  // One filmed tail beat of an eel (w.gaits), 25 places along the body and 16
  // moments, read by the distance swum: the wave runs from the head to the tail.
  uniform sampler2D swim;
  uniform float stroke;
  float spine(float x,float beats){
    float s=clamp((38.-x)/38.,0.,1.)*24.,t=fract(beats)*16.;
    int i=int(min(floor(s),23.)),k=int(floor(t));
    float f=s-float(i),g=fract(t),y0,y1;
    y0=mix(texelFetch(swim,ivec2(i,k%16),0).r,texelFetch(swim,ivec2(i+1,k%16),0).r,f);
    y1=mix(texelFetch(swim,ivec2(i,(k+1)%16),0).r,texelFetch(swim,ivec2(i+1,(k+1)%16),0).r,f);
    return 11.5+38.*1.25*mix(y0,y1,g);
  }
  // A long dragon: a spine that swims, scales, a mane, a head with a lamp.
  vec4 dragon(vec2 p,float beats){
    float here=spine(p.x,beats);
    float slope=spine(p.x+.5,beats)-spine(p.x-.5,beats);
    float d=(p.y-here)/sqrt(1.+slope*slope);
    float girth=2.5*smoothstep(0.,16.,p.x)*smoothstep(39.,36.,p.x);
    float body=step(abs(d),girth);
    vec2 s=vec2(p.x*.62+.5*mod(floor(d*.9),2.),d*.9);
    float scale=.45+.75*bell(4.*(length(fract(s)-vec2(.2,.5))-.4));
    vec3 c=mix(dye[2],dye[0],sat(.5+.3*d))*scale*1.1;
    c=mix(c,vec3(1.,.78,.4)*1.1,step(d,-.45*girth));
    float mane=step(girth,d)*step(d,girth+1.9*(.4+fract(.42*p.x)))*step(3.,p.x)*step(p.x,37.);
    c=mix(c,vec3(1.,.62,.2)*1.3,mane);
    vec2 h=p-vec2(38.2,spine(37.,beats));
    float skull=step(length(h*vec2(.75,1.)-vec2(.0,.3)),2.9);
    float snout=step(abs(h.y+.2),1.7-.12*h.x)*step(0.,h.x)*step(h.x,6.2);
    float jaw=step(abs(h.y+2.7+.9*sin(4.*(.72*swift))-.1*h.x),.62)*step(-.5,h.x)*step(h.x,5.2);
    float horn=step(abs(h.y-2.6-.45*(-h.x)),.55)*step(h.x,.4)*step(-6.,h.x);
    float whisk=step(abs(h.y-1.8-2.2*sin(.45*h.x+3.*(.72*swift))*sat(.2*(h.x-4.))),.4)*step(4.,h.x)*step(h.x,8.);
    float head=max(max(skull,snout),jaw);
    c=mix(c,mix(dye[2],vec3(1.,.7,.3),.5)*1.05,head);
    c=mix(c,vec3(1.,.9,.7)*1.4,max(horn,whisk)*(1.-head));
    c=mix(c,vec3(1.8,.1,.02),step(abs(h.y-1.4-.25*(h.x-1.6)),.45)*step(abs(h.x-1.6),1.5));
    // Four short legs paddle.
    float legs=0.;
    for(int i=0;i<2;i++){
      float x=12.+15.*float(i);
      float y=spine(x,beats);
      vec2 knee=vec2(x+2.4*sin(6.2832*beats+2.*float(i)),y-5.2);
      vec2 a=p-vec2(x,y-1.),b=knee-vec2(x,y-1.);
      legs=max(legs,step(length(a-b*sat(dot(a,b)/dot(b,b))),.95));
    }
    c=mix(c,dye[2]*.95,legs*(1.-body));
    return vec4(c,max(max(max(body,mane),max(head,legs)),max(horn,whisk)));
  }

  // It runs through one house after the other, there and back.
  // The legs are stepped by the ground covered, so planted hooves stay put.
  vec4 horses(vec2 p){
    float way=mod(floor(gaze.x*crossings),2.)<.5?1.:-1.,run=fract(gaze.x*crossings);
    vec2 q=vec2(p.x*way-mix(-135.,96.,run),p.y+5.);
    float ground=gaze.x*crossings*crossing;
    float n=16.*fract(ground/pace);
    vec2 a=q/vec2(62.,46.5),b=(q-vec2(-34.,3.))/vec2(56.,42.);
    float lead=step(max(abs(a.x-.5),abs(a.y-.5)),.5)*frame(a,floor(n));
    float back=step(max(abs(b.x-.5),abs(b.y-.5)),.5)*frame(b,floor(16.*fract(ground/(.9*pace)+.4)));
    vec3 coat=mix(dye[2],vec3(1.,.76,.36),.5);
    vec3 far=mix(dye[0],vec3(1.),.2)*(.5+.3*sin(8.*b.x-5.*b.y));
    float high=1.5*a.y-.29;
    vec4 c=vec4(far,back);
    c=mix(c,vec4(coat*(1.+.55*sin(9.*a.x-6.*a.y+1.5*swift)),1.),lead);
    float mane=lead*smoothstep(.62,.7,high+.5*abs(a.x-.66))*step(a.x,.76);
    c.rgb=mix(c.rgb,vec3(1.,.93,.8)*1.5,mane*step(.4,fract(9.*a.x+7.*high)));
    c.rgb*=smoothstep(.01,.02,length((vec2(a.x,high)-vec2(.845,.8))*vec2(2.,1.)));
    // Dust behind the hooves.
    float puff=noise(vec2(q.x*.35+6.*swift,q.y*.5))*smoothstep(16.,4.,q.y)*smoothstep(-52.,0.,q.x)*step(q.x,8.);
    return c+(1.-c.a)*vec4(vec3(1.,.8,.5)*.7,.8)*step(.5,puff);
  }
  vec4 serpent(vec2 p){
    float way=gaze.x<.5?1.:-1.,run=fract(gaze.x*2.);
    vec2 q=vec2(p.x*way-mix(-155.,90.,run),p.y+1.5);
    return dragon(q/1.75,gaze.x*2.*245./stroke);
  }

  void main(){
    vec2 p=stage.xy+st*stage.zw;
    int kind=int(mien.x+.5);
    vec4 c=kind==0?owl(p):kind==1?cat(p):kind==2?whale(p):kind==3?horses(p):serpent(p);
    gl_FragColor=vec4(c.rgb*c.a,c.a);
  }
`;

export function* pictures(w) {
  const stride = w.gaits.stride('trot', 0.8);
  const beat = w.gaits.beat('Anguilliform', 0.4);
  const midline = new T.DataTexture(
    Float32Array.from({ length: 25 * 16 }, (_, i) => beat.block[26 * Math.floor(i / 25) + (i % 25)]),
    25,
    16,
    T.RedFormat,
    T.FloatType,
  );
  midline.needsUpdate = true;
  const map = yield* stable(stride);
  const faces = new T.WebGLRenderTarget(768, 384, { type: T.HalfFloatType, depthBuffer: false });
  Object.assign(w.uniforms, {
    mien: uniform(new T.Vector4()),
    gaze: uniform(new T.Vector4(0, 0, 3, 1)),
    speak: uniform(0),
    stage: uniform(new T.Vector4(...plane)),
    stable: uniform(map),
    // A stride of the near horse on the plane, which a horse unit covers 24.8 of.
    pace: uniform(stride.length * 24.8),
    swim: uniform(midline),
    // One beat of the dragon on the plane: 38 units long, drawn 1.75 times.
    stroke: uniform(beat.length * 38 * 1.75),
    squint: uniform(0),
  });
  const vertex = 'varying vec2 st;void main(){st=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}';
  const scene = new T.Scene();
  const material = shader(w.uniforms, vertex, stageGLSL + faceGLSL, { depthTest: false, depthWrite: false });
  scene.add(noCull(new T.PlaneGeometry(2, 2), material));
  const eye = new T.Camera();
  w.offstage = [scene];
  return {
    faces: faces.texture,
    draw(renderer) {
      renderer.setRenderTarget(faces);
      renderer.render(scene, eye);
    },
    dispose() {
      map.dispose();
      midline.dispose();
      faces.dispose();
    },
  };
}
