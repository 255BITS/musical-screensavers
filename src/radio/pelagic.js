import { studio, sheet, scatter } from './stage.js';
import { squadron, glide } from './encounters.js';
import { water, normals, globe } from './ocean.js';
import { dreamGLSL, figures, omens } from './dream.js';

// A flat figure that always faces the camera, in units of the picture plane.
const facing = /* glsl */ `
  vec3 facing(vec2 q,float near){
    mat4 v=modelViewMatrix;
    return q.x*vec3(v[0][0],v[1][0],v[2][0])+q.y*vec3(v[0][1],v[1][1],v[2][1])+near*vec3(v[0][2],v[1][2],v[2][2]);
  }
`;

// Far behind the rays the plankton remembers something larger. At a peak it
// gathers into a humpback (training/figures/whale.py) that swims the width of
// the frame and sings, and then it is only plankton again.
function leviathan(w) {
  figures(w, ['whale']);
  omens(w, { rest: 36, first: 16, rise: 3.2, hold: 9.5, fall: 3.6 });
  const code = /* glsl */ `
    ${dreamGLSL}
    ${facing}
    float dir(){return mod(omen.z,2.)<.5?-1.:1.;}
    vec2 seat(){return vec2(dir()*(-4.9+.66*omen.y),3.2+.5*sin(.31*omen.y));}
    // x: from the flukes (-1) to the head (1).
    // solid draws half of the grains in from the outline, to fill the body.
    vec2 whale(float id,float solid,out float x,out float here){
      float age=omen.y,stroke=1.05*age,late=.55*fract(id*.7548);
      here=smoothstep(late,late+.45,omen.x);
      vec2 q=dream(0,latent(0,id,1.6*clock));
      x=q.x;
      // The long arm sweeps from its shoulder, the flukes drive.
      float arm=smoothstep(-.17,-.4,q.y)*smoothstep(-.34,-.1,q.x);
      float torso=smoothstep(-.7,-.4,x)*smoothstep(-.3,-.24,q.y)*step(q.y,.3);
      q.y=mix(q.y,mix(.03,q.y,fract(id*.2917)),solid*torso*step(.35,fract(id*.4421)));
      vec2 joint=vec2(.32,-.2);
      q=mix(q,joint+turn(.3*sin(.8*stroke))*(q-joint),arm);
      q.y+=.1*sin(stroke-2.1*x)*sq(smoothstep(.55,-1.,x));
      q.y+=.018*sin(stroke-2.1*x);
      vec2 body=seat()+turn(dir()*(.09+.05*cos(.31*age)))*vec2(dir()*q.x,q.y)*7.4;
      // Every grain comes from the open water, and goes back to it.
      vec2 loose=vec2(26.,15.)*(vec2(fract(id*.38197),fract(id*.7323))-.5)+.6*vec2(sin(id),cos(1.7*id+.4*clock));
      vec2 way=mix(loose,body,here);
      return way+1.6*sin(pi*here)*vec2(sin(.37*body.y+id*.01),cos(.31*body.x+id*.01));
    }
  `;
  // First its shadow. Against bright water that is what a whale is.
  scatter(
    w,
    2200,
    /* glsl */ `
    if(omen.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,99.);}
    else{
      float x,here;
      vec2 way=whale(id*3.731,1.,x,here);
      p=cameraPosition+facing(way,-20.6);
      size=mix(.12,.36,here)*(.7+.6*fract(id*.311))*(1.+.4*smoothstep(-.5,-.2,x));
      // Far away, so the water has already taken some of its darkness.
      paint=mix(vec3(.0,.03,.1),vec3(.0,.11,.24),fract(id*.532));
      alpha=.34*here*here;
    }
  `,
    { glow: false, order: -3, code, fragment: 'float r2=dot(st,st);gl_FragColor=vec4(paint,alpha*smoothstep(1.,.15,r2));' }
  );
  // Then the plankton that glows where it swims, and the rings of its song.
  scatter(
    w,
    8200,
    /* glsl */ `
    if(omen.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,99.);}
    else{
      float age=omen.y,hot=fract(id*.61803);
      if(idx<7000){
        float x,here;
        vec2 way=whale(id,0.,x,here);
        p=cameraPosition+facing(way,-19.+1.4*sin(id));
        // Light runs through it from the head to the flukes.
        float run=bell(3.4*(x-1.4+2.8*fract(.21*age)));
        size=.036*(.6+1.*hot*hot)*(1.+.9*run)*(1.+1.2*glintHit.x);
        paint=mix(dye[1],dye[2],sat(.25+.6*hot+.5*run));
        alpha=here*(.5+.6*run+.2*lightBand(idx))*(.78+.22*sin(id+3.*clock));
      }else{
        // Its song: rings that open from the head.
        float ring=mod(id,3.),k=fract(.19*age+ring/3.),a=2.39996*id;
        vec2 mouth=seat()+turn(dir()*.09)*vec2(dir()*5.8,.1);
        float r=.5+5.4*k;
        p=cameraPosition+facing(mouth+r*vec2(cos(a),sin(a))*(1.+.012*sin(9.*a)),-18.6);
        size=.026*(.7+.7*hot);
        paint=mix(dye[2],vec3(1.),.25);
        float ahead=.5+.5*cos(a)*dir();
        alpha=sq(omen.x)*sin(pi*k)*(1.-k)*sq(ahead)*(.5+.9*punch.x);
      }
    }
  `,
    { points: true, order: -2, code }
  );
}

// The central swimmer banks past the camera, revealing the pale ventral
// spots and gills. The following rays undulate with different delays.
export function manta(models, seed) {
  const w = studio(models, seed, 'manta', { bloom: 0.126, exposure: 0.93 });
  w.palette([0x1431a1, 0x06d4fe, 0x52ffd1], [0x264ded, 0x00edc4, 0xacfef3], [0x2440b7, 0x956bff, 0x29f5ff]);
  water(w, false);
  leviathan(w);
  const group = squadron(w.design);
  const count = [1, 2, 5][group.formation];
  w.uniforms.wingPlan = { value: new Float32Array([group.formation, group.above, group.lead, group.speed]) };
  const pose = `
    uniform vec4 wingPlan;
    vec3 pivot;
    float phase,span,scale,seat;
    mat2 bank,face;
    void ray(int n){
      readFields(n*73+16);
      float i=float(n);
      seat=.38*i;
      phase=(wingPlan.w+.13*cos(i+salt))*swift+i*1.27+.86*A.w+.38*B.x;
      span=3.96+.31*A.x+.24*movement.y;
      scale=1.;
      bank=turn(.197*sin(.51*swift+i*2.)+.117*movement.w+.088*D.w);
      face=turn(.36*sin(.32*swift+2.*i)+.34*lens.w);
      pivot=vec3(.46*sin(.26*swift),.31*sin(phase+.64)+.34*C.y,.43*sin(swift*.47));
      if(wingPlan.x==1.){
        float side=n==0?wingPlan.z:-wingPlan.z;
        scale=.668+.057*B.y;
        pivot+=vec3(side*(2.86+.167*cos(swift*.41)),.44*side*wingPlan.y,side*.73);
      }else if(n>0){
        float side=n%2==0?-1.:1.;
        float lag=sin(.29*swift+2.31*i);
        scale=.373+.091*B.y+.048*E.x;
        pivot+=vec3(side*(n<3?3.91:4.18)+.43*A.z+.44*lag,
          wingPlan.y*(-1.18+.59*lag+.35*D.z),(n<3?-2.54:3.4)+.51*E.z);
      }
    }
    vec3 swim(vec3 p){
      p.xy=bank*p.xy;
      p.xz=face*p.xz;
      return pivot+p*scale;
    }
    vec3 wing(float x,float v,float side){
      float u=abs(x);
      // A pressure wave crosses the spar. Let the trailing edge
      // catch up after the leading edge and fold the two tips in turn.
      vec3 flap=chordAt(.61*u+.34*v*(1.-u),seat+.23*x);
      float s=sin(phase-1.74*u-1.06*mix(v,.61,u*u)+.42*flap.y);
      float fin=smoothstep(.066,1.08,u);
      float leading=1.43-1.86*pow(u,1.29)+.214*bell((u-.174)*11.);
      float trailing=-.43-1.86*pow(1.-u,2.44);
      float h=1.53*fin*s*(.92+.16*wash.y+.217*strain().x);
      h+=.086*fin*cos(phase-7.*v)*(1.-u)+.067*sin(phase-5.*v)*(1.-u);
      h+=fin*(-.46*flap.x+.37*flap.z*(v-.37)*(1.-u)+.21*flap.z*u*u);
      float belly=.35*bell(u*4.)+.066*(1.-u);
      float thick=belly*sqrt(max(0.,sin(v*pi)));
      h+=side*thick;
      float width=span*x*(1.-.128*fin*s*s);
      return swim(vec3(width,h,mix(leading,trailing,v)));
    }
  `;
  const wings = sheet(
    w,
    2 * count,
    92,
    32,
    `
    float side=idx%2==0?1.:-1.;
    ray(idx/2);
    float x=st.x*2.-1.;
    p=wing(x,st.y,side);
    paint=vec3(x,side,.42*A.x+.59*E.w+.21*C.z);
    alpha=scale;
  `,
    {
      code: pose,
      fragmentCode: normals,
      fragment: `
    float x=abs(paint.x), y=st.y;
    vec3 n=viewNormal(at);
    float rim=sq(1.-sat(dot(n,normalize(cameraPosition-at))));
    vec2 local=vec2(x*2.3,y*(1.-.63*x));
    float web=noise(11.*local+1.16*paint.z);
    float fire=bell(7.*(x-fract(.43*swift+.11*paint.z)));
    vec2 spots=vec2(x*34.,(y+.31*x)*18.)+.82*web;
    spots.x+=.5*mod(floor(spots.y),2.);
    float seed=hash21(floor(spots)+salt);
    float d=length(fract(spots)-.5);
    float spot=bell(d*6.)*smoothstep(.41,.93,seed)*smoothstep(.081,.23,x);
    float stripe=bell(7.3*(y-.172-.13*web))*(1.-smoothstep(.54,.95,x));
    float fringe=bell(61.*y)+bell(33.*(y-.97));
    float signal=sin(23.*x+2.*web-1.42*swift);
    vec3 skin=dye[0]*(.065+.11*web+.14*stripe)+vec3(.001,.011,.031);
    if(paint.y>0.){
      skin+=dye[1]*(.18*stripe+.066*signal*signal+.23*fringe);
      skin+=dye[2]*spot*(.51+.92*glintHit.z+2.27*fire+.38*glintHit.w);
      skin+=dye[2]*stripe*fire*(.3+.56*lightLevel.y);
    }else{
      float crease=y-1.6*x*x;
      float gill=pow(.5+.5*cos(96.*crease),7.)*smoothstep(.14,.21,crease)*
        (1.-smoothstep(.49,.55,crease))*bell(16.*(x-.124));
      skin=mix(skin,vec3(.28,.59,.68),.8*(1.-smoothstep(.19,.96,x)));
      skin*=1.-.84*gill-.57*spot;
      skin+=dye[1]*fringe*.31;
    }
    // Let the bass pick out the leading edge even during a slow bank.
    skin+=dye[1]*glintHit.x*(.165*fringe+.21*fire*stripe+.036*rim);
    // A bar of refracted light sweeps both sides of the fin as each
    // note trails off. No change to the silhouette or the pilot fish.
    vec2 drift=vec2(.38*reverb.z+.11*wash.x,.22*reverb.y+.17*wash.w);
    float shimmer=noise(local*6.41+vec2(.21*swift,0.)+web*.52+drift);
    float beam=bell(14.*(shimmer-.64));
    vec3 lit=skin*(.79+.39*n.y+.43*beam+.119*wash.z);
    lit+=rim*(.073+.18*sat(n.y))*dye[2]+.086*beam*dye[1];
    float lip=bell(38.*(y-.023))*bell(8.7*x);
    lit*=1.-.93*lip;
    lit=mix(vec3(.005,.055,.116),lit,smoothstep(.166,.844,alpha));
    gl_FragColor=vec4(lit,1.);
  `,
    }
  );
  if (typeof MIDWINTER_QA !== 'undefined' && MIDWINTER_QA)
    w.subject = { mesh: wings, instances: group.formation === 1 ? 4 : 2, kind: group.formation };
  // Two unfurling cephalic fins, a long whip tail and a swept dorsal fin.
  sheet(
    w,
    2 * count,
    42,
    14,
    `
    float signX=idx%2==0?-1.:1.;
    ray(idx/2);
    float t=st.x;
    float a=st.y*4.28-2.08+1.96*t;
    float r=.27*(1.-.69*t);
    p=vec3(signX*(.52+.49*t+.17*sin(t*3.77)+r*sin(a)),.084-.31*t+.21*sq(t)+.65*r*cos(a),1.13+1.07*t);
    p.y+=.076*sin(phase-2.*t)+.19*t*t*sq(sin(phase*.47));
    p=swim(p);
    paint=mix(dye[0]*.133,vec3(.6,.82,.87),sat(.25-.54*cos(a)+.08*wash.x));
    alpha=scale;
  `,
    {
      code: pose,
      fragmentCode: normals,
      fragment: `
    vec3 n=viewNormal(at);
    gl_FragColor=vec4(paint*(.76+.38*n.y)*alpha+.035*dye[1],1.);
  `,
    }
  );
  sheet(
    w,
    2 * count,
    18,
    14,
    `
    float side=idx%2==0?-1.:1.;
    ray(idx/2);
    vec3 q=orb(st);
    p=swim(vec3(side*.813,.067*sin(phase-.45)+.049,1.325)+q*vec3(.13,.116,.131));
    paint=q;
  `,
    {
      code: pose + globe,
      fragment: `
    float k=length(paint.xy);
    vec3 ink=mix(vec3(.001,.002,.011),dye[1]*.184,smoothstep(.51,.81,k));
    ink+=.35*dye[2]*bell(15.*(k-.57))+.97*bell(7.*length(paint.xy-vec2(-.13,.22)));
    gl_FragColor=vec4(ink,1.);
  `,
    }
  );
  sheet(
    w,
    count,
    84,
    8,
    `
    ray(idx);
    float x=st.x;
    float a=st.y*tau;
    float r=.067*(1.-x)+.008;
    p=vec3(r*cos(a)+.72*x*sin(phase*1.17-x*6.),
      .08*sin(phase-4.76)+r*sin(a)+.32*x*cos(phase-6.*x),-1.85-4.96*x);
    p=swim(p);
    paint=mix(dye[0]*.14,dye[2]*.31,bell(27.*(x-fract(.42*swift))));
  `,
    { code: pose }
  );
  sheet(
    w,
    count,
    15,
    9,
    `
    ray(idx);
    u=st.x;float h=st.y;
    p=swim(vec3(.071*sin(phase)*h,.039+.52*h*sin(pi*u),-1.02-1.13*u-.61*h*sin(pi*u)));
    paint=mix(dye[0]*.13,dye[1]*.42,h*h);
  `,
    { code: pose }
  );
  // Small striped fish swim in the ray's slipstream. Follow the
  // spine without inheriting the wing flap. Each tail and lateral
  // line reads a separate row from the three moving fields.
  const escorts =
    pose +
    `
    vec3 pilot(vec3 local){
      vec4 course=A, lane=B, tint=E, wake=F;
      int k=idx;
      int leader=wingPlan.x==1.?k%2:0;
      float flank=(wingPlan.x==1.?k/2:k)%2==0?-1.:1.;
      ray(leader);
      float idling=sin(.61*swift+float(k)*1.37+.61*wake.x);
      float drift=1.11+.25*float(k/2)+.29*lane.z+.23*idling;
      float ahead=1.18+.46*course.y-.57*float(k/2)+.61*idling;
      vec3 escort=vec3(flank*drift,wingPlan.y*(.88+.18*tint.w+.27*lane.y),ahead);
      float size=.41+.079*course.z+.067*tint.z;
      float phase0=swift*10.1+float(k)*2.4;
      local.x+=sin(phase0+3.1*local.z)*(.02+.24*sq(.5-local.z));
      local.xz=turn(.23*idling+.33*lane.z)*local.xz;
      float amber=sat(.5+.42*tint.x+.241*course.w);
      paint=mix(vec3(.29,.79,.84),vec3(1.,.53,.116),amber)*(.93+.27*beat(k));
      return swim(escort+size*local);
    }
  `;
  sheet(
    w,
    group.escorts,
    16,
    8,
    `
    float h=sin(pi*st.x);
    float r=.127*max(.0,h)*(.92+.27*cos(st.x*pi))+.014;
    p=pilot(vec3(r*cos(st.y*tau),1.38*r*sin(st.y*tau),.5-st.x));
  `,
    {
      code: escorts,
      fragment: `
    float stripe=smoothstep(.28,.63,cos(st.x*29.))*smoothstep(.14,.32,st.x);
    float eyes=bell(28.*(st.x-.139))*abs(cos(st.y*tau));
    gl_FragColor=vec4(paint*(1.-.79*max(stripe,eyes)),1.);`,
    }
  );
  sheet(
    w,
    group.escorts,
    4,
    2,
    `
    float f=st.x*2.-1.;
    float k=st.y;
    p=pilot(vec3(0.,f*(.026+.126*k),-.47-k*(.11+.087*abs(f))));
  `,
    { code: escorts }
  );
  // A line of light peels off each wing tip as the animal glides forward.
  scatter(
    w,
    4096,
    `
    vec4 silk=A,seed=E;
    float x=fract(1.4186*id+.271*swift);
    float signX=idx%2==0?-1.:1.;
    ray(wingPlan.x==1.?(idx/2)%2:0);
    p=wing(signX*(.99-.14*fract(.0641*id)),.83,.1);
    p+=vec3(silk.x*.39,.61*seed.y+.67*sin(x*8.-phase),-6.31)*x;
    p+=.19*silk.xyz+vec3(.365*seed.x,.23*seed.z,.1)*x;
    size=.013+.026*fract(id*.3731);
    paint=mix(dye[2],dye[1],sat(.5+.51*seed.z));
    alpha=falloff(x)*(.163+.254*lightBand(int(11.*x))+.29*lightLevel.z);
  `,
    { code: pose, points: true }
  );
  w.updates.push(() => {
    const v = w.movement.pose,
      t = w.time;
    const { yaw: a, distance: r, pitch: h, fov, fit } = glide(group, t, v);
    w.view(
      [r * Math.sin(a) * Math.cos(h), r * Math.sin(h), r * Math.cos(a) * Math.cos(h)],
      [0.31 * Math.sin(0.26 * t) + 0.113 * v[7], 0, -0.33],
      fov,
      fit
    );
  });
  return w;
}
