import * as T from 'three';
import { uniform, shader, noCull } from '../world.js';
import { studio, backdrop, scatter, sheet } from './stage.js';
import { dreamGLSL, figures, omens } from './dream.js';
import { onSky } from './subject.js';

import { water } from './ocean.js';
import { heavens } from './sky.js';
import { hunter, hunterGLSL } from './hunter.js';
import { roost, shoaling } from './encounters.js';

// A mesh has many vertices but only one place in a figure. Run the point
// generator once per animal in a small pass and let every vertex look its
// place up. The pass sleeps with the omen.
function places(w, name, n) {
  figures(w, [name]);
  const wide = 64;
  const target = new T.WebGLRenderTarget(wide, Math.ceil(n / wide), {
    type: T.HalfFloatType,
    minFilter: T.NearestFilter,
    magFilter: T.NearestFilter,
    depthBuffer: false,
  });
  const scene = new T.Scene(),
    camera = new T.Camera();
  const material = shader(
    w.uniforms,
    'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    `${dreamGLSL}
    uniform float clock;
    void main(){
      float id=floor(gl_FragCoord.x)+${wide}.*floor(gl_FragCoord.y);
      gl_FragColor=vec4(dream(0,latent(0,id*${Math.max(1, 2048 / n).toFixed(5)},.7*clock)),0.,1.);
    }`,
    { depthTest: false, depthWrite: false, blending: T.NoBlending }
  );
  scene.add(noCull(new T.PlaneGeometry(2, 2), material));
  w.uniforms.places = uniform(target.texture);
  const { prepass, dispose } = w;
  w.prepass = (renderer, ...size) => {
    prepass?.(renderer, ...size);
    if (w.uniforms.omen.value.x <= 0) return;
    const saved = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(saved);
  };
  w.dispose = () => {
    target.dispose();
    material.dispose();
    dispose?.call(w);
  };
}
const placesGLSL = `
uniform vec4 omen;
uniform highp sampler2D places;
vec2 placeOf(int i){return texelFetch(places,ivec2(i%64,i/64),0).xy;}
`;
// The picture plane of the camera, for figures that must face the room.
const facing = `
vec3 acrossView(){return vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);}
vec3 upView(){return vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);}
vec3 towardView(){return vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]);}
`;

export function shoal(models, seed) {
  const w = studio(models, seed, 'shoal', { bloom: 0.089 });
  w.palette([0x1f6a91, 0x68fff7, 0xffa639], [0x3d47a2, 0x91e1ff, 0xff643b], [0x205770, 0x98fccd, 0xffcc59]);
  const { course, hand, tilt, space, below } = shoaling(w.design);
  const low = course === 1 && below;
  water(w, low);
  // Sea grass bends in the same current as the fish. A few fronds
  // in front of the lens give the camera translation some parallax.
  sheet(
    w,
    758,
    3,
    18,
    `
    vec3 col=hash21(vec2(id,salt))>.88?dye[2]:dye[1];
    float y=st.y;
    float width=(.076+.054*B.z)*(.12+.86*sin(pi*pow(y,.71)));
    float x=27.*(fract(id*.3471)-.5)+.74*E.x;
    float z=-13.+16.7*fract(id*.18931);
    float shore=smoothstep(2.39,6.4,abs(x));
    float h=(.49+.63*shore)*(1.71+.89*C.x+.74*F.y+.47*A.z);
    p=vec3(x,-(9.6-z)*.41-.46+y*h,z);
    // Carry roots below the frustum even on the downward pass.
    p.y-=24.*pow(max(0.,1.-y),8.);
    ${low ? 'p.y-=3.22-1.6*y;' : ''}
    p.x+=y*(.33*sin(y*4.6+swift*.74+z)+.31*C.y+.63*E.z+.21*B.x);
    p.xz+=turn(y*3.+B.w)*vec2(width*(2.*st.x-1.),0.);
    paint=col*(.004+.134*y*y)*(.66+.57*D.z)*(.8+.46*st.x);
    paint=mix(vec3(.001,.024,.059),paint,smoothstep(-16.,-1.,z));
  `
  );
  if (course === 1) {
    // Bubbles mark the eye of the current. Run the same three fields
    // as the school through the narrow wake, with a backlit rim.
    scatter(
      w,
      824,
      `
      float k=fract(.73317*id+.078*swift+.041*D.y);
      float high=k*10.-5.;
      float a=tau*fract(id*.3465)+high*.64-.84*swift+.68*B.x;
      float r=.16+.36*fract(id*.735)+.18*A.z+.097*abs(high);
      p=vec3(r*cos(a),high,r*sin(a));
      p.x+=.34*sin(high+.33*swift);
      p+=.34*C.xyz+.22*F.xyz;
      size=(.036+.088*pow(fract(.417*id),6.))*(1.04+.28*D.z);
      shape=vec2(1.13,.92);
      paint=mix(vec3(.28,.89,1.),dye[2],.31+.21*E.z);
      alpha=falloff(k)*(.34+.21*B.z+.29*lightBand(idx)+.31*lightLevel.z);
    `,
      {
        fragment: `
      float d=length(st)-.63;
      vec2 point=st-vec2(.24,.42);
      float edge=exp(-64.*d*d);
      float pearl=exp(-16.*dot(point,point));
      gl_FragColor=vec4(paint,(edge*.32+.81*pearl)*alpha);
    `,
      }
    );
  }
  w.uniforms.currentPlan = { value: new T.Vector4(course, hand, tilt, space) };
  // Small fish have one good trick. When a shark comes for them the whole
  // school closes up into a single great fish, with one golden fish for its
  // eye, and it is the shark that has to run.
  places(w, 'greatfish', 1536);
  omens(w, { rest: 30, first: 13, rise: 2.8, hold: 7.5, fall: 2.6 });
  hunter(w, hand, facing);
  const school = `
    ${placesGLSL}
    ${facing}
    ${hunterGLSL}
    uniform vec4 currentPlan;
    // Where this fish belongs in the great one, and which way that swims.
    vec3 joinFish(out vec3 heading,out vec2 q){
      float hand=currentPlan.y;
      q=placeOf(idx);
      if(idx==0)q=vec2(.6,.11);
      else{
        vec2 e=q-vec2(.6,.11);
        q+=e*(sqrt(dot(e,e)+.0165)/max(length(e),.001)-1.);
      }
      // It shows the shark its mouth.
      float gape=.5*smoothstep(2.3,3.1,omen.y)*smoothstep(6.6,5.4,omen.y)*(.72+.28*cos(7.*omen.y));
      float lip=q.y+.1,jaw=gape*max(0.,q.x-.42);
      if(idx!=0&&q.x>.42)q.y+=(lip<0.?-1.:1.)*jaw*smoothstep(.55,0.,abs(lip)-jaw*.3);
      float beatTail=3.1*omen.y;
      float bend=sq(max(0.,.75-q.x))*.17;
      float yaw=bend*sin(beatTail+2.2*q.x);
      vec3 v=vec3(q.x,q.y*(1.+.05*sin(beatTail*.5)),yaw+.34*(fract(id*.7237)-.5)*sqrt(max(0.,1.-sq(q.x*1.05)))*(1.-smoothstep(.1,.45,abs(q.y))));
      float s=3.35;
      vec3 across=acrossView()*hand;
      vec3 centre=across*(-2.4+.46*omen.y)+upView()*(.2+.24*sin(.9*omen.y))+towardView()*1.1;
      heading=normalize(across-towardView()*.55*sq(max(0.,.75-q.x))*cos(beatTail+2.2*q.x));
      return centre+s*(across*v.x+upView()*v.y+towardView()*v.z)+.05*E.xyz;
    }
    vec3 trackFish(float a,float layer,float shell){
      float ring=3.45+1.4*C.y+.57*B.x+.69*shell+.42*movement.y+.33*wash.z +(.147*mass.x+.029*tideIn.x)*layer;
      vec3 q;
      if(currentPlan.x<.5){
        q=vec3(ring*cos(a),0.,ring*sin(a));
        q.y=(.97+.71*movement.x)*sin(2.*a+swift*.36)+
          .51*sin(3.*a+.52*swift)+1.36*layer;
        q.x+=1.33*sin(swift*.28+layer*.34);
      }else if(currentPlan.x<1.5){
        // A vortex with an open core. Two waves climb the column while
        // the camera glides under the rim looking up at the light.
        float y=2.24*layer+.66*sin(2.*a+1.87*layer-.43*swift);
        float radius=max(.8,1.37+.34*ring+.58*y+.19*y*y+currentPlan.w);
        q=vec3(radius*cos(a),y,radius*sin(a));
        q.x+=.39*sin(y+.33*swift);
      }else{
        // Two gyres meet nose to tail, one passing behind the other.
        float halfSide=mod(id,2.)*2.-1.;
        float radius=max(.46,1.94+.50*(ring-3.45));
        float y=1.14*layer+.82*sin(2.*a+.24*swift)+.48*movement.x;
        q=vec3(halfSide*(2.07+currentPlan.w+radius*cos(a)),y,
          1.39*radius*sin(a)+halfSide*(.76+.51*sin(.38*swift)));
        q.y+=.71*halfSide*sin(.31*swift+1.12);
      }
      q.x*=currentPlan.y;
      q.yz=turn(.24*movement.y+.14*layer)*q.yz;
      q.xy=turn(.19+currentPlan.z+.22*movement.z+.12*reverb.x)*q.xy;
      return q;
    }
    vec3 swim(vec3 local){
      float t=fract(id*.618034)*tau+swift*(currentPlan.x<.5?.347:.382)+.37*A.z+.21*E.w;
      float layer=.53*D.x+.41*B.w+.46*A.x;
      float shell=sin(lens.w+2.47*layer)+.67*E.z;
      // A bow wave splits a school by depth. Each side banks into
      // the gap and snaps its tail, preserving the body/fin joint.
      vec3 dart=chordAt(.48+.34*sin(t)+.12*layer,t/tau);
      layer+=.18*dart.x*sin(2.*t+2.*layer);
      t+=.041*dart.y;
      vec3 path=trackFish(t,layer,shell);
      vec3 dir=normalize(trackFish(t+.015,layer,shell)-path);
      vec2 inFish=vec2(0.);
      float joined=0.;
      if(omen.x>0.){
        float wait=.38*fract(id*.7548);
        joined=smoothstep(wait,wait+.62,omen.x);
        vec3 heading;
        vec3 seat=joinFish(heading,inFish);
        // They circle in, so that the school folds instead of shrinking.
        vec3 swirl=cross(towardView(),seat-path);
        vec3 fly=normalize(seat-path+.6*swirl+.001);
        path=mix(path,seat,joined)+swirl*.55*joined*(1.-joined);
        dir=normalize(mix(mix(dir,fly,sin(pi*joined)*.8),heading,joined*joined));
        // Until then they give the shark room.
        vec3 off=path-hunterSeat();
        path+=normalize(off+.001)*2.2*exp(-.14*dot(off,off))*(1.-joined)*step(-.5,-hunt.w);
      }
      vec3 side=normalize(cross(dir,vec3(0.,1.,0.)));
      vec3 up=cross(side,dir);
      float scale=.247+.082*A.x+.056*D.w+.054*F.x;
      scale=mix(scale,idx==0?.62:.27+.05*F.x,joined);
      float strength=beat(idx);
      // Water carries the school on the longer envelopes. A short
      // attack travels down the fish, with the strongest flex at the tail.
      float phase=swift*11.9+id*.7+1.3*C.x;
      float flap=sin(phase+local.x*5.+1.67*dart.z);
      float flex=.133+.08*strength+.04*B.y+.096*punch.y+.056*inflect.z;
      local.z+=flap*flex*(.047+sq(local.x+.16));
      float roll=.57*dart.z*cos(t)+.13*sin(phase*.32)+.14*lean.y+.078*inflect.x;
      local.yz=turn(roll)*local.yz;
      vec3 fish=dir*local.x+up*local.y+side*local.z;
      float waver=.093*strength+.078*mass.y+.039*wash.w+.046*sin(t*3.+.5*swift);
      float bright=hash21(vec2(id,62.6));
      vec3 pigment=mix(dye[0],dye[1],sat(.37+.53*B.z+.47*D.z+.27*E.y));
      if(currentPlan.x>1.5&&mod(id,2.)==0.)pigment=mix(pigment,dye[2],.47+.18*F.z);
      if(bright>.883)pigment=dye[2];
      if(joined>0.){
        // A dark back, a bright belly and one eye.
        vec3 coat=mix(dye[1]*1.25,dye[0]*.62,smoothstep(-.34,.3,inFish.y+.07*sin(9.*inFish.x)));
        if(inFish.x<-.5||abs(inFish.y)>.44)coat=mix(coat,dye[2],.55);
        if(idx==0)coat=dye[2]*1.6;
        pigment=mix(pigment,coat,joined*.86);
      }
      paint=pigment*(.91+.31*F.w);
      alpha=mix(smoothstep(-8.,4.7,path.z),1.,joined);
      return path+(waver+.24)*(1.-.88*joined)*E.xyz+fish*max(scale,.135);
    }
  `;
  sheet(
    w,
    1536,
    10,
    7,
    `
    float tail=st.x;
    float height=(.036+.151*pow(max(0.,sin(pi*tail)),.79)*(1.26-.84*tail))*smoothstep(-.019,.09,tail);
    float a=st.y*tau;
    vec3 body=vec3(-.76*tail,height*sin(a),.51*height*cos(a));
    p=swim(body);
  `,
    {
      code: school,
      fragment: `
    vec3 n=normalize(cross(dFdx(at),dFdy(at)));
    vec3 key=normalize(vec3(.36+.32*inflect.x,1.,.36+.28*inflect.w));
    float flash=pow(sat(dot(n,normalize(normalize(cameraPosition-at)+key))),21.);
    float stripe=bell(9.*sin(st.y*tau));
    float scales=sin(51.*st.x+3.*cos(13.*st.y));
    vec3 lit=paint*(.29+.92*sat(dot(n,key))+.26*stripe+.12*scales);
    float eye=length(vec2(st.x-.138,(abs(st.y-.5)-.45)*2.5));
    // A broken band of light brushes the scales across the school,
    // leaving the group free to turn slowly on the longer envelopes.
    float ray=bell(2.41*sin(.62*at.x+.88*at.y+.71*at.z-.76*swift+.57*inflect.y));
    float silver=bell(12.8*(abs(st.y-.5)-.242-.028*sin(4.5*st.x)));
    lit+=vec3(.56,1.,1.)*(flash*.65+(.076+.16*lightLevel.z)*ray*(.49+.51*stripe));
    lit+=vec3(.55,.89,1.)*silver*ray*(.09+.46*lightLevel.x)*smoothstep(.11,.23,st.x);
    lit*=1.-.91*(1.-smoothstep(.047,.065,eye));
    gl_FragColor=vec4(mix(vec3(.007,.071,.113),lit,.19+.81*alpha),1.);
  `,
    }
  );
  sheet(
    w,
    1536,
    1,
    4,
    `
    float h=st.y*2.-1.;
    vec3 fin=vec3(-.722-st.x*(.144+.179*abs(h)),h*(.034+(.133+.041*punch.y)*st.x),0.);
    p=swim(fin);
    paint*=.67;
  `,
    { code: school }
  );
  w.updates.push(() => {
    const v = w.movement.pose,
      t = hand * ((course === 2 ? 0.23 : 0.45) * Math.sin(0.166 * w.time) + 0.46 * v[4]),
      rise = course === 1 ? (low ? -3.88 : 4.8) + 1.16 * Math.sin(0.205 * w.time) : 0.54;
    w.view(
      [9.56 * Math.sin(t), rise + 0.7 * v[5], 9.56 * Math.cos(t)],
      [hand * (0.54 * Math.sin(w.time * 0.28) + 0.32 * v[7]), 0.11 * v[5], 0],
      38.7 + 4.71 * v[6],
      1.44
    );
  });
  return w;
}
export { garden } from './calyx.js';
// A flock over a tidal inlet. Refraction distorts the reflected ridges
// much more than the sun's vertical streak on the water.
export function murmuration(models, seed) {
  const w = studio(models, seed, 'murmuration', { bloom: 0.075 });
  const cove = roost(w.design);
  const { light, flock, lighthouse, sun, speed, season } = cove;
  w.uniforms.cove = { value: new T.Vector4(light, flock, sun, lighthouse) };
  w.uniforms.migration = { value: new T.Vector2(speed, season) };
  places(w, 'falcon', 6272);
  omens(w, { rest: 33, first: 14, rise: 3, hold: 7.2, fall: 3.4 });
  const formation = 'uniform vec4 cove; uniform vec2 migration;';
  if (light === 2) w.palette([0x141244, 0x3d4788, 0x7acbd7], [0x17143d, 0x505293, 0x87bfe5]);
  else if (light === 1) w.palette([0x1a4282, 0xf2a79f, 0xffdf82], [0x236979, 0xd686b8, 0xffe392]);
  else
    w.palette([0x423372, 0xe66958, 0xffc060], [0x254576, 0xa6538f, 0xffbc78], [0x20284b, 0xff7257, 0xffdda2]);
  backdrop(
    w,
    `${heavens}
    ${formation}
    // One silhouette and one slowly turning light are shared by
    // sky and water. The broken reflection uses the same lens.
    vec3 headland(vec3 sky,vec2 p,float shore){
      vec2 q=vec2(p.x-cove.w,p.y-shore);
      float h=q.y, x=abs(q.x);
      float rock=(.031+.019*noise(vec2(p.x*129.,salt)))*bell(12.9*q.x);
      float stone=1.-smoothstep(rock,rock+.001,h);
      vec3 dark=vec3(.004,.006,.019);
      sky=mix(sky,dark,stone);
      if(h<.16&&x<.025){
        float width=.017-.077*h;
        float deck=1.-smoothstep(.0016,.0024,abs(h-.112));
        float roof=.015*(1.-smoothstep(.126,.139,h));
        float hull=max(h<.113?width:h<.125?.009:roof,.016*deck);
        float enamel=.34+.45*step(.063,h)*(1.-step(.093,h));
        vec3 wall=mix(dark,vec3(.092,.074,.119),enamel*sat(.61-29.*sign(cove.w)*q.x));
        if(h>.111)wall=dark;
        float pane=bell(517.*(q.x+.002*sign(cove.w)))*(bell(386.*(h-.057))+.93*bell(386.*(h-.099)));
        wall+=vec3(.52,.34,.17)*pane;
        if(h<.139)sky=mix(sky,wall,1.-smoothstep(hull-.0008,hull+.0007,x));
      }
      vec2 lamp=q-vec2(0.,.119);
      float beam=sin(.49*swift+.43*migration.y+.09*tideOut.w);
      float cone=bell((lamp.y+.03*lamp.x)/(.003+.061*x))*smoothstep(0.,.046,beam*lamp.x);
      cone*=abs(beam)*bell(2.47*x);
      float glow=bell(61.*length(lamp));
      vec3 amber=vec3(1.,.62,.23);
      float beamWidth=1.-smoothstep(.003,.005,abs(lamp.y));
      float lens=beamWidth*(1.-smoothstep(.006,.009,x));
      sky+=amber*(.32*cone+glow*(.28+.096*mass.z)+lens*.91+1.37*bell(271.*length(lamp)));
      return sky;
    }
    vec3 sky(vec3 ray,vec2 xy){
      vec2 uv=ray.xy/abs(ray.z);
      bool night=cove.x==2.;
      vec2 sun=vec2(cove.z+.046*lens.x,(night?.093:-.026)+.022*movement.x);
      vec2 p=uv;
      float shore=-.186+.009*sin(4.*uv.x);
      float depth=shore-p.y;
      float facet=0.;
      if(depth>0.){
        vec2 sea=vec2(uv.x,1.)/max(.084,depth+.08);
        vec4 a=fieldAt(neuralA,field2,8,sea*vec2(2.,4.)+.14*swift);
        // Wing beats spread through the flock as the wind wrinkles
        // the water under it. The shoreline stays attached.
        facet=noise(sea*vec2(2.1,15.)+.46*a.xz+clock*.57+.69*strain().zy*a.zx);
        p.y=2.*shore-p.y+(.023+.017*mass.y)*(facet-.39)+.011*a.z;
        p.x+=.032*a.x+.061*facet-.023;
      }
      float h=sat((p.y+.127)*1.73);
      vec3 color=mix(dye[2],dye[1],smoothstep(.05,.46,h));
      color=mix(color,dye[0],smoothstep(.23,1.,h));
      float d=length(p-sun);
      vec2 q=(p+vec2(.007*clock,0.))*vec2(6.5,34.)+salt;
      vec4 clouds=fieldAt(neuralA,field3,8,q*.45);
      float cloud=fbm(q+clouds.xz*(.46+.16*strain().y)+fbm(q*.54)+vec2(.119*lean.y,.147*mass.x));
      cloud+=.053*wash.z*clouds.z+.048*reverb.x*clouds.y;
      if(night){
        color+=vec3(.093,.17,.29)*bell(d*4.3);
        float stars=pinpoints(p*47.,.21)+.52*pinpoints(p*112.,.127);
        color+=vec3(.74,.82,1.)*stars*smoothstep(-.01,.28,p.y);
      }else color+=vec3(.51,.23,.074)*bell(d*4.3);
      color=mix(color,dye[0]*.6,smoothstep(.56,.84,cloud)*.71*smoothstep(-.08,.193,p.y));
      float r=night?.047:.064+.009*migration.y;
      float disk=1.-smoothstep(r-.0008,r+.0005,d);
      if(night){
        vec2 moon=(p-sun)/r;
        float day=smoothstep(-.036,.036,dot(moon,vec2(.92,.4))+.52+.46*migration.y);
        vec3 phase=mix(vec3(.072,.116,.24),vec3(.72,.93,1.24)*(.84+.64*noise(8.*moon)),day);
        color=mix(color,phase,disk);
      }else color+=disk*vec3(2.3,2.,.97);
      // Successive silhouettes pick up less sunlight near the viewer.
      // Above the highest possible summit all five layers are hidden.
      if(p.y < .1) for(int j=0;j<5;j++){
        float i=float(j);
        float k=p.x+salt+i*5.+.024*lens.x*i;
        float valley=.064*bell((p.x-sun.x)*4.);
        float hill=.138*fbm(vec2(k*(8.-i*.62),salt))+.047*noise(vec2(k*21.,i));
        float y=-.116-.038*i+hill-valley+.028*sin(k*13.);
        vec3 tint=mix(dye[0]*.41,dye[1],.67-.147*i)*pow(.67,i);
        tint+=dye[2]*.162*bell((p.x-sun.x)*4.)/(1.+i);
        color=mix(color,tint,1.-smoothstep(y-.0015,y,p.y));
      }
      if(night || cove.x==1.)color=headland(color,p,shore);
      if(depth>0.){
        float shine=bell((p.x-sun.x)*10.);
        float ripple=bell((p.x-sun.x)*21.);
        color=mix(color*.43,dye[0]*.23,sat(depth*2.1));
        // Break the reflection on cymbal hits. The bass carries the longer
        // streak just below the sun and the flock keeps its slow spiral.
        float sparkle=glintHit.z*smoothstep(.46,.72,facet);
        color+=dye[2]*shine*(.11+facet*facet*(ripple+.17)*1.18);
        color+=dye[2]*bell((p.x-sun.x)*5.3)*(.124*sparkle+.088*glintHit.x*facet);
        color*=.63+.52*facet;
      }
      return color;
    }`
  );
  sheet(
    w,
    6272,
    4,
    1,
    `
    float s=2.*st.x-1., bend=abs(s);
    float group=fract(id*.618033);
    float turn1=swift*.32*migration.x;
    float q=(group-.5)*6.7+.59*A.y;
    float swirl=turn1+.58*q+.78*movement.y+.27*wash.y;
    float arc=.53*turn1+.61*q;
    float width=.51+.42*cos(arc*2.6+turn1)+.24*beat(idx)+(.142*punch.x+.168*mass.x)*bell(2.4*sin(q+turn1));
    vec2 eddy=turn(swirl*1.91)*vec2(A.x+.74*E.y,B.z+.67*C.z);
    float x=1.77*q+.94*sin(1.6*swirl)+.67*B.x+width*eddy.x;
    float y=.69+1.07*sin(swirl)+.62*cos(1.73*arc)+.39*cos(3.5*arc+movement.x);
    y+=width*eddy.y+.31*D.y+.18*B.z+.44*movement.w;
    float z=-2.16+1.93*cos(swirl)+1.48*C.x+1.1*E.z+A.z;
    // The split and reunion come from one continuous phase. Every
    // bird keeps its identity through the crossing of the two streams.
    if(cove.y==1.){
      float wing=mod(id,2.)*2.-1.;
      float track=wing*.81*q+turn1+.31*tideOut.x;
      x=1.79*q+1.1*sin(track)+.71*width*eddy.x+.29*B.x;
      y=.53+wing*(.64+.54*sin(turn1*.51))+.97*sin(track)
        +.27*D.y+.47*movement.w+.71*width*eddy.y;
      z+=1.12*wing*cos(track);
    }else if(cove.y==2.){
      float angle=group*tau+.93*turn1+.19*A.y;
      float wheel=1.+.17*sin(3.*angle-.74*turn1)+.12*tideOut.y;
      x=(3.74+.32*movement.z)*cos(angle)*wheel+.72*width*eddy.x+.72*B.x;
      y=.66+1.94*sin(angle)*wheel+.53*cos(2.*angle+turn1)
        +.27*movement.w+.39*D.y+.81*width*eddy.y;
      z=-2.64+2.12*cos(angle+.47*turn1)+1.56*C.x+1.36*E.z+.77*A.z;
    }
    // In a wheel the first and last birds are neighbours. Pass a
    // closed wave around the rim, or part the two streams in flight.
    vec3 gust=chordAt(cove.y==2.?.5+.5*cos(tau*group):group,group);
    float front=group*tau-turn1;
    x+=.24*gust.x*eddy.x+.17*strain().x*cos(front);
    y+=.22*gust.x*eddy.y+.33*gust.y*sin(arc*2.)+
      (.22*strain().y+.084*inflect.y)*sin(front);
    vec3 focal=vec3(x,y,z);
    float joined=0.;
    if(omen.x>0.){
      // At a peak the flock closes up into one great bird. It beats its
      // wings over the water a few times and comes apart again.
      float hand=mod(omen.z,2.)*2.-1.;
      float wait=.4*fract(id*.7548);
      joined=smoothstep(wait,wait+.6,omen.x)*step(.05,fract(id*.3819));
      vec2 q=placeOf(idx);
      float span=abs(q.x);
      float stroke=1.55*omen.y;
      float raise=sin(stroke-1.15*span);
      vec3 g=vec3(q.x*(1.-.16*span*sq(raise)),q.y,(.16+.62*raise)*pow(span,1.4));
      g+=.028*vec3(eddy.x,eddy.y,E.z);
      g.xz=turn(-.3*hand)*g.xz;
      g.yz=turn(-.8)*g.yz;
      g.xy=turn(-.52*hand)*g.xy;
      vec3 seat=vec3(hand*(-2.4+.44*omen.y),.72+.09*omen.y-.2*sin(stroke+.5),-1.5)+3.15*g;
      vec3 swirl=vec3(-(seat-focal).y,(seat-focal).x,.4);
      focal=mix(focal,seat,joined)+.5*hand*swirl*joined*(1.-joined);
    }
    float flap=sin(12.*swift+id*6.7+.42*B.w+3.*beat(idx)+1.83*gust.z);
    float wings=.62+.46*A.x+.23*F.y;
    float tip=.77*flap*bend+.52*sin(bend*pi);
    vec3 bird=vec3(s,tip+.22*st.y*(1.-.79*bend),st.y*.44*(1.-bend));
    bird.yz=turn(.58*D.x)*bird.yz;
    bird.xy=turn(.43*cos(swirl)+.61*B.z+.11*inflect.y)*bird.xy;
    bird.xz=turn(.17*E.z+.54*cos(swirl))*bird.xz;
    p=focal+bird*(.053+.039*wings)*(1.-.12*joined);
    paint=mix(vec3(.006,.004,.018),dye[0]*.13,sat(.19-.091*z)*(1.-joined));
  `,
    { code: formation + placesGLSL }
  );
  w.updates.push(() => {
    const v = w.movement.pose;
    w.view(
      [1.7 * Math.sin(w.time * 0.16) + 0.67 * v[4], 0.06 + 0.43 * v[5], 10.84 + 0.77 * v[6]],
      [0.61 * v[4], 0.29 + 0.176 * v[5], 0],
      35.2,
      1.47
    );
  });
  w.hero = () => {
    const { lens, movement } = w.uniforms,
      night = light === 2;
    const y = (night ? 0.093 : -0.026) + 0.022 * movement.value.x;
    return onSky(w, sun + 0.046 * lens.value.x, y, night ? 0.047 : 0.064 + 0.009 * season);
  };
  return w;
}
