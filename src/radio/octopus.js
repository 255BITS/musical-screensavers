import * as T from 'three';
import { clamp, smooth } from '../random.js';
import { uniform } from '../world.js';
import { studio, sheet, scatter } from './stage.js';
import { water, eye, pigment, normals, globe } from './ocean.js';
import { visitors, pursuit } from './encounters.js';
import { seaAngels, coat } from './sea-angels.js';
import { dreamGLSL, figures, omens } from './dream.js';

const knots = 97;
// The model stores the arms in mirrored pairs. Play in the order
// around the web, from right to left as in the Canvas drawing. A
// short step should land on a neighbour, including on the suckers.
const seats = [4, 3, 5, 2, 6, 1, 7, 0];

// Integrate *directions*, not displacements. Each segment retains its
// length as a wave travels from the muscular crown into a coiled tip.
// Arms, cups and the interbrachial web read a single spine texture.
export function poseArms(coords, arms, time, pose, meter, visitor, stroke) {
  const { mass: punch, wash, lean: inflect, tideOut, tideIn } = meter.response;
  const stride = 4 * knots;
  for (let i = 0; i < 8; i++) {
    const seat = seats[i] / 8;
    const reach = visitor?.arm === i ? visitor.look : 0;
    const j = i >> 1,
      side = i % 2 ? 1 : -1;
    const v = arms[i];
    const angle =
      0.29 +
      j * 0.498 +
      0.115 * v[1] +
      0.142 * Math.cos(i * 2.2 + time * 0.53) +
      0.097 * pose[4] +
      0.17 * pose[9];
    const length = (3.57 + [-0.21, 0.77, 1.02, 0.45][j] + 0.43 * v[4]) / (knots - 1);
    const phase = i * 2.87 + 1.53 * v[0] - time * (0.83 + 0.107 * v[7]);
    const twist = 0.28 * Math.sin(0.55 * time + 2.1 * i) + 0.49 * v[2] + 0.21 * wash[1] + 0.17 * tideOut[1];
    const curve = (j % 2 ? -1 : 1) * (0.72 + 0.28 * Math.sin(time * 0.49 + 1.7 * i) + 0.21 * pose[8]);
    const start = 2 * i * stride;
    let x = side * (0.057 + 0.402 * Math.sin(angle));
    let y = 0.09 - 0.365 * Math.cos(angle),
      z = 0.47 - 0.28 * j;
    for (let k = 0; k < knots; k++) {
      const u = k / (knots - 1);
      const wave = Math.sin(phase + u * 7.11);
      const roll = smooth(0.48 + 0.103 * v[3], 1, u);
      const swell = smooth(0.04, 0.41, u);
      let theta =
        angle +
        0.12 * Math.cos(phase * 0.6 + u * 3) +
        (0.32 + 0.19 * meter.resonance[(i + 2) % 12]) * wave * swell +
        0.26 * pose[9] * swell +
        curve * roll * 5.53 +
        0.191 * wash[3] * swell +
        0.101 * (tideIn[0] * (1 - u) - tideOut[0] * u) * swell +
        0.15 * punch[0] * Math.sin(phase * 0.79 + u * 3);
      let forward =
        0.36 -
        0.184 * j +
        0.24 * Math.sin(phase * 0.66 + u * 4.28) +
        0.24 * pose[11] +
        0.17 * v[5] +
        0.15 * roll * Math.cos(theta) +
        0.14 * swell * inflect[1];
      // The crown folds on a kick. Bowed notes bend a group of elbows
      // out of plane. The answering curl moves around to a different tip.
      if (stroke) {
        const bass = stroke.part(0, 0.7 * u, seat);
        const bow = stroke.part(1, u, seat);
        const flick = stroke.part(2, u, seat);
        // Opposing bends at the elbow and tip keep the arm in the
        // web while making the kick readable through the drifting body.
        theta += swell * (bass * (0.39 - 0.61 * u) + 0.28 * bow * wave + 0.96 * flick * curve * roll);
        forward += swell * (0.32 * bow * (1 - 0.73 * u) + 0.103 * flick * wave);
      }
      // Unroll the outer arm toward the swimmer. Bend from the shoulder
      // and retain a small curl at the tip. Segment lengths stay fixed.
      if (reach > 0) {
        const weight = reach * smooth(0, 0.23, u);
        theta += (visitor.angle + 0.14 * wave + 0.87 * curve * roll - theta) * 0.95 * weight;
        forward += (visitor.depth - forward + 0.082 * wave) * 0.91 * weight;
      }
      const dx = side * Math.sin(theta) * Math.cos(forward);
      const dy = -Math.cos(theta) * Math.cos(forward);
      const dz = Math.sin(forward);
      if (k) {
        x += length * dx;
        y += length * dy;
        z += length * dz;
      }
      const r = (0.336 + 0.049 * v[6]) * (1 + 0.12 * punch[0] * (1 - u)) * Math.pow(1 - u, 1.19) + 0.012;
      const rollAngle = side * (0.69 + 0.54 * Math.cos(phase * 0.75 + u * 3.76) + twist + roll * 1.58);
      let index = start + 4 * k;
      coords[index] = x;
      coords[index + 1] = y;
      coords[index + 2] = z;
      coords[index + 3] = r;
      index += stride;
      coords[index] = dx;
      coords[index + 1] = dy;
      coords[index + 2] = dz;
      coords[index + 3] = rollAngle;
    }
  }
}
const spine = `
uniform highp sampler2D armature;
vec4 fetchArm(int row,float u){
  float x=clamp(u,0.,1.)*${knots - 1}.;
  int i=min(int(x),${knots - 2});
  return mix(texelFetch(armature,ivec2(i,row),0),texelFetch(armature,ivec2(i+1,row),0),x-float(i));
}
vec3 base,axis,up,side;
float r;
void frame(int arm,float u,float roll){
  vec4 a=fetchArm(arm*2,u),b=fetchArm(arm*2+1,u);
  base=a.xyz; r=a.w;
  axis=normalize(b.xyz);
  // An arm that points straight at the camera has no sideways of its own.
  vec3 n=normalize(vec3(-axis.y,axis.x+1e-6,0.));
  vec3 v=cross(axis,n);
  float t=roll+b.w;
  up=n*sin(t)+v*cos(t);
  side=n*cos(t)-v*sin(t);
}
`;

// Startled by a peak in the music, the octopus squirts ink and leaves a ghost
// of itself in the water: the cloud curls up, finds the shape of an octopus
// (training/figures/decoy.py), opens two eyes, and thins out again.
function ghost(w, guest) {
  figures(w, ['decoy']);
  omens(w, { rest: 32, first: 17, rise: 1.3, hold: 8.2, fall: 3.2 });
  // The free side of the frame, away from the sea angels.
  const side = guest.count ? -guest.side : 1;
  const code = /* glsl */ `
    ${dreamGLSL}
    // It floats in the plane of the picture whichever way the camera drifts.
    vec3 facing(vec2 q,float near){
      mat4 v=modelViewMatrix;
      return q.x*vec3(v[0][0],v[1][0],v[2][0])+q.y*vec3(v[0][1],v[1][1],v[2][1])+near*vec3(v[0][2],v[1][2],v[2][2]);
    }
    vec2 curl(vec2 q){
      float a=tau*(noise(q)+.6*noise(q*2.3+7.1));
      return vec2(cos(a),sin(a));
    }
    // From the siphon through a rolling cloud into the figure.
    vec3 ink(float seed,vec2 loose,out float here){
      float age=omen.y, late=.8*fract(seed*.618);
      float shot=1.-pow(1.-sat((age-late)/1.5),3.);
      float form=smoothstep(1.5+late,3.9+late,age);
      float gone=1.-omen.x;
      vec2 q=dream(0,latent(0,seed,1.1*age));
      // The arms stream, the mantle breathes.
      float arm=smoothstep(.16,-.7,q.y);
      q.x+=.09*arm*sin(5.*q.y+1.7*age);
      q.y+=.06*arm*sin(4.*q.x-1.4*age);
      q.x*=1.+(1.-arm)*.07*sin(2.1*age);
      vec2 body=vec2(${side}.*(4.15+.05*age),.62+.045*age)+turn(${side}.*.16+.05*sin(.8*age))*q*2.2;
      vec2 cloud=vec2(${side}.*4.1,.35)+1.75*loose*vec2(1.15,.9)+.34*curl(1.3*loose+.35*age);
      vec2 spot=mix(cloud,body,form);
      spot=mix(vec2(${side}.*.35,-.35),spot,shot);
      spot+=.24*sin(pi*shot)*curl(3.*loose);
      // It leaves as smoke does: up, apart, and in curls.
      spot+=gone*step(4.,age)*(1.1*curl(1.1*body+.2*age)+vec2(${side}.*.5,.9)*(.4+fract(seed*.387)));
      here=smoothstep(late,late+.25,age)*mix(1.,omen.x*omen.x,step(4.,age));
      return facing(spot,mix(1.2,-1.35,shot));
    }
  `;
  // Dark ink first, so the ghost reads against bright water.
  scatter(
    w,
    900,
    /* glsl */ `
    if(omen.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,99.);}
    else{
      float r=sqrt(fract(id*.7548)),a=id*2.39996,here;
      p=ink(id*3.657,r*vec2(cos(a),sin(a)),here);
      float form=smoothstep(2.,4.4,omen.y);
      size=mix(.58,.21,form)*(.6+.8*fract(id*.31))+.5*(1.-omen.x)*step(4.,omen.y);
      // Lit from above, so the cloud has a violet side and a black one.
      float shade=fract(id*.532);
      paint=mix(vec3(.004,.002,.014),mix(dye[0],vec3(.16,.03,.4),.6)*mix(.3,.62,form),shade*shade);
      alpha=mix(.2,.34,form)*here;
    }
  `,
    { glow: false, order: 4, code, fragment: 'float r2=dot(st,st);gl_FragColor=vec4(paint,alpha*smoothstep(1.,.1,r2));' }
  );
  // Then the light in it: a violet body with an electric edge.
  scatter(
    w,
    7200,
    /* glsl */ `
    if(omen.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,99.);}
    else{
      float r=sqrt(fract(id*.7548)),a=id*2.39996,here;
      vec2 loose=r*vec2(cos(a),sin(a));
      float form=smoothstep(1.8,4.2,omen.y);
      float hot=fract(id*.61803);
      if(idx<520){
        // Two eyes open once the shape has settled, with the slit of the real ones.
        float x=idx%2==0?-.13:.15;
        float lid=smoothstep(4.2,4.8,omen.y)*(1.-.95*bell(9.*(omen.y-7.)));
        float turns=tau*fract(.56984*float(idx));
        vec2 disc=vec2(cos(turns),sin(turns))*sqrt(fract(.754878*float(idx)));
        disc.y+=sign(disc.y)*.16*sqrt(max(0.,1.-disc.x*disc.x))*step(abs(disc.y),.2);
        vec2 q=vec2(x,.3)+.082*disc*vec2(1.,lid);
        vec2 body=vec2(${side}.*(4.15+.05*omen.y),.62+.045*omen.y)+turn(${side}.*.16+.05*sin(.8*omen.y))*q*2.2;
        p=facing(body,-1.2);
        size=.02;
        paint=vec3(1.,.62,.12);
        alpha=lid*omen.x*omen.x;
      }else{
        p=ink(id,loose,here);
        // Rings of colour run over the ghost as they do over the animal.
        float wave=bell(2.6*sin(3.1*length(p.xy)-2.6*omen.y));
        size=mix(.017,.026,form)*(.65+.8*hot*hot)*(1.+1.4*glintHit.w);
        paint=mix(mix(dye[0],dye[1],.35*hot),dye[2],sat(.22+.75*wave+.5*step(.86,hot)));
        alpha=here*mix(.5,1.,form)*(.6+.6*wave);
      }
    }
  `,
    { points: true, order: 5, code }
  );
}

export function octopus(models, seed) {
  const w = studio(models, seed, 'octopus', { bloom: 0.126, exposure: 0.94 });
  w.palette([0x5d137b, 0xff6935, 0x4dffec], [0xa01759, 0xff9141, 0x6efdff], [0x271391, 0xf44886, 0x6efcff]);
  water(w, true);
  const guest = visitors(w.design);
  const gaze = uniform(new T.Vector4());
  w.uniforms.gaze = gaze;
  w.uniforms.coat = uniform(guest.rings);
  const cords = new Float32Array(knots * 4 * 16);
  const texture = new T.DataTexture(cords, knots, 16, T.RGBAFormat, T.FloatType);
  const arms = Array.from({ length: 8 }, () => w.sample(0));
  w.uniforms.armature = uniform(texture);
  w.dispose = () => texture.dispose();
  w.updates.push(() => {
    const trail = pursuit(guest, w.time, w.movement.response.tideIn);
    if (guest.count) gaze.value.set(trail.x, trail.y, trail.z, trail.look);
    poseArms(cords, arms, w.time, w.movement.pose, w.movement, trail, w.stroke);
    texture.needsUpdate = true;
  });

  ghost(w, guest);

  const surface = {
    code: spine,
    fragmentCode: normals + 'uniform int coat;uniform vec4 omen;',
    fragment: pigment,
    // It goes pale with fright as the ink leaves, then the colours flow back.
    finish: `${coat}
    float fright=omen.x*smoothstep(0.,.5,omen.y)*(1.-smoothstep(3.4,7.,omen.y+2.2*paint.x));
    float grey=dot(gl_FragColor.rgb,vec3(.34,.5,.16));
    gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(1.22,1.13,1.05)*(.08+grey),.86*fright);
  `,
  };
  sheet(
    w,
    8,
    96,
    24,
    `
    float x=st.x;
    float a=(st.y-.5)*tau;
    frame(idx,x,a);
    vec4 nerve=excitationAt(1.,x+.068*B.y);
    float pad=1.+.056*sin(28.*x+.35*B.y+1.8*swift)+.065*nerve.g*falloff(x);
    p=base+r*up*pad;
    float flash=bell(8.*(x-fract(.49*swift+.079*id+.05*F.w)))*falloff(x);
    paint=vec3(x*1.49+.08*A.x,st.y+.08*C.y,.93+.44*C.z+.29*E.y-.73*x+.56*flash);
    alpha=.94+.41*flash+.17*D.x;
  `,
    surface
  );
  // The eight arms share a scalloped membrane at the base.
  sheet(
    w,
    8,
    22,
    24,
    `
    int next=idx==0?1:idx==7?6:idx+(idx%2==1?2:-2);
    float s=st.y;
    float x=st.x*(.217-.092*sin(pi*s));
    frame(idx,x,0.);
    vec3 l=base;
    frame(next,x,0.);
    p=mix(l,base,s);
    p.z+=.17*sin(pi*s)*(1.-st.x);
    paint=vec3(x,s*.43,.69+.36*D.x+.33*F.y);
    alpha=.87;
  `,
    surface
  );
  // Two staggered rows of hollow raised cups taper with every arm.
  sheet(
    w,
    8 * 2 * 24,
    12,
    6,
    `
    int arm=idx%8, row=(idx/8)%2;
    int number=idx/16;
    float k=(float(number)+.39*float(row))/24.;
    float x=.076+.882*(1.-pow(1.-k,1.61));
    float a=(float(row)-.5)*1.09;
    frame(arm,x,a);
    float t=st.x*tau;
    float width=.335*r*(.96+.14*C.x+.17*beat(number));
    vec3 disk=axis*sin(t)+side*cos(t);
    const int seats[8]=int[8](${seats});
    float grip=partAt(2.,x,float(seats[arm])/8.);
    width*=1.+.23*grip;
    float lip=bell(4.7*(st.y-.66));
    p=base+up*r*(1.02+.27*lip)+disk*st.y*width;
    float spark=bell(7.*(k-fract(.52*swift+.06*float(arm))))*falloff(k);
    paint=mix(vec3(.28,.035,.116),vec3(1.,.46,.29),.84*lip);
    paint=mix(paint,dye[2],sat((.19+.88*spark+.38*glintHit.z)*lip+.15*A.z));
    alpha=.86+.42*spark+.21*F.x;
  `,
    {
      code: spine,
      fragmentCode: normals,
      fragment: `
    vec3 n=viewNormal(at);
    float diffuse=sat(.43+.59*dot(n,normalize(vec3(.32,.91,.3))));
    gl_FragColor=vec4(paint*(.235+.98*diffuse)*alpha,1.);
  `,
    }
  );
  // Wake follows the same anatomical order as the web. A high note
  // peels plankton out from the arm as it reaches the curling tip.
  scatter(
    w,
    6144,
    `
    int arm=idx%8;
    float x=fract(.315*id+swift*.145+.12*B.y);
    float turn=.33*id+.52*x-.713*swift;
    frame(arm,x,turn);
    p=base+up*(r+.12+.26*x)+vec3(.56*side.xy*D.w,-.23);
    const int seats[8]=int[8](${seats});
    float peel=partAt(2.,x,float(seats[arm])/8.);
    p+=x*x*(A.xyz+E.xyz)*.67+peel*x*(.45*up+.33*side*F.x);
    size=.011+.038*fract(id*.184);
    paint=mix(dye[2],dye[1],sat(.58+.47*C.y));
    alpha=falloff(x)*(.133+.42*lightBand(arm+4)+.48*lightLevel.z)*(.61+.48*F.x);
  `,
    { points: true, code: spine }
  );
  // Connect mantle and crown. The mantle's contraction lags the beat.
  sheet(
    w,
    2,
    82,
    52,
    `
    vec3 q=orb(st);
    if(idx==0){
      float swell=.96+.073*cos(swift*1.63)+.054*mass.x;
      p=q*vec3(.971*swell,1.136/swell,.872*swell)*(1.+.144*q.y);
      p.xz*=1.+.032*cos(9.*st.x*tau)*cos(st.y*pi)*sin(pi*st.y);
      p.x+=.11*sin(.61*swift)*(1.+q.y);
      p+=vec3(0.,1.32,-.32-.286*q.y);
    }else{
      p=q*vec3(.915,.748,.786)+vec3(0.,.471,.069);
      p.y-=.13*(1.-q.y)*bell(q.z*2.1);
    }
    paint=vec3(st.x*2.+.13*C.x,st.y,.76+.23*D.x+.25*E.z+.22*A.x);
    alpha=.87+.18*q.y;
  `,
    { ...surface, code: globe }
  );
  sheet(
    w,
    2,
    42,
    24,
    `
    vec3 q=orb(st);
    float signX=2.*id-1.;
    p=q*vec3(.409,.385,.351)+vec3(.556*signX,.84,.476);
    p.y+=.071*sin(pi*st.y)*q.z;
    paint=vec3(st.x,st.y,.73+.28*D.y);
  `,
    { ...surface, code: globe }
  );
  sheet(
    w,
    2,
    52,
    36,
    `
    vec3 q=orb(st);
    float signX=2.*id-1.;
    p=q*vec3(.227,.188,.123);
    p.xz=turn(-.375*signX)*p.xz;
    p+=vec3(.657*signX,.834,.766);
    paint=q;
  `,
    { code: globe, fragmentCode: 'uniform vec4 gaze;', fragment: eye(false, true) }
  );
  if (guest.count) seaAngels(w, guest, spine);
  w.updates.push(() => {
    const t = w.time,
      v = w.movement.pose;
    const a = 0.431 * Math.sin(0.32 * t + 0.71 * v[7]) + 0.47 * v[4];
    const distance = 10.67 + 1.21 * v[6] + 0.64 * Math.sin(t * 0.4);
    const lift = 0.068 + 0.198 * Math.sin(0.38 * t) + 0.33 * v[5];
    w.view(
      [distance * Math.sin(a), distance * lift, distance * Math.cos(a)],
      [
        0.56 * v[4] + 0.28 * Math.sin(0.52 * t) + (guest.count ? 0.53 * guest.side : 0),
        -0.21 + 0.19 * Math.sin(t * 0.63),
        0,
      ],
      41.2,
      1.53
    );
    w.camera.rotateZ(0.067 * Math.sin(0.35 * t) + 0.077 * clamp(v[7], -1, 1));
  });
  return w;
}
