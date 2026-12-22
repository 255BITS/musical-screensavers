import * as T from 'three';
import { Parts, brass, lit, RIGHT } from '../craft.js';
import { TAU } from '../random.js';
import { uniform, shader, noCull } from '../world.js';
import { studio, backdrop, scatter, sheet, additive, linePerch } from './stage.js';
import { dreamGLSL, figures, omens } from './dream.js';

import { water } from './ocean.js';
import { heavens } from './sky.js';
import { procession, roost, caravan, altitude, shoaling } from './encounters.js';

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

export function medusa(models, seed) {
  const w = studio(models, seed, 'medusa', { bloom: 0.143 });
  w.palette([0x2862f8, 0xb54dea, 0xffac5b], [0x544bfb, 0xf043a8, 0xffcd70], [0x324df7, 0x32f7f8, 0xffae97]);
  water(w, true);
  const parade = procession(w.design);
  const { duet, side, height, spacing, lag, swing } = parade;
  // Keep the phase lock in the pose, so the other jelly's tentacles
  // and crest follow it with the exact same delay.
  w.uniforms.duet = { value: new T.Vector4(duet ? side : 0, height, spacing, lag) };
  w.uniforms.listing = { value: swing };
  // The rim, gastric lobes and oral arms share a pulse and a moving
  // attachment frame. Each filament keeps its own lag and tip curl.
  const pose = `
    uniform vec4 duet;
    uniform float listing;
    vec3 center;
    mat2 tilt;
    float scale,flex,radius,phase,vital,seat;
    float squeeze(float u) {
      vec4 kick=excitationAt(0.,.48*u);
      return .041*kick.r+.094*shareOf(kick,seat)+.032*kick.g;
    }
    vec3 hue;
    void animal(int n){
      readFields(n*57+12);
      float i=float(n);
      seat=.382*i;
      phase=(2.16+.19*sin(i*6.32+salt))*swift+i*2.5+1.44*A.z+.51*F.w;
      bool partner=duet.x!=0.&&n==1;
      if(n==0||partner) {
        float offset=partner?duet.w:0.;
        phase=(2.02+.18*cos(salt))*swift+.97*listing+.41*tideIn.x-offset;
      }
      vital=.71*beat(n)+.28*mass.x+.15*punch.x;
      flex=.5+.5*sin(phase+.31*sin(.74*phase)+.16*inflect.x);
      radius=1.12+.087*C.z-.253*flex-.109*vital-.071*punch.w;
      center=vec3(.53*sin(.41*swift+i*3.)+.38*A.x+.23*movement.x,
        .91+.37*sin(.57*swift+i)+.21*A.y+.166*cos(phase)+.14*lift+.095*wash.z,
        .39*sin(.26*swift)+.56*A.z);
      scale=1.218+.071*D.y;
      if(partner) {
        center=vec3(duet.x*(duet.z-.83)+.47*sin(.41*swift-duet.w)+.23*movement.x,
          .48+duet.y+.33*sin(.57*swift-duet.w)+.15*cos(phase)+.18*lift,
          -.92+.34*sin(.26*swift-duet.w)+.35*C.w);
        scale=.94+.08*B.z;
      }else if(n>0){
        float age=fract(.618*i+.019*swift);
        center+=vec3((n%2==1?1.:-1.)*(3.82+4.1*fract(.117*i)+.88*B.w),
          -7.8+14.*age,-2.5-.91*i+1.13*E.y);
        scale=(.56+.34*fract(i*.715)+.21*B.z)*falloff(age)+.0001;
      }
      if(n==0)center.x-=duet.x*1.01;
      float leanAngle=partner?-.29*duet.x:.09*listing;
      tilt=turn(leanAngle+.32*sin(.41*swift+1.37*i)+.24*movement.y+.13*E.w+.134*wash.y);
      hue=mix(dye[0],dye[1],sat((partner?.24:.65)+.4*C.w+.26*E.x+.13*movement.z+.19*wash.x));
    }
    vec3 ocean(vec3 pt){
      pt.xy=tilt*pt.xy;
      pt.yz=turn(.094+.16*D.x)*pt.yz;
      return center+scale*pt;
    }
    float frill(float a){
      float curl=partAt(2.,.31+.27*cos(a),a/tau);
      return .064*sin(12.*a+phase+1.33*curl)+.024*cos(29.*a+swift*3.)+.04*curl;
    }
  `;
  sheet(
    w,
    14,
    128,
    28,
    `
    animal(idx);
    float a=st.x*tau, v=st.y*1.72;
    float r=sin(v)*radius*(1.+.031*cos(12.*a)*st.y);
    float y=.13+cos(v)*(.76+.21*flex+.129*vital)+pow(st.y,7.)*frill(a);
    // A kick passes through the umbrella into the frill. Keep the
    // animal's centre and the existing beat of its swimming stroke.
    float muscle=squeeze(st.y);
    r*=1.-muscle;
    y+=1.35*muscle*cos(v);
    p=ocean(vec3(r*cos(a),y,r*sin(a)));
    paint=mix(hue,dye[2],.094+.61*st.y*st.y);
    alpha=.79+.2*vital;
  `,
    {
      code: pose,
      material: additive,
      fragment: `
    vec3 n=normalize(cross(dFdx(at),dFdy(at)));
    float edge=sq(1.-sat(abs(dot(normalize(cameraPosition-at),n))));
    float ribs=pow(.5+.5*cos(12.*tau*st.x+st.y*.37),17.);
    vec2 alveoli=vec2(st.x*72.,st.y*19.);
    alveoli.x+=floor(alveoli.y)*.5;
    float spot=bell(6.*length(fract(alveoli)-.5))*smoothstep(.51,.93,st.y);
    float rim=bell((st.y-.976)*66.)+.25*bell((st.y-.892)*112.);
    float cells=fbm(at.xy*9.+at.z*3.);
    float spiral=bell(8.2*sin(3.*st.x*tau-1.41*swift+4.72*st.y+.37*inflect.z));
    float pulse=bell(12.*(st.y-fract(.49*swift+.049*inflect.x)))*falloff(st.y);
    float shine=.061+.32*edge+.16*ribs+.087*cells+1.18*rim+.69*spot;
    shine+=.29*spiral*(.33+lightLevel.z)*st.y+.46*lightLevel.w*pulse*(.21+ribs+edge);
    gl_FragColor=vec4(paint+vec3(.18,.1,.09)*rim,shine*alpha);
  `,
    }
  );
  // Four translucent horseshoe-shaped gonads just below the umbrella.
  sheet(
    w,
    14 * 4,
    38,
    6,
    `
    int lobe=idx%4;
    animal(idx/4);
    float a=st.x*5.4-2.7, r=.146+.052*st.y;
    vec2 top=turn(float(lobe)*.5*pi+swift*.128)*vec2(.28+r*cos(a),r*sin(a))*radius;
    p=ocean(vec3(top.x,.42+.13*flex-.15*cos(a),top.y));
    paint=mix(hue,dye[2],.74);
    alpha=.47*falloff(st.x);
  `,
    { code: pose, material: additive }
  );
  sheet(
    w,
    14 * 32,
    2,
    55,
    `
    int j=idx%32;
    float strand=float(j);
    vec4 driftA=A,driftB=B,coil=C,driftF=F;
    animal(idx/32);
    bool veil=j<8;
    float a=tau*(veil?strand/8.:(strand-8.)/24.);
    float age=st.y, lag=phase-age*(4.8+1.5*coil.w);
    float r=veil?.37:radius*.976*(1.-squeeze(1.));
    float y=veil?.21:frill(a);
    float d=(veil?2.24:2.65)+.54*driftF.x+.29*driftB.y;
    float side=st.x*2.-1.;
    float folds=sin(31.*age+.79*lag+a*3.);
    float wisp=veil?(.066+.084*age)*(1.18+.47*folds): .013;
    r*=1.-.31*age+.11*sin(lag)*age;
    float sway=age*(.19+.18*movement.y+.09*beat(j));
    vec2 tail=vec2(r*cos(a),r*sin(a))+
      sway*vec2(cos(lag+.7*a),sin(lag+driftA.z))+
      age*vec2(.27*driftA.x+.31*coil.z+.126*folds+.15*reverb.x,.24*driftB.w+.31*coil.y);
    vec4 impulse=excitationAt(veil?1.:2.,.19+.74*age+.068*coil.y);
    // The veil turns, then a ripple pulls the fine threads outwards.
    float reach=shareOf(impulse,a/tau);
    tail+=turn(a)*vec2(.14*impulse.g+.14*reach,(veil?.34:.18)*reach)*smoothstep(0.,.43,age);
    tail.x+=side*wisp*(1.-.69*age);
    tail.y+=veil?.13*folds:0.;
    p=ocean(vec3(tail.x,y-age*d,tail.y));
    float hot=bell((age-fract(.54*swift+.081*strand))/.081);
    paint=mix(hue,dye[2],sat((veil?.29:.71)+.17*hot+.097*inflect.z+.088*impulse.a));
    alpha=(veil?.176:.474)*(.74+.29*driftF.y)*shimmer(hot+lightBand(j))*(.94+.85*hot*lightLevel.y)*(1.-smoothstep(.51,1.,age));
  `,
    {
      code: pose,
      material: additive,
      fragment: `
    gl_FragColor=vec4(paint,alpha*(.75+bell((st.x-.11)*8.)+.44*bell((st.x-.91)*8.)));
  `,
    }
  );
  // Bioluminescent plankton roll away in small vortex rings behind
  // each contraction. Phases wrap while the wake is transparent.
  scatter(
    w,
    duet ? 8128 : 4736,
    `
    vec4 dust=A, saltWater=C,glow=F;
    float thread=fract(.712815*id+.033*dust.y);
    float arc=tau*thread;
    int channel=(idx/2+idx%2*5)%12;
    int leader=${duet ? 'idx%2' : '0'};
    animal(leader);
    float t=fract((phase-1.17)/tau+.21*dust.x+.097*saltWater.y);
    float swirl=4.91*t+2.64*dust.z+.72*tideOut.y;
    // Turn a run through one sector of a ring before the wake diffuses.
    float spin=partAt(1.,t,thread+.5*float(leader));
    swirl+=1.03*spin;
    arc+=.21*spin*t;
    float tone=lightBand(channel);
    float scaleRing=1.031+.24*t+.41*t*t;
    float dist=radius*scaleRing+.29*t*cos(swirl)+.092*glow.x;
    float y=-1.97*t+.41*t*sin(swirl)+.57*t*dust.y+.147*glow.z;
    p=ocean(vec3(dist*cos(arc),y,dist*sin(arc)));
    p.xz+=t*t*(.46*saltWater.zw+.32*tideOut.zw);
    paint=mix(hue,dye[2],sat(.351+.29*dust.y+.23*tone));
    size=(.009+.016*fract(id*.3817)+.01*glow.y)*scale;
    alpha=falloff(t)*(1.-t*t)*max(0.,.105+.127*glow.z+.217*tone+.153*glintHit.z);
  `,
    { points: true, code: pose }
  );
  visitor(w, duet ? side : 1);
  w.updates.push(() => {
    const t = w.time,
      v = w.movement.pose;
    w.view(
      [1.59 * Math.sin(t * 0.173) + 1.12 * v[4], 0.81 * v[5] - 0.38, 8.44 + 0.5 * v[6] + (duet ? 0.69 : 0)],
      [0.66 * v[7], 0.061 + 0.14 * v[5] + 0.26 * Math.sin(0.57 * t) + 0.085 * Math.cos(t * 2.16), 0],
      41.3,
      1.09
    );
  });
  return w;
}

// Something old comes through the bloom. At a peak the plankton gathers into
// a sea turtle that rows across the frame, and its wake keeps glowing.
function visitor(w, side) {
  figures(w, ['turtle']);
  omens(w, { rest: 32, first: 13, rise: 2.6, hold: 8.5, fall: 3.2 });
  const code = /* glsl */ `
    ${dreamGLSL}
    float hand(){return ${side.toFixed(1)}*(mod(omen.z,2.)*2.-1.);}
    float stroke(){return 1.9*omen.y;}
    vec3 centre(){
      float along=-3.9+.78*omen.y;
      return vec3(hand()*along,.45+.4*along+.13*sin(stroke()+.6),1.);
    }
    // Seen from above and a little behind, banking with every stroke.
    vec3 bank(vec3 g){
      g.yz=turn(-.62+.12*sin(stroke()*.5))*g.yz;
      g.xy=turn(.26+.1*sin(stroke()*.5+.7))*g.xy;
      g.x*=hand();
      return centre()+1.62*g;
    }
    // From the flat drawing to a swimming animal.
    vec3 swim(vec2 q){
      float y=abs(q.y),row=stroke();
      // The front flippers pull down and back, the rear ones steer.
      float front=smoothstep(.3,.95,y)*step(-.3,q.x);
      float rear=smoothstep(.18,.5,y)*step(q.x,-.42);
      vec2 r=vec2(q.x/.62,q.y/.4);
      vec3 g=vec3(q,.3*sqrt(max(0.,1.-dot(r,r))));
      g.z+=front*(.62*sin(row-.9*y)+.1);
      g.x+=front*.2*cos(row-.4);
      g.z+=rear*.16*sin(row+2.);
      return bank(g);
    }
    float gather(float id){float lag=.36*fract(id*.7548);return smoothstep(lag,lag+.64,omen.x);}
  `;
  // A dark body first, so that the animal hides the jellies it passes.
  scatter(
    w,
    1500,
    /* glsl */ `
    if(omen.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,99.);}
    else{
      vec2 q=dream(0,latent(0,id*3.731,1.1*clock));
      vec2 r=vec2(q.x/.62,q.y/.4);
      p=swim(q)-.05*vec3(0.,0.,1.);
      size=dot(r,r)<1.?.17:.085;
      paint=mix(vec3(.004,.05,.085),vec3(.01,.14,.17),fract(id*.532));
      alpha=.5*sq(gather(id));
    }
  `,
    { glow: false, order: 6, code, fragment: 'float r2=dot(st,st);gl_FragColor=vec4(paint,alpha*smoothstep(1.,.2,r2));' }
  );
  scatter(
    w,
    7600,
    /* glsl */ `
    if(omen.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,99.);}
    else{
      float here=gather(id);
      bool wake=mod(id,6.)<1.;
      if(wake){
        // Light that its flippers stirred up stays behind and curls.
        float age=fract(.37*clock+id*.618);
        float s=mod(id,12.)<6.?1.:-1.;
        vec3 tip=vec3(.1-2.4*age,.62*s*(1.-.3*age),.25*sin(stroke()-3.*age));
        tip+=.17*age*vec3(sin(id*3.+4.*age),cos(id*5.+4.*age),sin(id*7.));
        p=bank(tip);
        paint=mix(dye[2],vec3(.3,.9,1.),.6);
        size=.011+.012*fract(id*.37);
        alpha=here*falloff(age)*(1.-age)*.62;
      }else{
        vec2 q=dream(0,latent(0,id,1.1*clock));
        float y=abs(q.y);
        vec2 r=vec2(q.x/.62,q.y/.4);
        // Scutes: a row down the back and two beside it, drawn in light.
        vec2 h=vec2(q.x*3.3+.5*step(.155,y),0.);
        float seam=min(abs(fract(h.x)-.5)*.30,abs(y-.155));
        float shell=smoothstep(1.02,.94,dot(r,r));
        float line=mix(.62,.34+1.2*exp(-sq(seam/.024)),shell)+1.1*exp(-sq((dot(r,r)-1.)/.13));
        if(q.x>.55)line=.8+.9*exp(-sq((y-.075)/.02))*bell(28.*(q.x-.78));
        vec3 home=vec3(6.4*A.x+3.1*C.y,4.1*B.x+1.6*C.z,1.1+1.4*E.x);
        p=mix(home,swim(q),here);
        p+=here*(1.-here)*vec3(1.1*sin(id+1.7*clock),1.1*cos(1.3*id+clock),0.);
        float hot=fract(id*.61803);
        paint=mix(vec3(.12,.62,1.),vec3(.42,1.,.86),sat(.5*line+.4*hot));
        paint=mix(paint,vec3(1.,.93,.72),.62*sat(line-.72)+.3*step(.95,hot));
        size=(.0155+.012*hot*hot+.005*shell)*(1.+1.5*glintHit.z);
        alpha=here*(.3+.8*sat(line))*(.85+.15*sin(id+5.*clock));
      }
    }
  `,
    { points: true, order: 7, code }
  );
}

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
  // Small fish have one good trick. At a peak the whole school closes up
  // into a single great fish, with one golden fish for its eye.
  places(w, 'greatfish', 1536);
  omens(w, { rest: 30, first: 13, rise: 2.8, hold: 7.5, fall: 2.6 });
  const school = `
    ${placesGLSL}
    ${facing}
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
export function garden(models, seed) {
  const w = studio(models, seed, 'garden', { bloom: 0.112 });
  w.palette([0x561157, 0xe63278, 0xffd6ab], [0xc3212a, 0xff7150, 0xffe475], [0x2d266b, 0x9462f7, 0xffe4df]);
  backdrop(
    w,
    `
    vec3 sky(vec3 ray,vec2 xy){
      float f=max(.009,-ray.y);
      vec2 pt=cameraPosition.xz+ray.xz*(cameraPosition.y+1.06)/f;
      vec4 flow=fieldAt(neuralB,field3,8,pt*.74+.18*swift);
      float wave=fbm(pt*vec2(.78,1.13)+flow.zw*.56+clock*.14);
      // The compression underneath radiates through the lily pads.
      float r=length(pt)+.27*wave+.052*strain().x*sin(2.7*length(pt)-swift);
      float surface=pow(.5+.5*cos(r*32.-swift*1.9+wave*3.),7.);
      vec3 water=vec3(.004,.052,.057)*(.75+.47*flow.x)+vec3(.012,.071,.081)*wave*wave;
      return water+surface*vec3(.026,.083,.091)*bell((r-3.)*.48)
        +ramp(.76)*.17*bell(.37*r)*wave;
    }`
  );
  sheet(
    w,
    74,
    40,
    5,
    `
    float a=.46+st.x*5.81;
    float r=.68+.42*E.z+.21*A.x;
    vec2 root=turn(2.4*id)*vec2(3.4+8.*fract(id*.173)+.38*F.x,0.);
    vec2 pos=root+turn(A.w*3.)*vec2(cos(a),.86*sin(a))*r*st.y;
    p=vec3(pos.x,-.97+.14*C.z+.035*sin(swift+id)+.076*st.y*st.y,pos.y);
    paint=mix(vec3(.003,.035,.031),vec3(.042,.179,.058),sat(.52+.41*A.z+.41*D.y));
  `,
    {
      fragment: `
    float vein=bell(10.*sin(pi*24.*st.x));
    gl_FragColor=vec4(paint*(.5+.37*st.y+.36*vein+.38*bell((st.y-.96)*44.)),1.);
  `,
    }
  );
  // Five whorls open in succession. Keep the overlap and radial crease
  // of each petal when an onset lifts its tip.
  const flower = `
    vec3 bloomAt(int flower,vec3 v){
      if(flower==0)return v;
      float j=float(flower);
      vec2 pos=turn(j*2.395)*vec2(5.21+1.98*cos(1.84*j),0.);
      return vec3(pos.x,-.68,pos.y)+v*(.21+.064*cos(j));
    }
  `;
  sheet(
    w,
    7 * 60,
    12,
    22,
    `
    int flower=idx/60;
    float j=float((idx/12)%5), k=float(idx%12);
    float a=k*tau/12.+2.397*j+.18*A.x+.09*C.z+swift*.109;
    float layer=j/4.;
    float side=2.*st.x-1., y=st.y;
    float breath=.5+.5*cos(swift*.61-.67*j+B.w*.96);
    float fold=.073+.86*layer+.39*breath+.29*beat(idx)+.149*movement.x+.17*wash.w+.18*punch.x*layer;
    // Opposite whorls meet in a slow twist. Hold the root and
    // let the outer petals take the longer arc.
    a+=.087*inflect.y*(1.-1.8*layer)*y;
    fold+=.069*strain().y*cos(a*2.+1.3*j)*y;
    // The bass lifts from the base. The middle note winds back from
    // the tips and meets it on the way up the same petal.
    float lag=.56*(1.-layer);
    vec3 openBud=vec3(partAt(0.,lag+.12+.28*y,a/tau),
      partAt(1.,lag+.34*(1.-y),a/tau),partAt(2.,lag+.12+.28*y,a/tau));
    fold-=.14*openBud.x;
    a+=.086*openBud.y*smoothstep(0.,.91,y);
    float lengthP=(2.88-1.46*layer)*(.95+.107*A.w+.061*E.z);
    float widthP=(.651-.31*layer)*(.98+.17*A.z+.136*D.y);
    float width=widthP*pow(max(0.,sin(pi*y)),.71);
    float lip=pow(y,3.)*(.36+.196*openBud.z+.154*C.y+.11*beat(idx+4)+.084*punch.z);
    float r=.307-.16*layer+y*lengthP*cos(fold)+.16*sin(pi*y);
    float h=-.73+.136*j+y*lengthP*sin(fold)+lip+.39*width*side*side;
    h+=.087*B.x*y+.11*F.x*width*side;
    vec2 tip=turn(a)*vec2(r,side*width);
    p=bloomAt(flower,vec3(tip.x,h,tip.y));
    paint=ramp(.26+.41*layer+.17*B.z+.126*E.x+.093*movement.z+.044*C.x);
    alpha=.68+.29*lightBand(idx);
  `,
    {
      code: flower,
      fragment: `
    vec3 n=normalize(cross(dFdx(at),dFdy(at)));
    float sun=abs(dot(n,normalize(vec3(-.43,.92,.36))));
    float v=abs(st.x*2.-1.);
    float filaments=sin(151.*v+3.*sin(7.*st.y+v));
    float rim=max(smoothstep(.91,1.,v),smoothstep(.93,1.,st.y));
    vec3 base=mix(paint,dye[2],.81*st.y*st.y+.13*v);
    base*=.29+.62*st.y+.42*sun+.045*filaments;
    float gleam=pow(sat(dot(n,normalize(normalize(cameraPosition-at)+vec3(-.6,1.,.4)))),23.);
    gl_FragColor=vec4(base*alpha+vec3(.36,.21,.12)*rim+dye[2]*(.36*gleam+.24*bell(v*42.)),1.);
  `,
    }
  );
  const stamen = `
    float a=id*2.4+.31*B.x+swift*.109;
    float r=.31+.14*A.z+.12*E.w+.182*partAt(2.,.14,a/tau);
    float h=.52+.21*beat(idx)+.15*C.w+.13*A.w;
    vec3 spot=vec3(cos(a)*r,h,sin(a)*r);
  `;
  sheet(
    w,
    128,
    1,
    4,
    stamen +
      `
    p=spot*st.y+vec3(.02*st.x,-.29*(1.-st.y),0.);
    paint=vec3(.79,.34,.028);
  `
  );
  scatter(
    w,
    128,
    stamen +
      `
    p=spot;size=.092+.024*D.z;paint=vec3(1.,.62,.08)*shimmer(lightBand(idx));
  `,
    {
      fragment: `
    float r=dot(st,st);
    gl_FragColor=vec4(paint,alpha*(1.-smoothstep(.09,.23,r)));
  `,
    }
  );
  scatter(
    w,
    1916,
    `
    float y=fract(.371*id+swift*.102+.107*B.z);
    float a=id*2.39+swift*.41+.37*C.x+.16*F.y;
    float r=.3+3.7*pow(fract(id*.717),2.)+.48*E.x+.32*B.y+.59*y;
    p=vec3(r*cos(a),-.69+3.39*y+.51*A.z,r*sin(a));
    size=.046+.027*D.z+.037*lightBand(idx);
    paint=mix(vec3(1.,.71,.13),dye[2],.81*y);
    alpha=falloff(y)*(.267+.24*D.x+.18*lightBand(idx))*(1.-.47*y);
  `
  );
  nectary(w);
  // Hinged pairs of wings pivot about the thorax.
  for (let i = 0; i < 3; i++) {
    const b = new Parts(w),
      motion = w.sample(1);
    b.ball(0x12344a, 0, 0, 0, 0.071, 0.057, 0.167);
    for (let j = 0; j < 7; j++)
      b.ball(j % 2 ? 0x28bcc9 : 0x176181, 0, 0, 0.14 + 0.065 * j, 0.036 - j * 0.002, 0.033, 0.044);
    for (const side of [-1, 1]) b.ball(lit(0x43fce6, 0.78), side * 0.039, 0.013, -0.15, 0.047);
    const bug = b.bake();
    for (const side of [-1, 1]) {
      for (let row = 0; row < 2; row++)
        b.ball(row ? 0xa6ecd1 : 0x5f9cb2, 0.286 * side, 0, row * 0.149 - 0.063, 0.292, 0.006, 0.066, [
          0,
          side * (0.13 - 0.42 * row),
          0,
        ]);
      const wings = b.bake(bug);
      w.updates.push(() => (wings.rotation.z = side * (0.34 + 0.63 * Math.sin(29.7 * w.time + i))));
    }
    w.updates.push(() => {
      const a = w.time * (0.493 + 0.25 * motion[0]) + 2.095 * i;
      const r = 2.71 + 0.58 * Math.sin(w.time * 0.71 + i) + 0.43 * motion[2];
      bug.position.set(
        Math.cos(a) * r,
        1.15 + 0.41 * Math.sin(2.1 * a) + 0.32 * w.movement.resonance[i + 6],
        Math.sin(a) * r
      );
      bug.rotation.set(0.13, Math.PI - a, 0.16);
    });
  }
  w.updates.push(() => {
    const v = w.movement.pose,
      a = w.time * 0.109 + 0.54 * v[4],
      h = 0.839 + 0.37 * v[5];
    const r = 8.79 + 0.56 * v[6];
    w.view(
      [r * Math.cos(h) * Math.cos(a), r * Math.sin(h), r * Math.cos(h) * Math.sin(a)],
      [0.29 * v[7], 0.14, 0],
      41.8,
      1.16
    );
  });
  return w;
}
// Pollen gathers into a hummingbird that drinks from the lotus. The body is
// one generator and each wing another, hinged at the shoulder.
function nectary(w) {
  figures(w, ['colibri', 'whir']);
  omens(w, { rest: 31, first: 12, rise: 1.9, hold: 8, fall: 1.8 });
  scatter(
    w,
    6400,
    `
    if(omen.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,99.);}
    else{
      float hand=mod(omen.z,2.)*2.-1.;
      float lag=.42*fract(id*.7548);
      float here=smoothstep(lag,lag+.58,omen.x);
      float part=mod(id,16.);
      float hot=fract(id*.61803);
      vec2 g;
      float depth=0.;
      if(part<9.){
        g=dream(0,latent(0,id,.8*clock));
        // The gorget flashes ruby as it turns, the back is green metal.
        float throat=bell(5.2*length(g-vec2(.47,.33)));
        float back=smoothstep(.1,-.06,g.x-.42*g.y-.19);
        float sheen=.5+.5*sin(17.*g.y-9.*g.x+3.*clock);
        vec3 metal=mix(vec3(.002,.1,.12),vec3(.03,.72,.3),sq(sheen)*.85+.15*hot);
        paint=mix(vec3(.62,.74,.78)*(.72+.3*hot),metal,sat(back+step(g.y,-.36)));
        paint=mix(paint,vec3(1.,.04,.16)*(1.+1.2*sheen),throat);
        if(g.x>.52)paint=vec3(.05,.03,.05);
        paint*=1.-.94*smoothstep(.05,.03,length(g-vec2(.42,.49)));
        // The tail opens when it brakes.
        if(g.y<-.36)g.x+=.12*(g.y+.36)*sin(2.1*omen.y);
        size=g.x>.56?.017:.031;
        alpha=1.;
      }else{
        float far=step(12.5,part);
        vec2 v=(dream(1,latent(1,id,.4*clock))+vec2(.9,.3))*vec2(.6,.74);
        // Fifty beats a second are a blur: every grain is a little early.
        float beatWing=sin(44.*omen.y+.62*(hot-.5)+.35*far);
        float up=.92+.78*beatWing;
        v.y*=.42+.58*abs(cos(44.*omen.y));
        v=turn(up+.5)*vec2(v.x,-v.y);
        g=vec2(.2,.2)+vec2(-v.x*.86,v.y);
        depth=far>0.?-.16:.16;
        paint=mix(vec3(.16,.34,.36),vec3(.8,.93,.9),sq(hot))*(far>0.?.6:1.);
        size=.019;
        alpha=.62-.2*far;
      }
      // It darts in, hangs in the air, drinks twice and is gone.
      float sip=bell(1.6*(omen.y-4.2))+bell(1.6*(omen.y-7.1));
      float gone=smoothstep(9.6,11.4,omen.y);
      vec2 drift=vec2(-.34+.34*sip+.05*sin(2.7*omen.y),.09*sin(1.9*omen.y)+.1*(1.-sip));
      vec2 tip=vec2(.99,.4);
      float s=1.62;
      vec2 v=turn(.1*sin(1.3*omen.y)-.12*sip)*(g-tip)*s+drift;
      v+=gone*gone*vec2(-5.4,3.6);
      vec3 heart=vec3(0.,.92,0.);
      vec3 seat=heart+acrossView()*v.x*hand+upView()*v.y+towardView()*(1.3+depth*s);
      float a=id*2.39+.6*clock;
      vec3 dust=vec3((1.+3.4*fract(id*.717))*cos(a),-.3+3.2*fract(id*.371),(1.+3.4*fract(id*.717))*sin(a));
      vec3 path=dust+vec3(.4*sin(a+omen.y),1.1*here,.4*cos(a));
      p=gone>0.?seat:mix(path,seat,here);
      paint=mix(vec3(1.,.7,.16),paint,smoothstep(.5,1.,here));
      size*=(1.+.9*glintHit.w*step(.8,hot));
      alpha*=gone>0.?1.-smoothstep(.62,1.,gone):smoothstep(0.,.35,here);
    }
  `,
    {
      points: true,
      glow: false,
      order: 9,
      code: dreamGLSL + facing,
      fragment: `
    float r=dot(st,st);
    gl_FragColor=vec4(paint*(1.12-.3*r),alpha*(1.-smoothstep(.5,1.,r)));
  `,
    }
  );
}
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
  return w;
}
export function dunes(models, seed) {
  const w = studio(models, seed, 'dunes', {
    bloom: 0.064,
    sky: 0xfdb678,
    fill: 0x692a23,
    fog: 0xffb95e,
    fade: [9, 26],
    light: 0xffbd65,
    dir: [-0.8, 0.41, -0.46],
  });
  const plan = caravan(w.design);
  const skyCode = 'uniform vec4 flight;';
  w.uniforms.flight = { value: new T.Vector4(plan.hour, plan.side, plan.weave, plan.rise) };
  w.palette([0x24234b, 0xe95c24, 0xffde83], [0x144459, 0xde2e29, 0xffb142], [0x582252, 0x0b8993, 0xffbd44]);
  backdrop(
    w,
    `
    uniform vec4 flight;
    vec3 sky(vec3 ray,vec2 xy){
      vec2 uv=ray.xy/max(-ray.z,.21);
      float h=sat(uv.y*1.69+.031);
      bool dark=flight.x==1.;
      vec3 glow=dark?vec3(.147,.141,.312):flight.x==2.?vec3(1.21,.344,.112):vec3(1.43,.716,.29);
      vec3 top=dark?vec3(.002,.004,.027):flight.x==2.?vec3(.062,.013,.148):vec3(.058,.39,.56);
      vec3 sky=mix(glow,top,smoothstep(.0,.458,h));
      sky=mix(sky,top*.437,smoothstep(.36,1.,h));
      vec2 q=vec2(uv.x,1.)/max(.11,h+.13)+salt+.012*swift;
      float bank=fbm(q*vec2(2.46,5.1)+noise(q)+.171*strain().yx*sin(4.*uv.yx+.17*swift));
      float cloud=smoothstep(.51,.75,bank)*min(.87,2.4*h);
      sky=mix(sky,dark?vec3(.058,.052,.141):flight.x==2.?vec3(1.3,.195,.073):vec3(1.42,.76,.47),cloud);
      vec2 face=uv-vec2(-flight.y*.356,.159+.097*flight.w);
      float sun=length(face);
      if(dark){
        // A disc with a cool earthlit night side and a warm crescent.
        vec2 local=face/.064;
        float mask=1.-smoothstep(.976,1.,length(local));
        float crescent=smoothstep(.932,.968,length(local-vec2(flight.y*.42,.21)));
        float rock=.56+.47*fbm(local*5.3+salt);
        sky+=vec3(.063,.074,.137)*bell(9.3*sun);
        return mix(sky,rock*mix(vec3(.047,.065,.157),vec3(1.91,1.54,.973),crescent),mask);
      }
      float radius=flight.x==2.?.101:.046;
      return sky+vec3(1.1,.69,.33)*(.41*bell(sun*3.81)+1.94*(1.-smoothstep(radius-.0012,radius,sun)));
    }`
  );
  if (plan.hour === 1) {
    scatter(
      w,
      2736,
      `
      float a=fract(id*.618034)*1.92-.96;
      float h=.017+fract(id*.13719)*.719;
      if(abs(a+.356*flight.y)<.074 && abs(h-.159-.097*flight.w)<.077)h+=.18;
      p=vec3(a*119.,5.34+h*119.,-109.);
      size=(.11+.214*pow(fract(id*.10561),5.))*(.913+.136*A.z);
      paint=mix(vec3(.53,.84,1.),vec3(1.,.774,.502),sat(.5+.51*D.x));
      alpha=(.42+.57*pow(fract(id*.614211),3.)+.081*F.y)*(.72+.28*cos(swift*.83+id)+.1*beat(idx));
    `,
      { points: true, code: skyCode }
    );
  }
  if (plan.hour !== 0) {
    // Three low ridges of masonry on the far side of the sand. The
    // dunes pass in front of them and the lit sides follow the sun.
    sheet(
      w,
      12,
      1,
      1,
      `
      int j=idx/4;
      float s=float(j);
      float side=float(idx%4);
      float a=(side+.5)*pi*.5+.27;
      float size=j==0?12.4:j==1?9.6:7.96;
      vec2 base=turn(a)*vec2(2.*st.x-1.,1.)*size*(1.-st.y)*.891;
      p=vec3(base.x,st.y*size-1.41,base.y);
      p+=vec3(flight.y*(-8.2+(j==1?-15.36:j==2?14.:0.)),0.,-35.-s*5.6);
      paint=vec3(sat(.43-.54*sin(a)*flight.y),s,0.);
    `,
      {
        code: skyCode,
        fragmentCode: skyCode,
        fragment: `
        float row=fract(at.y*4.72);
        float tile=noise(at.xy*vec2(2.,4.51));
        float light=(.86+.16*tile+.101*smoothstep(.33,.66,row))*(.53+.43*paint.x);
        vec3 stone=flight.x==1.?vec3(.044,.061,.153):vec3(.659,.154,.083);
        vec3 mist=flight.x==1.?vec3(.147,.141,.312):vec3(1.21,.344,.112);
        float fog=.25+.11*paint.y+.39*(1.-smoothstep(-.5,5.,at.y));
        gl_FragColor=vec4(mix(stone*light,mist,fog),1.);
      `,
      }
    );
  }
  const sand = `
    float elevation(vec2 x){
      vec2 q=x*vec2(.31,.47);
      vec4 wind=fieldAt(neuralA,field1,16,q*.42+vec2(swift*.059,0.));
      float peak=q.y+sin(q.x+.44*sin(q.y*.68)+.083*strain().x*wind.x)+.72*sin(q.x*.49+q.y*.39)+.29*wind.y+.138*wash.y;
      // The crest is a little round. A sharp one shows the teeth of the mesh.
      float slip=1.-sqrt(max(.0,1.-.982*cos(peak)));
      return (1.69+.117*mass.x)*slip+.49*sin(q.y+.77*q.x)+.48*wind.z+.67*sin(.58*q.x-q.y*.43);
    }
  `;
  sheet(
    w,
    1,
    320,
    264,
    `
    vec2 xz=vec2((st.x-.5)*(25.+89.*st.y),8.-st.y*st.y*76.);
    p=vec3(xz.x,elevation(xz),xz.y);
  `,
    {
      code: sand,
      fragmentCode: skyCode,
      fragment: `
    vec3 n=normalize(cross(dFdx(at),dFdy(at)));
    if(n.y<0.)n=-n;
    vec3 sun=normalize(vec3(-.95*flight.y,.32,-.51));
    float d=dot(n,sun);
    vec4 grains=fieldAt(neuralB,field2,8,at.xz*.62+vec2(clock*.17,0.));
    float undulation=sin(at.x*14.+at.z*8.+grains.z*3.+noise(at.xz)*5.+1.72*strain().z*sin(1.34*at.x-.87*at.z));
    float dust=hash21(floor(at.xz*136.));
    vec3 base=mix(vec3(.158,.042,.056),vec3(.75,.22,.044),smoothstep(-.08,.15,d));
    base+=vec3(.94,.39,.13)*sat(d);
    vec3 atmosphere=vec3(1.43,.716,.29);
    if(flight.x==1.){
      base=mix(vec3(.019,.011,.054),vec3(.059,.159,.327),smoothstep(-.09,.11,d));
      base+=vec3(.21,.258,.347)*sat(d);
      atmosphere=vec3(.147,.141,.312);
    }else if(flight.x==2.){
      base*=vec3(.721,.314,.83);
      atmosphere=vec3(1.21,.344,.112);
    }
    // A lit ridge and a few windblown grains answer the attack. Keep
    // the broad displacement of the whole dune on the slower envelope.
    float rim=bell((d-.16)*5.4);
    float sunward=.83+.117*undulation+.13*dust+.067*wash.z*(dust-.5)+.045*reverb.y*undulation;
    base+=vec3(1.,.58,.24)*(.112*glintHit.x*rim+.151*glintHit.z*sat(d)*smoothstep(.68,.94,dust));
    float fog=smoothstep(6.,56.,length(cameraPosition-at));
    gl_FragColor=vec4(mix(base*sunward,atmosphere,fog),1.);
  `,
    }
  );
  scatter(
    w,
    9644,
    `
    vec2 pos=vec2(-14.+28.*fract(id*.7283+swift*.059),7.-25.*fract(id*.01371));
    float h=.24+.87*C.y+.42*A.z+.48*E.y+.42*beat(idx);
    vec3 gust=chordAt((pos.x+14.)/28.,.071*pos.y);
    pos.x+=.57*gust.y+.24*gust.z+.42*strain().y*cos(pos.y+.71*swift);
    p=vec3(pos.x,elevation(pos)+h+.27*gust.z+.16*gust.x,pos.y);
    size=.03+.017*F.x;
    paint=flight.x==1.?vec3(.31,.65,.91):vec3(1.,.52,.16);
    alpha=.51*bell(1.13*h)*shimmer(beat(idx));
  `,
    { code: skyCode + sand }
  );
  // The title lies back on the slope of the nearest dune.
  w.perch = linePerch([-6.4, 2.5, -3.6], [6.4, 2.85, -3.8], [0, 1.4, -4.9]);
  walkers(w, plan, skyCode + sand);
  const fleet = [];
  for (let j = 0; j < 8; j++) {
    const group = new T.Group();
    w.scene.add(group);
    const v = w.sample(0),
      motion = w.sample(1),
      fire = w.sample(2);
    const b = new Parts(w);
    b.cyl(0x4c2325, 0, -1.79, 0, 0.143, 0.197, null, 10, 1.18);
    for (let i = 0; i < 4; i++) b.ring(brass, 0, -1.88 + i * 0.063, 0, 0.145 + i * 0.008, 0.009, [RIGHT], 12);
    b.cyl(0x302139, 0, -1.215, 0, 0.186, 0.12);
    for (let i = 0; i < 6; i++) {
      const s = Math.cos((TAU * i) / 6),
        c = Math.sin((TAU * i) / 6);
      b.rod(0x40152a, [s * 0.17, -1.72, c * 0.17], [s * 0.2, -1.21, c * 0.2], 0.008);
    }
    const frame = b.bake(group);
    const firelight = new Parts(w);
    firelight.ball(lit(0xff8c21, 1.78), 0, 0, 0, 0.066, 0.109, 0.066);
    const flame = firelight.bake(frame);
    flame.position.y = -1.34;
    fleet.push(group.matrix);
    if (j === 0) {
      w.uniforms.gondola = { value: fleet };
      sheet(
        w,
        8,
        96,
        28,
        `
      int craft=idx;
      decode(craft*41);
      float y=st.y,a=st.x*tau;
      float r=pow(max(.0,sin(pi*y)),.544)*(.68+.49*y);
      r+=.192*(1.-y)*(1.-y);
      r*=.986-.018*cos(a*16.);
      // A burner pulse takes up slack from the mouth to the top
      // of the envelope, then the gores ripple under a side wind.
      vec3 puff=chordAt(y,.382*id);
      r*=1.+y*(.067*puff.x+.027*puff.z*cos(16.*a));
      p=vec3(r*sin(a)+.13*y*puff.y,y*2.34-1.19,r*cos(a));
      paint=mix(dye[2],dye[1],smoothstep(-.43,.56,C.y+.67*A.z));
      alpha=beat(craft)+.17*F.y;
      p=(gondola[craft]*vec4(p,1.)).xyz;
    `,
        {
          code: 'uniform mat4 gondola[8];',
          fragmentCode: skyCode,
          fragment: `
      vec3 n=normalize(cross(dFdx(at),dFdy(at)));
      float sun=sat(dot(n,normalize(vec3(-.91*flight.y,.38,-.28))));
      float stripe=st.x*16.;
      float wave=st.y+.047*cos(8.*tau*st.x);
      vec3 fabric=mix(dye[0],paint,step(.5,fract(stripe*.5)));
      if(abs(wave-.57)<.139)fabric=mix(dye[1],dye[2],step(.5,fract(stripe*.5)));
      if(abs(abs(wave-.57)-.16)<.012)fabric=dye[2];
      if(flight.z==1.) {
        float chevron=abs(fract(stripe*.5)-.5)*.73;
        float bands=fract(st.y*3.+chevron);
        fabric=mix(paint,dye[0],smoothstep(.45,.48,bands));
        fabric=mix(fabric,dye[2],1.-smoothstep(.033,.046,abs(bands-.47)));
      }else if(flight.z==2.) {
        float kite=abs(fract(stripe*.5)-.5)+.829*abs(fract(st.y*4.)-.5);
        fabric=mix(dye[0],dye[1],1.-smoothstep(.33,.36,kite));
        fabric=mix(fabric,dye[2],1.-smoothstep(.131,.158,kite));
        if(abs(st.y-.5)>.319)fabric=paint;
      }
      float seam=.73+.24*smoothstep(.0,.12,min(fract(stripe),1.-fract(stripe)));
      float d=1./gl_FragCoord.w;
      vec3 c=fabric*seam*(.23+1.34*sun+.163*n.y);
      c+=vec3(1.,.29,.027)*bell((st.y-.17)*5.)*(.16+.42*alpha+.47*glintHit.x);
      vec3 sky=vec3(1.,.66,.34);
      if(flight.x==1.){
        sky=vec3(.137,.105,.25);
        float lamp=.31+.57*alpha+.18*glintHit.x;
        c*=.337;
        c+=seam*lamp*bell((st.y-.29)*2.13)*(vec3(.774,.191,.047)+.83*fabric);
      }else if(flight.x==2.){
        sky=vec3(1.,.343,.159);
        c*=vec3(.91,.64,.72);
      }
      gl_FragColor=vec4(mix(c,sky,smoothstep(9.,57.,d)*.76),1.);
    `,
        }
      );
    }
    const companion = j === 1 && plan.two;
    const z = j === 0 ? -1.6 : companion ? -4.7 : -5.53 - j * 3.83;
    const x =
      j === 0
        ? plan.side * ((plan.two ? 2.1 : 1.43) + 0.75 * v[0])
        : companion
          ? -3.19 * plan.side
          : plan.side *
            ([-1, -0.24, -0.51, 0.49, -0.08, 0.285, -0.39, 0.074][j] + 0.085 * motion[2]) *
            (9 - z);
    const scale = j === 0 ? 1.09 : companion ? 1.19 : 0.87 + 0.37 * fire[6];
    const base = altitude(plan, j, scale, z, v[2]);
    group.scale.setScalar(scale);
    w.updates.push(() => {
      const t = w.time,
        air = w.movement.resonance[j];
      group.position.set(
        x + (plan.two && j < 2 ? 0.86 : 1.36) * Math.sin(0.126 * t + motion[2] * 3),
        base + 0.346 * Math.sin(0.373 * t + 0.61 * j) + 0.22 * w.meter.drive,
        z + 0.91 * Math.sin(0.16 * t + v[3])
      );
      group.rotation.set(
        0.028 * Math.sin(0.95 * t + j),
        0.097 * t + v[6],
        0.083 * Math.sin(0.51 * t + j * 0.38)
      );
      flame.scale.y = 0.19 + 0.31 * w.stroke.part(0, 0, 0.382 * j) + air + 0.16 * Math.sin(11.1 * t + j);
    });
  }
  w.updates.push(() => {
    const v = w.movement.pose;
    w.view(
      [1.33 * Math.sin(0.134 * w.time) + v[4], 5.27 + 0.51 * v[5], 10.31 + 1.07 * v[6]],
      [0.86 * v[4], 5.13 + 0.21 * v[7], -2],
      39.4,
      1.39
    );
  });
  return w;
}

// The wind builds a caravan out of the dune it crosses. Five camels walk the
// ridge, each with a lantern, until the wind takes them down again.
function walkers(w, plan, code) {
  figures(w, ['camel']);
  omens(w, { rest: 33, first: 13, rise: 3.4, hold: 9.5, fall: 3.6 });
  const night = plan.hour === 1;
  scatter(
    w,
    9000,
    `
    if(omen.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,99.);}
    else{
      float hand=${(-plan.side).toFixed(1)};
      float n=mod(id,5.);
      float k=floor(id/5.);
      // The leader appears first. The wind takes the last one first.
      float lag=.09*n+.28*fract(id*.7548);
      float here=smoothstep(lag,lag+.35,omen.x);
      float big=n==0.?1.:n==3.?.68:.9+.07*sin(n*5.);
      float s=1.62*big;
      vec2 q=dream(0,latent(0,k*1.19,.5*clock));
      float gait=2.7*omen.y/big+n*1.9;
      // Camels pace: the two legs of one side swing together.
      float down=max(0.,-.04-q.y);
      float leg=q.x>.3?0.:q.x>.02?1.:q.x>-.38?0.:1.;
      float swing=sin(gait+pi*leg);
      q.x+=.27*swing*down;
      q.y+=.16*down*max(0.,cos(gait+pi*leg));
      float neck=smoothstep(.4,.7,q.x)*step(0.,q.y);
      q.x+=neck*.045*sin(gait*2.);
      q.y+=neck*.035*cos(gait*2.)+.018*sin(gait*2.);
      float along=hand*(-6.4+.42*omen.y)-hand*2.75*n*(1.+.04*sin(n*7.));
      along+=hand*5.;
      float z=-11.6;
      float ground=max(elevation(vec2(along,z)),elevation(vec2(along,z+.7))-.05);
      vec3 seat=vec3(along+hand*q.x*s,ground+(q.y+.93)*s,z+.3*(fract(id*.317)-.5));
      // Grains run along the sand and climb into the figure.
      float w1=fract(id*.4142);
      vec3 dust=vec3(seat.x-hand*(1.+6.*w1),0.,z+1.6*(fract(id*.9137)-.5));
      dust.y=elevation(dust.xz)+.1+.5*sq(fract(id*.2391));
      if(omen.y>8.){
        dust=seat+vec3(hand*(2.+5.*w1),.5+1.7*fract(id*.77),0.)*(1.-here);
        dust.y+=.25*sin(3.*seat.x+4.*omen.y);
      }
      p=mix(dust,seat,here);
      float hot=fract(id*.61803);
      vec3 shade=flight.x==1.?mix(vec3(.23,.34,.62),vec3(.8,.92,1.),hot*hot):mix(dye[0]*.22+vec3(.035,.008,.012),vec3(.36,.1,.045),hot*hot*.8);
      vec3 grain=flight.x==1.?vec3(.42,.68,.95):vec3(1.,.66,.26);
      // Low sun along the back and the hump.
      float rim=smoothstep(.02,.2,q.y-.62+abs(q.x+.04)*.75)*step(q.x,.4);
      paint=mix(grain,mix(shade,grain,.55*rim*step(.4,hot)),smoothstep(.6,1.,here));
      size=.026*(.75+.5*hot);
      alpha=mix(.5,.95,here)*smoothstep(0.,.12,here);
      if(k>1720.){
        // A few grains of each beast are its lantern.
        vec2 l=vec2(.52+.03*sin(gait),-.12+.02*cos(gait*2.));
        vec2 halo=vec2(cos(id*2.4),sin(id*2.4))*.05*sqrt(hot);
        p=vec3(along+hand*(l.x+halo.x)*s,ground+(l.y+halo.y+.93)*s,z+.4);
        paint=vec3(2.6,1.45,.5)*(1.+.8*beat(int(n)));
        size=.035;
        alpha=smoothstep(.8,1.,here)*.8;
      }
    }
  `,
    {
      points: true,
      glow: false,
      order: 6,
      code: code + dreamGLSL,
      fragment: `
    float r=dot(st,st);
    gl_FragColor=vec4(paint,alpha*(1.-smoothstep(.45,1.,r)));
  `,
    }
  );
}
