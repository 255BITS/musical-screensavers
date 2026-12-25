import * as T from 'three';
import { studio, scatter, sheet, additive } from './stage.js';
import { rowsOf } from './subject.js';
import { water } from './ocean.js';
import { procession } from './encounters.js';
import { swarm } from './medusa-swarm.js';
import { wake } from './medusa-words.js';
import { bigs } from './medusa-bigs.js';
import { strokes, strokeGLSL } from './medusa-stroke.js';
import { gradual } from '../gradual.js';
import { mix } from '../random.js';

export const medusa = gradual(function* (models, seed) {
  const w = studio(models, seed, 'medusa', { bloom: 0.143 });
  w.palette([0x2862f8, 0xb54dea, 0xffac5b], [0x544bfb, 0xf043a8, 0xffcd70], [0x324df7, 0x32f7f8, 0xffae97]);
  water(w, true);
  const bells = strokes(w.gaits);
  w.uniforms.jellies = bells.uniform;
  const troupe = yield* swarm(w);
  const parade = procession(w.design);
  const { duet, side, height, spacing, lag, swing } = parade;
  // Keep the phase lock in the pose, so the other jelly's tentacles
  // and crest follow it with the exact same delay.
  const u = w.uniforms;
  w.uniforms.duet = { value: new T.Vector4(duet ? side : 0, height, spacing, lag) };
  w.uniforms.listing = { value: swing };
  // The rim, gastric lobes and oral arms share a pulse and a moving
  // attachment frame. Each filament keeps its own lag and tip curl.
  const pose = `
    ${strokeGLSL}
    int who;
    float turns,thrown;
    uniform vec4 duet,core;
    uniform vec4 bigs[14];
    // What hangs behind a nearer bell is hardly seen through it, and while the
    // small ones make a picture the large ones are far off in dark water.
    float depthOf(vec3 pt,int self){
      vec3 d=pt-cameraPosition;
      float all=1.-.6*max(core.w,core.x*step(.5,float(self))),far2=dot(d,d);
      for(int i=0;i<14;i++){
        vec4 b=bigs[i];
        if(i==self||b.w<=.01)continue;
        vec3 o=b.xyz+vec3(0.,.4*b.w,0.)-cameraPosition;
        float t=dot(o,d)/far2;
        if(t<=0.||t>=.96)continue;
        vec3 gap=(d*t-o)/b.w;
        all*=1.-.9*(1.-smoothstep(.85,.96,t))*(1.-smoothstep(.75,1.1,length(vec2(length(gap.xz),1.3*gap.y))));
      }
      return all;
    }
    uniform float listing;
    vec3 center;
    mat2 tilt;
    float upright;
    float scale,flex,radius,phase,vital,seat,tuck;
    float squeeze(float u) {
      vec4 kick=excitationAt(0.,.48*u);
      return .041*kick.r+.094*shareOf(kick,seat)+.032*kick.g;
    }
    vec3 hue;
    // The bell at s from its top: its width against the usual, and how much
    // lower. Before a moment it is held drawn in, and on the moment it squeezes.
    vec2 bellAt(float s){
      vec2 b=jellyBell(who,s,turns);
      b=mix(b,jellyBell(who,s,.08),tuck);
      return mix(b,jellyBell(who,s,thrown),min(1.,foretold.y));
    }
    void animal(int n){
      // medusa-bigs.js repeats the placing below on the CPU. Change them together.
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
      float stroke=phase+.31*sin(.74*phase)+.16*inflect.x;
      // One stroke a cycle, as the network paints it; a partner is the same
      // individual, so that it follows exactly.
      who=partner?0:n;
      turns=fract(stroke/tau);
      vec3 beat_=jellyBeat(who,turns);
      thrown=beat_.z;
      flex=beat_.x;
      // Thrown up by the squeeze, it coasts, and sinks as the bell fills.
      float rise=beat_.y;
      // Before a moment the bell draws in: low, round, its rim rolled under.
      // On the moment it stands up tall in a single stroke.
      tuck=min(1.,foretold.x);
      flex=mix(mix(flex,.35,tuck),1.,min(1.,foretold.y));
      radius=1.12+.087*C.z-.127-.109*vital-.071*punch.w-.05*tuck+.06*foretold.w;
      center=vec3(.53*sin(.41*swift+i*3.)+.38*A.x+.23*movement.x,
        .91+.37*sin(.57*swift+i)+.21*A.y+.22*rise+.14*lift+.095*wash.z,
        .39*sin(.26*swift)+.56*A.z);
      scale=1.218+.071*D.y;
      if(partner) {
        center=vec3(duet.x*(duet.z-.83)+.47*sin(.41*swift-duet.w)+.23*movement.x,
          .48+duet.y+.33*sin(.57*swift-duet.w)+.18*rise+.18*lift,
          -.92+.34*sin(.26*swift-duet.w)+.35*C.w);
        scale=.94+.08*B.z;
      }else if(n>0){
        // Each rises from under the picture and leaves over the top of it, the
        // far ones by a longer way, for more of them is in view.
        float far=-2.5-.91*i,half_=(9.4-far)*.375,low=-half_-2.4,high=half_+3.5;
        float age=fract(.618*i+.266*swift/(high-low));
        // They climb by their strokes: faster through each squeeze.
        center+=vec3((n%2==1?1.:-1.)*(3.82+4.1*fract(.117*i)+.88*B.w),
          low+(high-low)*age,far+1.13*E.y);
        scale=.56+.34*fract(i*.715)+.21*B.z;
      }
      if(n==0)center.x-=duet.x*1.01;
      center.y+=scale*(1.15*foretold.w-.6*tuck);
      // She takes the middle of the flower, and her partner makes room.
      if(n==0)center.xy=mix(center.xy,vec2(0.,.35),.75*tuck);
      else if(partner){
        center+=tuck*vec3(2.3*duet.x,-1.1,-6.);
        scale*=1.-.25*tuck;
      }
      // When the swarm takes shape the largest hangs in the middle of it.
      float near=n==0?smoothstep(0.,.6,core.x):0.;
      center=mix(center,vec3(0.,core.y+.35,0.),near);
      upright=near;
      // While the small ones are busy the large ones keep away, far behind.
      float aside=max(core.w,core.x);
      // The partner goes out round the side of what forms, never back through it.
      if(partner)center+=vec3(3.2*duet.x*smoothstep(0.,.5,aside),1.6*aside,-6.5*smoothstep(.2,1.,aside));
      else center+=n==0?core.w*vec3(0.,3.4,-13.):aside*vec3(0.,1.2,-6.5);
      scale=mix(scale,core.z,near);
      float leanAngle=partner?-.29*duet.x:.09*listing;
      tilt=turn(leanAngle+.32*sin(.41*swift+1.37*i)+.24*movement.y+.13*E.w+.134*wash.y);
      hue=mix(dye[0],dye[1],sat((partner?.24:.65)+.4*C.w+.26*E.x+.13*movement.z+.19*wash.x));
    }
    vec3 ocean(vec3 pt){
      pt.xy=mix(tilt*pt.xy,pt.xy,upright);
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
    float a=st.x*tau, v=st.y*(1.72+.8*tuck);
    vec2 b=bellAt(st.y);
    float r=sin(v)*radius*b.x*(1.+.031*cos(12.*a)*st.y);
    float y=.13+cos(v)*(.865+.129*vital-.12*tuck+.2*foretold.y)-b.y*radius+pow(st.y,7.)*frill(a);
    // A kick passes through the umbrella into the frill. Keep the
    // animal's centre and the existing beat of its swimming stroke.
    float muscle=squeeze(st.y);
    r*=1.-muscle;
    y+=1.35*muscle*cos(v);
    p=ocean(vec3(r*cos(a),y,r*sin(a)));
    paint=mix(hue,dye[2],.094+.61*st.y*st.y);
    alpha=(.79+.2*vital)*(1.-.45*upright)*depthOf(p,idx);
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
    shine*=1.-.3*manner.y;
    shine+=.29*spiral*(.33+lightLevel.z)*st.y+.46*lightLevel.w*pulse*(.21+ribs+edge);
    gl_FragColor=vec4(paint+vec3(.18,.1,.09)*rim,shine*alpha);
  `,
    },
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
    p=ocean(vec3(top.x,.42+.13*flex-.15*cos(a)-.12*tuck,top.y));
    paint=mix(hue,dye[2],.74);
    alpha=.47*falloff(st.x)*depthOf(p,idx/4);
  `,
    { code: pose, material: additive },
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
    vec2 rim_=bellAt(1.);
    float r=veil?.37:radius*rim_.x*.976*(1.-squeeze(1.));
    float y=veil?.21:frill(a)-rim_.y*radius;
    float d=(veil?2.24:2.65)+.54*driftF.x+.29*driftB.y;
    // The ribbons wind up like springs under the rolled rim, and let go.
    float spring=min(1.,max(tuck,abs(manner.x)));
    d*=1.-.66*spring+.42*foretold.w;
    y-=veil?.12*tuck:.5*tuck;
    r*=veil?1.:1.-.2*tuck-.2*tuck*tuck;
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
    float wind=17.*age*(manner.x<0.?-1.:1.)+a;
    tail=mix(tail,vec2(r*cos(a),r*sin(a)),.75*spring);
    tail+=(veil?.1:.2)*spring*smoothstep(0.,.2,age)*vec2(cos(wind),sin(wind));
    p=ocean(vec3(tail.x,y-age*d,tail.y));
    float hot=bell((age-fract(.54*swift+.081*strand))/.081);
    hot+=min(1.,foretold.y)*bell((age-1.2*(1.-foretold.y))/.16);
    paint=mix(hue,dye[2],sat((veil?.29:.71)+.17*hot+.097*inflect.z+.088*impulse.a));
    alpha=(1.-.5*upright)*(veil?.176:.474)*(.74+.29*driftF.y)*shimmer(hot+lightBand(j))*(.94+.85*hot*lightLevel.y)*(1.-smoothstep(.51,1.,age))*depthOf(p,idx/32);
  `,
    {
      code: pose,
      material: additive,
      fragment: `
    gl_FragColor=vec4(paint,alpha*(.75+bell((st.x-.11)*8.)+.44*bell((st.x-.91)*8.)));
  `,
    },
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
    dist*=1.-.4*tuck*t+1.1*foretold.w*t;
    y*=1.-.5*tuck;
    p=ocean(vec3(dist*cos(arc),y,dist*sin(arc)));
    p.xz+=t*t*(.46*saltWater.zw+.32*tideOut.zw);
    paint=mix(hue,dye[2],sat(.351+.29*dust.y+.23*tone));
    size=(.009+.016*fract(id*.3817)+.01*glow.y)*scale;
    alpha=falloff(t)*(1.-t*t)*max(0.,.105+.127*glow.z+.217*tone+.153*glintHit.z);
  `,
    { points: true, code: pose },
  );
  w.updates.push(bigs(w, parade));
  w.updates.push(() => {
    const t = w.time,
      v = w.movement.pose;
    const drift = {
      eye: [
        1.59 * Math.sin(t * 0.173) + 1.12 * v[4],
        0.81 * v[5] - 0.38,
        8.44 + 0.5 * v[6] + (duet ? 0.69 : 0),
      ],
      at: [0.66 * v[7], 0.061 + 0.14 * v[5] + 0.26 * Math.sin(0.57 * t) + 0.085 * Math.cos(t * 2.16), 0],
    };
    troupe.view(drift);
  });
  w.hero = () => {
    if (troupe.formed > 0.5) return troupe.round ? troupe.hero : undefined;
    const row = rowsOf(w, 12),
      { movement, inflect, tideIn, wash, lift } = w.uniforms,
      s = w.time,
      beat = 0.18 * Math.cos(w.uniforms.salt.value);
    const phase = (2.02 + beat) * s + 0.97 * swing + 0.41 * tideIn.value[0];
    const { x: gather, y: release, w: glow } = w.uniforms.foretold.value,
      tuck = Math.min(1, gather);
    const [swim, thrown] = bells.beat(0, (phase + 0.31 * Math.sin(0.74 * phase) + 0.16 * inflect.value[0]) / (2 * Math.PI));
    const flex = mix(mix(swim, 0.35, tuck), 1, Math.min(1, release));
    const at = [
        0.53 * Math.sin(0.41 * s) + 0.38 * row[0] + 0.23 * movement.value.x - (duet ? 1.01 * side : 0),
        1.04 +
          0.37 * Math.sin(0.57 * s) +
          0.21 * row[1] +
          0.22 * thrown +
          0.14 * lift.value +
          0.095 * wash.value[2] +
          1.22 * (1.15 * glow - 0.6 * tuck),
        0.39 * Math.sin(0.26 * s) + 0.56 * row[2],
    ];
    // As in the shader.
    at[0] = mix(at[0], 0, 0.75 * tuck);
    at[1] = mix(at[1], 0.48, 0.75 * tuck);
    return {
      at,
      radius: 1.16 * (1.12 + 0.087 * row[10] - 0.253 * flex - 0.05 * tuck + 0.06 * glow),
      turn: 0.09 * swing + 0.32 * Math.sin(0.41 * s),
    };
  };
  const dispose = w.dispose;
  w.dispose = () => {
    dispose?.();
    bells.map.dispose();
  };
  // Last, so that it sees where the camera stands and what has been made.
  wake(w, troupe);
  return w;
});
