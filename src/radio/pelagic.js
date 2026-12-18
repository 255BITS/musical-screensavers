import { studio, sheet, scatter } from './stage.js';
import { water, normals, globe, pigment, eye } from './ocean.js';

// The central swimmer banks past the camera, revealing the pale ventral
// spots and gills. The following rays undulate with different delays.
export function manta(models, seed) {
  const w = studio(models, seed, 'manta', { bloom: 0.126, exposure: 0.93 });
  w.palette([0x1431a1, 0x06d4fe, 0x52ffd1], [0x264ded, 0x00edc4, 0xacfef3], [0x2440b7, 0x956bff, 0x29f5ff]);
  water(w, false);
  const pose = `
    vec3 pivot;
    float phase,span,scale;
    mat2 bank,face;
    void ray(int n){
      decode(n*73+16);
      float i=float(n);
      phase=(1.61+.13*cos(i+salt))*swift+i*1.27+.86*A.w+.38*B.x;
      span=3.96+.31*A.x+.24*movement.y;
      scale=1.;
      bank=turn(.23*sin(.51*swift+i*2.)+.194*movement.w+.12*D.w);
      face=turn(.42*sin(.32*swift+2.*i)+.42*lens.w);
      pivot=vec3(.46*sin(.26*swift),.31*sin(phase+.64)+.34*C.y,.43*sin(swift*.47));
      if(n>0){
        scale=.57+.22*B.y+.094*E.x;
        pivot+=vec3((n%2==0?-1.:1.)*(5.1+2.47*fract(i*.72)+A.z),
          3.1*cos(3.8*i+.31*swift)+D.z,-4.2-i*1.96+1.94*E.z);
      }
    }
    vec3 swim(vec3 p){
      p.xy=bank*p.xy;
      p.xz=face*p.xz;
      return pivot+p*scale;
    }
    vec3 wing(float x,float v,float side){
      float u=abs(x);
      float s=sin(phase-1.74*u-1.06*mix(v,.61,u*u));
      float fin=smoothstep(.066,1.08,u);
      float leading=1.43-1.86*pow(u,1.29)+.214*bell((u-.174)*11.);
      float trailing=-.43-1.86*pow(1.-u,2.44);
      float h=1.53*fin*s*(.92+.16*wash.y+.16*punch.x);
      h+=.086*fin*cos(phase-7.*v)*(1.-u)+.067*sin(phase-5.*v)*(1.-u);
      float belly=.35*bell(u*4.)+.066*(1.-u);
      float thick=belly*sqrt(max(0.,sin(v*pi)));
      h+=side*thick;
      float width=span*x*(1.-.128*fin*s*s);
      return swim(vec3(width,h,mix(leading,trailing,v)));
    }
  `;
  sheet(
    w,
    14,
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
      skin+=dye[2]*stripe*fire*(.3+.56*punch.y);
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
    float shimmer=noise(local*6.41+vec2(.21*swift,0.)+web*.52);
    float beam=bell(14.*(shimmer-.64));
    vec3 lit=skin*(.79+.39*n.y+.43*beam+.119*wash.z);
    lit+=rim*(.073+.18*sat(n.y))*dye[2]+.086*beam*dye[1];
    float lip=bell(38.*(y-.023))*bell(8.7*x);
    lit*=1.-.93*lip;
    lit=mix(vec3(.005,.055,.116),lit,smoothstep(.34,1.,alpha));
    gl_FragColor=vec4(lit,1.);
  `,
    }
  );
  // Two unfurling cephalic fins, a long whip tail and a swept dorsal fin.
  sheet(
    w,
    14,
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
    14,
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
    7,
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
    7,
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
  // A line of light peels off each wing tip as the animal glides forward.
  scatter(
    w,
    4096,
    `
    vec4 silk=A,seed=E;
    float x=fract(1.4186*id+.271*swift);
    float signX=idx%2==0?-1.:1.;
    ray(0);
    p=wing(signX*(.99-.14*fract(.0641*id)),.83,.1);
    p+=vec3(silk.x*.39,.61*seed.y+.67*sin(x*8.-phase),-6.31)*x;
    p+=.19*silk.xyz+vec3(.365*seed.x,.23*seed.z,.1)*x;
    size=.013+.026*fract(id*.3731);
    paint=mix(dye[2],dye[1],sat(.5+.51*seed.z));
    alpha=falloff(x)*(.163+.254*beat(int(11.*x))+.29*punch.z);
  `,
    { code: pose, points: true }
  );
  w.updates.push(() => {
    const v = w.movement.pose,
      t = w.time;
    const a = 0.43 * Math.sin(0.24 * t) + 0.32 * v[4],
      r = 9.84 + 0.96 * v[6],
      h = 0.61 * Math.cos(0.22 * t) + 0.26 * v[5];
    w.view(
      [r * Math.sin(a) * Math.cos(h), r * Math.sin(h), r * Math.cos(a) * Math.cos(h)],
      [0.41 * v[7], 0, -0.36],
      39.1,
      1.53
    );
  });
  return w;
}
// A flamboyant cuttlefish. The lateral fins propagate a wave separately
// from the traveling bands of pigment across its dorsal mantle.
export function cuttle(models, seed) {
  const w = studio(models, seed, 'cuttle', { bloom: 0.106, exposure: 0.92 });
  w.palette([0x7e168b, 0xfc515c, 0xffcf52], [0x221791, 0xf7269b, 0x42ffe1], [0x202798, 0xff5637, 0x54fefa]);
  water(w, true, true);
  const swim = `
    float shape(float x){
      return pow(max(.0,sin(pi*x)),.63)*(.86+.31*x+.077*punch.x+.081*sin(1.6*swift));
    }
    vec3 mantle(float x,float a){
      float r=shape(x);
      return vec3(-3.32+4.67*x,.91*r*cos(a)+.31*x-.09,.95*r*sin(a));
    }
    vec3 cruise(vec3 q) {
      float wave=.52*swift;
      q.y+=.13*cos(.96*q.x+wave)+.14*sin(wave*1.12);
      q.yz=turn(.53*sin(.21*swift+.51*movement.x)+.38*movement.z)*q.yz;
      q.xy=turn(.14*sin(wave)+.14*lens.w)*q.xy;
      q.xz=turn(.23*cos(.71*wave)+.21*wash.y)*q.xz;
      return q;
    }
    float finWave(float x){
      return sin(33.*x+4.67*swift+.29*sin(11.*x-.74*swift)+.42*inflect.z);
    }
  `;
  const skin = { code: swim + globe, fragmentCode: normals, fragment: pigment };
  sheet(
    w,
    1,
    148,
    92,
    `
    float x=st.x,a=tau*st.y;
    vec4 cells=fieldAt(neuralA,field1,16,vec2(x*6.,3.*sin(a)+.081*swift));
    vec4 comb=fieldAt(neuralB,field2,8,vec2(x*4.1,cos(a)*8.));
    vec3 body=mantle(x,a);
    body.yz*=1.+.054*cells.x+.042*comb.y;
    p=cruise(body);
    paint=vec3(.54*cells.y+.339*comb.w,.27*D.x+.26*F.w,.44*A.x+.26*E.w);
  `,
    {
      ...skin,
      fragment: `
    vec3 n=viewNormal(at);
    vec3 v=normalize(cameraPosition-at);
    float x=st.x,y=st.y*tau;
    vec2 q=vec2(x*1.66,st.y*2.36+.074*sin(3.*y));
    float grain=noise(8.*q+.36*paint.z);
    float sweep=5.76*x+.26*cos(3.*y)+.36*grain+.13*paint.x+.102*inflect.y;
    float pulse=.5+.5*cos(1.79*swift-7.*x+paint.y);
    float stripes=cos(tau*(sweep+.17*swift+.22*pulse));
    float pale=smoothstep(.23,.77,stripes);
    vec3 red=mix(dye[0],dye[1],sat(pulse+wash.x*.63));
    vec3 pigment=mix(red*vec3(.56,.16,.53),red*(.92+.43*grain),pale);
    float emerald=bell(9.*(stripes+.34))*smoothstep(.53,.61,grain);
    vec2 pores=q*vec2(29.,16.)+1.39*grain+.54*sin(8.*q.yx);
    pores.x+=.5*mod(floor(pores.y),2.);
    float spots=bell(5.2*length(fract(pores)-.5))*(.38+hash21(floor(pores)+salt));
    pigment=mix(pigment,dye[2],sat(emerald+.83*spots*pow(pulse,3.)+.16*inflect.w));
    float edge=sq(1.-sat(dot(v,n)));
    float light=sat(.51+.55*dot(n,normalize(vec3(-.35,1.,.36))));
    float beat=bell(6.3*(x-fract(swift*.42)))*(.38+.84*punch.w);
    vec3 color=pigment*(.26+.8*light*light)+edge*vec3(.19,.32,.67);
    color+=dye[2]*beat*(.19+.91*spots+.32*pale)+.23*punch.z*emerald;
    gl_FragColor=vec4(color,1.);
  `,
    }
  );
  sheet(
    w,
    2,
    186,
    18,
    `
    float x=st.x,k=st.y,s=2.*id-1.;
    vec3 body=mantle(x,s*pi*.5);
    float wave=finWave(x);
    float width=shape(x)*(.47+.112*wave+.14*punch.y+.084*C.z);
    body.z+=s*(width*k-.095);
    body.y+=width*k*(.549*wave+.19*wash.x);
    body.x+=.128*sin(33.*x+4.67*swift)*k;
    p=cruise(body);
    paint=mix(dye[1],dye[2],.49+.43*wave+.13*E.w);
    alpha=.64+.21*B.y;
  `,
    {
      code: swim,
      material: { transparent: true, depthWrite: false },
      fragmentCode: normals,
      fragment: `
    float fringe=bell(16.*(st.y-.924));
    float ray=.5+.5*sin(127.*st.x*tau+3.3*st.y);
    vec3 n=viewNormal(at);
    vec3 color=paint*(.23+.39*ray+.16*n.y)+(.61*fringe+.17*ray)*dye[2];
    gl_FragColor=vec4(color,alpha+.27*fringe);
  `,
    }
  );
  sheet(
    w,
    3,
    58,
    44,
    `
    vec3 q=orb(st);
    if(idx==0)p=q*vec3(.864,.691,.87)+vec3(1.31,.107,0.);
    else p=q*vec3(.44,.416,.308)+vec3(1.51,.307,.645*(2.*id-3.));
    p=cruise(p);
    paint=vec3(st.x*1.51,st.y,.68+.12*A.x+.26*F.z);
    alpha=.85;
  `,
    skin
  );
  sheet(
    w,
    2,
    42,
    28,
    `
    float s=2.*id-1.;
    vec3 q=orb(st);
    p=cruise(vec3(1.555,.326,.856*s)+q*vec3(.329,.261,.151));
    paint=q;
  `,
    { code: swim + globe, fragment: eye(true) }
  );
  // Eight short arms and two extensible clubs. Their reach depends on
  // a slowly moving phrase, while short accents run along their ridges.
  sheet(
    w,
    10,
    72,
    14,
    `
    int j=idx%5;
    float x=st.x,a=tau*st.y;
    float side=idx<5?-1.:1.;
    float angle=side*(.38+float(j)*.63);
    float phase=2.41*id+1.51*D.z+.87*swift;
    float wiggle=sin(phase+7.1*x);
    float strike=pow(.5+.5*sin(.61*swift+1.21*movement.w),6.);
    float reach=j==2?1.81+.79*strike:1.21+.22*C.x;
    float t=x*(1.+.136*wiggle);
    float r=.149*pow(1.-x,1.31)+.019+(j==2?.136*bell(14.*(x-.89)):0.);
    float spread=.39+.35*x+.16*B.x+.14*wash.w+.19*sin(phase*.61)*x;
    p=vec3(1.824+reach*x+.144*x*wiggle,
        .11+spread*cos(angle)+.33*t*sin(phase+3.*x)+.19*t*wiggle+r*sin(a),
        spread*sin(angle)+.21*t*cos(phase+6.*x)+r*cos(a));
    p=cruise(p);
    paint=vec3(x,st.y*.36,.92+.31*A.x+.39*E.w);
    alpha=1.+.32*bell(11.*(x-fract(.48*swift+.18*D.y)))*punch.w;
  `,
    skin
  );
  scatter(
    w,
    3968,
    `
    float side=idx%2==0?-1.:1.;
    float age=fract(.719*id+.26*swift);
    float k=.14+.81*fract(.237*id+.186*C.z);
    vec3 q=mantle(k,side*pi*.5);
    q.z+=side*(.32+.22*B.y);
    q.y+=.22*finWave(k)+.29*C.y;
    p=cruise(q)+age*(vec3(-5.6,.9*sin(k*8.+swift),.35)+1.4*A.xyz+.63*F.xyz);
    size=.013+.026*fract(id*.372);
    paint=mix(dye[2],dye[1],sat(.42+.61*E.y+.28*wash.x));
    alpha=falloff(age)*(.184+.36*punch.z+.23*beat(idx));
  `,
    { code: swim, points: true }
  );
  w.updates.push(() => {
    const v = w.movement.pose,
      t = w.time;
    const a = 0.36 + 0.27 * v[4] + 0.34 * Math.sin(0.21 * t);
    const r = 9.35 + 0.77 * v[6] + 0.49 * Math.cos(t * 0.41);
    w.view(
      [Math.sin(a) * r, 1.39 + v[5] + 1.9 * Math.sin(0.29 * t), Math.cos(a) * r],
      [0.24 + 0.55 * Math.sin(0.34 * t) + 0.31 * v[4], 0.26 * Math.sin(0.71 * t), 0],
      37,
      1.49
    );
  });
  return w;
}
