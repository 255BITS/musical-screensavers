import { sheet, scatter, additive } from './stage.js';
import { globe } from './ocean.js';

// Two larger-scale chromatophore patterns unfold over the fine cells.
// Use material coordinates to keep the markings attached to moving skin.
export const coat = `
  if(coat>0){
    vec2 q0=paint.xy*vec2(5.,6.);
    float dance=.41*sin(q0.x*1.244-1.27*swift+.74*ink)+.16*tideIn.z+.19*tideOut.x;
    if(coat==1){
      q0.x+=mod(floor(q0.y),2.)*.5;
      vec2 drift=vec2(hash21(floor(q0)+salt),hash21(floor(q0)-salt))-.5;
      vec2 xy=fract(q0)-.5+.19*drift;
      float dist=length(xy);
      float extent=.218+.043*dance+.039*drift.x+.016*mass.y;
      float aa=.043+.59*fwidth(dist);
      float trace=bell((dist-extent)/aa)*smoothstep(-.87,.49,dance+drift.y+.33);
      gl_FragColor.rgb*=1.-.8*(1.-smoothstep(extent,extent+aa*2.,dist));
      gl_FragColor.rgb+=trace*mix(vec3(.029,.173,.87),vec3(.047,.87,1.18),.52+.84*dance);
    }else{
      float foam=sin(q0.x*5.63+.36*sin(6.28*q0.y)+2.37*ink+.31*beat(6)+.41*wash.y);
      float stripe=smoothstep(.19,.71,foam+.25*dance);
      gl_FragColor.rgb*=1.-.45*stripe;
      gl_FragColor.rgb+=vec3(.92,.74,.54)*bell(5.4*(foam-.31))*(.07+.36*diffuse+.11*mass.z);
    }
  }
`;

// A pair of beating wings, a translucent tapered tail and a warm core.
// The lead swimmer evades the actual tip of the searching arm.
export function seaAngels(w, guest, spine) {
  const pose =
    spine +
    globe +
    `
    uniform vec4 gaze;
    vec3 origin;
    float flutter,scale;
    mat2 tilt;
    void swimmer(int n){
      readFields(216+n*57);
      float i=float(n);
      float phi=.82*swift+4.17*i+2.*A.x;
      vec3 tip=fetchArm(${2 * guest.arm},1.).xyz;
      vec3 avoid=gaze.xyz-tip;
      origin=gaze.xyz+.47*avoid*exp(-1.41*dot(avoid,avoid));
      float far=step(.5,i);
      origin+=far*vec3(${guest.side}.0*(.37+.92*fract(.617*i)+.43*cos(phi)),
        .98*sin(phi*.54+1.3*i)+.3*C.z,-.72*i+.39*E.x);
      float flap=partAt(2.,.17+.22*i,.382*i);
      flutter=sin(4.64*swift+phi+.43*tideIn.y+1.21*flap);
      origin.y+=.046*cos(4.64*swift+phi);
      scale=mix(.457,.26+.046*C.y,far);
      tilt=turn(${guest.side}.0*.47+.35*cos(phi*.61)+.31*D.x+.15*tideOut.w);
    }
    vec3 swim(vec3 pt) {
      pt.xy=tilt*pt.xy;
      return origin+scale*pt;
    }
  `;
  const translucent = { code: pose, material: additive };
  sheet(
    w,
    guest.count * 2,
    17,
    18,
    `
    float signX=idx%2==0?-1.:1.;
    swimmer(idx/2);
    float t=st.x,span=sin(pi*t);
    float wing=(.22+.21*t)*span;
    vec3 local=vec3(signX*(.09+.717*t),.11+(st.y*2.-1.)*wing,0.);
    local.y+=t*(.75*flutter+.11*sin(4.*t-2.19*swift));
    local.z=.37*sin(t*2.83-flutter)+.16*st.y*span;
    p=swim(local);
    paint=mix(vec3(.16,.49,1.),vec3(.75,1.,.83),.47+.27*B.w+.19*lightBand(idx));
    alpha=.35+.33*mass.y+.26*lightBand(idx+6);
  `,
    {
      ...translucent,
      fragment: `
    float rim=bell(16.*(st.y-.91))+.52*bell(17.*(st.y-.12));
    float threads=pow(.5+.5*sin(38.*st.y+st.x*4.-swift),5.);
    gl_FragColor=vec4(paint,alpha*(.43+rim+.42*threads));
  `,
    }
  );
  sheet(
    w,
    guest.count * 4,
    24,
    15,
    `
    int j=idx%4;
    swimmer(idx/4);
    vec3 q=orb(st);
    if(j==0) {
      q*=vec3(.20,.66,.19);
      q.xz*=1.+.73*q.y;
      q.x+=.23*min(0.,q.y)*sin(swift*2.+q.y*3.);
      q.y-=.065;
    }else if(j==1){
      q*=vec3(.115,.31,.14);
      q.y+=.157;
    }else{
      q*=vec3(.034,.151,.04);
      q.x+=(j==2?1.:-1.)*(.1+.31*q.y);
      q.y+=.57;
    }
    p=swim(q);
    paint=j==1?vec3(1.12,.37,.11):mix(vec3(.26,.64,1.),dye[2],.23);
    alpha=j==1?.74+.34*lightBand(idx):.21+.13*mass.z;
  `,
    translucent
  );
  scatter(
    w,
    guest.count * 360,
    `
    vec4 dart=D,spore=E;
    float age=fract(.11*swift+.76831*id+.048*F.z);
    swimmer(idx%${guest.count});
    p=origin+vec3(${guest.side}.0*.46+.46*spore.x,-.36-.7*age+.46*dart.w,-.71)*age;
    p+=.21*dart.xyz;
    paint=mix(dye[2],vec3(1.,.53,.17),.5+.51*spore.y);
    size=.016+.014*dart.z;
    alpha=falloff(age)*(.27+.45*lightBand(idx)+.29*glintHit.w);
  `,
    { code: pose, points: true }
  );
}
