import * as T from 'three';
import { studio, backdrop, scatter, sheet, batch, additive } from './stage.js';

export function silks(models, seed) {
  const w = studio(models, seed, 'silks', { bloom: 0.109, exposure: 0.77 });
  w.palette(
    [0x06fac7, 0x2362fd, 0xff784e],
    [0xfcab33, 0xfb2356, 0x4a5dfb],
    [0x00ccec, 0x5847ed, 0xff4975],
    [0xef3b8c, 0x6810ff, 0x35f4ea]
  );
  backdrop(
    w,
    `
    vec3 sky(vec3 ray,vec2 xy){
      return vec3(.0017,.0021,.0091)+.033*ramp(sat(.46+.32*xy.x))*bell(.76*length(xy));
    }`
  );
  // Per-knot steering with a continuous transverse vector. Fine threads
  // and passing sparks use the same cloth coordinates as the wide folds.
  const silk = `
    vec3 fiber(float k,float x,float side){
      float t=swift*.51;
      float phase=k*2.39996;
      float fx=x*1.76+.63*sin(x*.89-t);
      vec4 g=fieldAt(neuralA,field1,16,vec2(1.12*x-.36*t,k*.17+t*.43));
      vec4 curl=fieldAt(neuralB,field2,8,vec2(2.41*x+.16*t,phase+.217*t));
      float radius=1.42+.69*sin(1.34*x+t+phase)+.49*movement.x;
      float a=fx-.73*t+phase+.38*g.z;
      float height=radius*sin(a)+.43*cos(3.4*x+.84*t)+.34*g.w;
      float wave=1.37*cos(a)+.43*curl.y+.51*sin(t*.47+phase);
      float angle=2.6*x+1.43*cos(t*.79+phase)+.52*curl.z+movement.w;
      float width=(.54+.143*B.y+.316*beat(int(k)))*(.83+.43*sin(a*.62+t));
      vec2 q=turn(angle)*vec2(side*width,(side*side-.5)*.46*width);
      height+=q.x+.37*E.z+.17*sin(3.*a+F.w+side*3.);
      height+=.3*sin(t+phase)*movement.y;
      wave+=q.y;
      return vec3(x*2.48+.96*cos(a+.49*t),height,wave);
    }
  `;
  sheet(
    w,
    12,
    204,
    32,
    `
    float x=8.*st.x-4.,side=2.*st.y-1.;
    float a=sin(id*2.399+.917*x+.531*swift);
    p=fiber(id,x,side);
    paint=ramp(sat(.52+.46*a+.21*D.z+.11*E.x+.168*movement.z));
    alpha=(.32+.14*A.x+.11*B.z)*(.86+.43*beat(idx));
  `,
    {
      material: additive,
      code: silk,
      fragment: `
    // A dot product just above 1 on a fold must never raise a negative
    // base to a fractional power. One NaN spreads through all glow mips.
    vec3 normal=cross(dFdx(at),dFdy(at));
    vec3 n=normal*inversesqrt(max(dot(normal,normal),1.e-24));
    float edge=pow(1.-sat(abs(dot(n,normalize(cameraPosition-at)))),1.83);
    float twill=st.y*67.+.14*sin(19.*st.x+st.y);
    float streak=pow(.5+.5*cos(twill*tau),5.)/(1.+2.6*fwidth(twill));
    float gleam=pow(.5+.5*cos(st.y*tau*8.),7.);
    float rim=bell((st.y-.019)*112.)+.76*bell((st.y-.976)*139.);
    float light=.114+.35*edge+.93*streak+.346*gleam+1.16*rim;
    gl_FragColor=vec4(paint+.083*edge,alpha*light);
  `,
    }
  );
  scatter(
    w,
    21504,
    `
    int k=idx%12;
    float v=fract(id*.08167+swift*.073+.027*C.x);
    float side=1.21*B.y+.186*E.x;
    vec3 jitter=.16*A.xyz+.12*F.xyz;
    decode(k);
    p=fiber(float(k),v*8.-4.,side)+jitter;
    size=.032+.021*D.x+.017*beat(k);
    paint=ramp(sat(.49+.47*sin(id*2.399+v*7.336+.531*swift)+.21*D.z+.11*E.x+.168*movement.z));
    alpha=falloff(v)*(.264+.162*B.z+.38*beat(k));
  `,
    { code: silk }
  );
  w.updates.push(() => {
    const v = w.movement.pose;
    w.view(
      [1.76 * v[4], 1.36 * v[5] + 0.81 * Math.sin(0.22 * w.time), 11.1 + 0.76 * v[6]],
      [0.47 * v[4], 0.27 * v[7], 0],
      37.1,
      1.31
    );
  });
  return w;
}

// A moving rose window. Work in folded polar coordinates so neighboring
// facets share a seam. Each of the nested rings uses a separate band.
export function prism(models, seed) {
  const w = studio(models, seed, 'prism', { bloom: 0.103, exposure: 0.794 });
  w.palette([0x0462df, 0x12ecbc, 0xffac25], [0x2456fb, 0xe62a84, 0xffcf35], [0x186ace, 0x831edf, 0x67e4ff]);
  const order = [6, 8, 9, 10, 12][Math.min(4, Math.floor((w.design[9] + 1) * 2.4999))];
  const rose = `
    const float petals=${order}.;
    float angular(float a,float n){return abs(mod(a*n/tau+.5,1.)-.5)*tau/n;}
    mat2 rot(){return turn(.093*swift+.36*lens.w);}
    vec2 center(){return vec2(.37*lens.x+.16*sin(swift*.24),.12*lens.y);}
    float scale(){return 1.08+.129*lens.z+.048*tone.x;}
  `;
  backdrop(
    w,
    `${rose}
    vec3 sky(vec3 ray,vec2 xy){
      vec2 p=rot()*(xy-center())/scale();
      float r=max(.0001,length(p));
      float phi=atan(p.y,p.x);
      float d=angular(phi,petals);
      vec2 uv=vec2(cos(d),sin(d))*r;
      vec4 lensing=fieldAt(neuralA,field1,16,uv*9.+.24*swift);
      vec4 color=fieldAt(neuralA,field2,8,uv*6.-.19*swift);
      float crystal=fbm(uv*47.+lensing.zw*.48);
      float swirl=.084*sin(.76*swift+7.*r)+.046*lensing.z;
      vec3 light=vec3(.002,.008,.019);
      // When one wheel covers the next, leave a warm inlay along
      // the bevel, then a narrow, dark lead line.
      for(int i=4;i>=0;i--){
        float j=float(i);
        float n=i==4?petals*2.:petals;
        float alpha=angular(phi+.5*j*tau/petals+swirl+.062*j*sin(.54*swift),n);
        vec2 q=vec2(cos(alpha),sin(alpha))*r;
        float rad=.163*pow(1.817,j);
        float outwards=beat(i*2);
        vec2 g=q/rad;
        float u=g.x+.046*lensing.y+.035*outwards;
        float v=g.y*n/tau;
        float width=abs(u-.657)*1.46+v;
        float cusp=length(vec2(u-.59,v*.94));
        float outline=mix(width,cusp*1.39,.36+.26*movement.x);
        if(outline>.615)continue;
        float wall=min(.615-outline,v*2.4);
        float line=min(abs(outline-.46),abs(u-.65)*.83);
        float edge=min(wall,line);
        float phase=.141*j+.46*smoothstep(.64,.66,u)+.24*smoothstep(.45,.47,outline)+.077*color.w;
        vec3 hue=ramp(.5+.49*sin(phase*tau+movement.z+.21*swift));
        float tex=.43+.67*crystal+.24*lensing.x;
        float facet=dot(normalize(vec2(u-.65,v+.001)),vec2(-.56,.74));
        float glint=bell((u+v*.67-.72+.09*sin(swift*.56+j))*16.);
        light=hue*(.21+.46*facet+.24*glint)*tex;
        light+=hue*(.18*step(v,.114)+.11*step(.46,outline));
        light=mix(light,vec3(.009,.005,.016),1.-smoothstep(.005,.024,edge));
        light+=vec3(.89,.47,.119)*bell((wall-.041)*81.)*.78;
        light+=hue*(.22+.44*beat(i*2+1))*bell((line-.032)*56.);
      }
      vec4 soul=fieldAt(neuralB,field3,8,uv*14.+.613*swift);
      light+=dye[2]*(.15+.074*soul.x)*bell(r*6.);
      float jewel=length(uv-vec2(.848+.076*movement.y,0.));
      light+=dye[2]*(.74+.37*soul.z)*(bell((jewel-.084)*172.)+bell(jewel*26.));
      light*=1.-.63*smoothstep(.82,1.73,r);
      return light;
    }`
  );
  scatter(
    w,
    7056,
    `
    float r=.21+1.39*fract(id*.1826)+.082*D.z;
    float a=id*tau/petals+.091*E.w+.083*B.x+.041*swift;
    vec2 uv=turn(a)*vec2(r,0.);
    vec2 pt=transpose(rot())*uv*scale()+center();
    p=vec3(pt*3.62,.047*F.x+.18*C.y);
    size=.034+.022*A.z+.021*beat(idx);
    paint=mix(dye[2],vec3(.93,.88,1.),sat(E.w+.3));
    alpha=.42*(.48+.46*B.z+.53*beat(idx));
  `,
    { code: rose }
  );
  w.updates.push(() => w.view([0, 0, 10], [0, 0, 0], 39.8, 1));
  return w;
}
export function ferro(models, seed) {
  const w = studio(models, seed, 'ferro', { bloom: 0.107, exposure: 0.869 });
  w.palette([0x1daafb, 0xae15de, 0xffc95a], [0x18ffe4, 0x1c5eff, 0xff442e], [0xff8a20, 0xef1762, 0x5587ff]);
  backdrop(
    w,
    `
    vec3 sky(vec3 ray,vec2 xy){
      vec2 p=xy-.12*lens.xy;
      float r=length(p);
      vec3 light=mix(dye[0],dye[2],smoothstep(-.7,.7,p.x));
      return vec3(.005,.006,.016)+light*(.081*bell(1.14*r)+.16*bell((r-.74)*2.21))
        +dye[1]*.033*bell((r-1.09)*8.);
    }`
  );
  const chrome = `
    vec3 polish(vec3 n,vec3 p,float glaze){
      vec3 v=normalize(cameraPosition-p),r=reflect(-v,n);
      float fresnel=pow(1.-sat(dot(n,v)),2.1);
      float s=r.y+.11*sin(.39*swift+2.6*r.x);
      vec3 tint=ramp(sat(.51+.47*r.x+.18*movement.z));
      float strip=bell((s-.42)*16.)+.57*bell((s+.47)*24.);
      float window=bell((r.x+.73)*8.)*smoothstep(.21,.29,r.y);
      float sun=pow(sat(dot(r,normalize(vec3(.39,.87,.21)))),19.);
      vec3 reflectance=mix(dye[0],dye[2],smoothstep(-.36,.36,r.x));
      vec3 sheen=.54+.45*cos((r.y+r.z*.6+glaze)*6.4+vec3(.1,2.1,4.1)+movement.z);
      vec3 c=vec3(.004,.006,.018)+tint*(.029+.12*sat(s));
      c+=reflectance*strip*.82+.82*sun+vec3(.42,.59,.78)*window;
      c+=fresnel*(.46*reflectance+.32*sheen);
      return c+.36*sheen*(.17+.67*fresnel+.54*strip);
    }
    vec3 spin(vec3 v){
      v.xz=turn(.146*swift+.37*lens.x)*v.xz;
      v.xy=turn(.18*swift+.39*lens.w)*v.xy;
      return v;
    }
  `;
  // Evaluate the same radial surface at the neighboring tangents for a
  // smooth reflection normal. Sampling by direction avoids a UV seam at
  // either pole. A crest raises a succession of magnetic peaks.
  batch(
    w,
    new T.SphereGeometry(1, 284, 162),
    1,
    `
    vec3 d=position;
    vec3 tangent=normalize(cross(d,abs(d.y)<.96?vec3(0.,1.,0.):vec3(1.,0.,0.)));
    vec3 up=cross(d,tangent);
    vec3 spot=melt(d);
    vec3 n=normalize(cross(melt(normalize(d+.003*tangent))-spot,melt(normalize(d+.003*up))-spot));
    p=spin(spot);
    paint=spin(n); alpha=spot.x*.19;
  `,
    {
      code:
        chrome +
        `
    vec3 melt(vec3 d){
      vec2 q=vec2(d.x+.71*d.z,d.y-.56*d.z);
      vec4 f=fieldAt(neuralA,field1,16,4.*q+.37*swift);
      vec4 h=fieldAt(neuralB,field2,8,2.6*d.zy-.21*swift);
      vec4 g=fieldAt(neuralA,field3,8,2.4*d.xz+.13*swift);
      float v=sat(.5+.49*d.y);
      float band=v*11.;
      int k=int(band);
      float energy=mix(beat(k),beat(min(11,k+1)),smoothstep(.0,1.,fract(band)));
      float pulse=.58*energy+.23*tone.w+.53*crest(v);
      vec3 nodes=d*(11.2+2.8*movement.y)+.48*f.xyz+.71*h.zyx;
      vec3 spines=.5+.5*cos(2.*nodes+sin(nodes.zxy));
      float serration=pow(max(0.,spines.x*spines.y*spines.z),2.13);
      float shape=sin(4.31*d.z+2.3*d.x+.74*swift)*cos(3.17*d.y-.57*swift);
      float lobes=.32*shape+.21*f.w+.29*g.w+.163*h.y;
      float radius=1.93+lobes+.089*pulse+(.19+.52*pulse+.13*movement.x)*serration;
      return radius*d*vec3(1.26+.13*movement.w,.96,1.06);
    }
  `,
      fragmentCode: chrome,
      fragment: 'gl_FragColor=vec4(polish(normalize(paint),at,alpha),1.);',
      material: { side: T.FrontSide },
    }
  );
  batch(
    w,
    new T.SphereGeometry(1, 20, 13),
    144,
    `
    float a=id*2.4+.29*swift+.32*A.x;
    float r=2.92+.62*B.z+.41*E.w+.26*C.y+.51*cos(1.63*a+swift*.17);
    float y=.94*sin(2.*a+.31*swift)+1.21*F.z+.58*D.x;
    vec3 root=vec3(1.29*r*cos(a),y,r*sin(a));
    float size=(.034+.23*pow(fract(id*.146),5.))*(.97+.26*C.z+.21*beat(idx));
    p=spin(root)+position*size;
    paint=normal;alpha=.17*B.y;
  `,
    {
      code: chrome,
      fragmentCode: chrome,
      fragment: 'gl_FragColor=vec4(polish(normalize(paint),at,alpha),1.);',
      material: { side: T.FrontSide },
    }
  );
  scatter(
    w,
    6300,
    `
    float a=id*2.4+.29*swift+.32*A.x;
    float r=3.46+.87*B.z+.41*E.w+.49*C.y;
    p=spin(vec3(1.29*r*cos(a),.94*sin(2.*a+.31*swift)+1.21*F.z+.58*D.x,r*sin(a)));
    paint=ramp(sat(.5+.52*C.z+.36*E.w));
    size=.024+.016*B.z+.013*beat(idx);
    alpha=.23+.23*D.y;
  `,
    { code: chrome }
  );
  w.updates.push(() => {
    const v = w.movement.pose;
    w.view([1.12 * v[4], 0.81 * v[5], 9.63 + 0.96 * v[6]], [0.48 * v[4], 0.27 * v[7], 0], 38.3, 1.18);
  });
  return w;
}
// A circular texture, one row per 30 Hz sample, shared between the two
// history visualizations. It contains twelve magnitudes, never PCM.
function attachHistory(w) {
  const tex = new T.DataTexture(w.meter.history, 12, 128, T.RedFormat, T.FloatType);
  w.uniforms.historyMap = { value: tex };
  w.uniforms.headRow = { value: 0 };
  w.updates.push(() => {
    w.uniforms.headRow.value = w.meter.head;
    tex.needsUpdate = true;
  });
  w.dispose = () => tex.dispose();
}
const history = `
  uniform highp sampler2D historyMap;
  uniform int headRow;
  float ago(int column,int delay){
    return texelFetch(historyMap,ivec2(column,(headRow-delay)&127),0).r;
  }
  float historyAt(float column,int delay){
    int k=int(clamp(column,0.,11.));
    float a=ago(k,delay),b=ago(min(k+1,11),delay);
    return mix(a,b,smoothstep(0.,1.,fract(column)));
  }
`;

export function helix(models, seed) {
  const w = studio(models, seed, 'helix', { bloom: 0.157 });
  attachHistory(w);
  w.palette([0xff605d, 0x9425b2, 0x34deff], [0x31a8ff, 0x0b8777, 0xe6fa75], [0xf56c25, 0xab164d, 0xff88e2]);
  backdrop(
    w,
    `
    vec3 sky(vec3 ray,vec2 xy){
      vec2 p=xy*vec2(.71,1.)+vec2(.011*swift,0.);
      float d=fbm(p*3.6+salt);
      vec3 haze=mix(dye[0],dye[2],sat(.47+.47*xy.x));
      return vec3(.002,.003,.013)+haze*(.012+.032*d)*bell(p.y*1.6)
        +dye[1]*d*d*.072;
    }`
  );
  const dna =
    history +
    `
    vec3 helix(float v,float side,float phase,float swell){
      vec4 twist=fieldAt(neuralA,field1,16,vec2(v*.59-.42*swift,swift*.27));
      vec4 wave=fieldAt(neuralB,field2,8,vec2(v*.76-.22*swift,3.5));
      float angle=v*(1.32+.24*movement.y)+.84*swift+.46*twist.w+.37*wave.y+phase;
      float radius=1.32+.27*twist.y+.17*wave.x+.23*movement.x+.31*swell;
      vec3 p=vec3(v,radius*cos(angle)*side,radius*sin(angle)*side);
      p.y+=.76*sin(.57*v-.38*swift)+.26*twist.z;
      p.z+=1.36*cos(v*.42+.29*swift)+.27*wave.w;
      p.xy=turn(.36*lens.w+.146*sin(swift*.16))*p.xy;
      return p;
    }
    float swelling(float x){
      float age=min(126.,abs(x)*11.);
      float a=historyAt(pitch*11.,int(age)),b=historyAt(pitch*11.,int(age)+1);
      return mix(a,b,fract(age));
    }
  `;
  sheet(
    w,
    18,
    300,
    1,
    `
    float x=20.*st.x-10.;
    float side=mod(id,2.)*2.-1.;
    float theta=(id-9.)*.023+.041*F.y;
    p=helix(x,side*(1.+.067*B.y+.021*st.y),theta,swelling(x));
    paint=mix(dye[0],dye[2],step(.0,side));
    alpha=falloff(st.x)*(.27+.14*E.w+.19*beat(idx));
  `,
    { code: dna, material: additive }
  );
  sheet(
    w,
    96,
    1,
    32,
    `
    float x=20.*u-10.;
    float a=ago(idx%12,int(abs(x)*11.));
    float side=st.y*2.-1.;
    vec3 mid=helix(x,side,0.,swelling(x));
    vec2 tangent=(helix(x,1.,0.,swelling(x))-helix(x,-1.,0.,swelling(x))).xy;
    p=mid;
    p.xy+=normalize(vec2(-tangent.y,tangent.x)+vec2(.0001,0.))*(st.x-.5)*(.037+.079*a);
    paint=mix(dye[0],dye[2],st.y);
    float r=abs(side);
    float width=sat(.81-a*.78+.13*B.w+.037*D.y);
    alpha=(.21+.56*a)*smoothstep(width-.14,width,r)*falloff(u);
  `,
    { code: dna, material: additive }
  );
  batch(
    w,
    new T.SphereGeometry(1, 14, 10),
    192,
    `
    float x=20.*((floor(id*.5)+.5)/96.)-10.;
    float side=mod(id,2.)*2.-1.;
    float pulse=ago((idx/2)%12,int(abs(x)*11.));
    p=helix(x,side,0.,swelling(x))+position*(.061+.021*A.x+.022*E.y+.045*pulse);
    float light=.49+.34*normal.z+.29*normal.y;
    paint=mix(dye[0],dye[2],step(0.,side))*light+
      vec3(.93,.96,1.)*pow(sat(dot(normal,normalize(vec3(-.21,.37,.66)))),7.);
  `,
    { code: dna }
  );
  scatter(
    w,
    40960,
    `
    float v=fract(id*.037783+.044*swift);
    float x=20.*v-10.;
    float side=mod(id,2.)*2.-1.;
    float band=swelling(x);
    float sigma=.16+.43*pow(fract(id*.1931),4.);
    p=helix(x,side*(1.+sigma*C.z),A.x*sigma,band);
    p+=sigma*(E.xyz+.39*D.xyz);
    size=.043+.019*F.x+.021*band;
    paint=mix(dye[0],dye[2],sat(.52+.48*side+.27*D.z));
    alpha=falloff(v)*(.41+.18*B.y+.21*band);
  `,
    { code: dna }
  );
  w.updates.push(() => {
    const v = w.movement.pose;
    w.view([2.8 * v[4], 1.68 * v[5], 10.29 + 0.92 * v[6]], [0.64 * v[7], 0, 0], 39.3, 1.28);
  });
  return w;
}
export function terrain(models, seed) {
  const w = studio(models, seed, 'terrain', { bloom: 0.152 });
  attachHistory(w);
  w.palette([0x1fe9ff, 0x4d24b9, 0xff2d77], [0x2effd5, 0x1455da, 0xff7349], [0x589df8, 0x6714a3, 0xfc4293]);
  backdrop(
    w,
    `
    vec3 sky(vec3 ray,vec2 xy){
      vec2 uv=ray.xy/max(.12,-ray.z);
      vec2 sun=uv-vec2(.17*movement.x,.139+.069*movement.y);
      float d=length(sun);
      float scale=.167+.016*movement.z;
      vec3 color=vec3(.002,.002,.012)+dye[1]*.24*bell(3.9*uv.y);
      color+=dye[2]*(.46*bell(8.71*uv.y)+.44*bell(3.11*d));
      float y=sun.y/scale;
      float stripe=1.-smoothstep(.38-.29*y,.42-.29*y,fract((-y+.23)*7.7));
      float disk=y>.24?1.:1.-stripe*sat(.61-.86*y);
      vec3 light=mix(dye[2]*1.6,vec3(1.68,1.18,.32),smoothstep(-.51,1.,y));
      color+=light*disk*(1.-smoothstep(scale-.0006,scale+.0006,d));
      return color;
    }`
  );
  scatter(
    w,
    4102,
    `
    vec2 q=vec2(fract(id*.712)-.5,fract(id*.3749));
    p=vec3(q*vec2(73.,16.),-28.)+.54*D.xyz+.74*F.xyz+.77*A.xyz;
    size=.097+.047*B.x+.073*beat(idx);
    paint=mix(dye[0],vec3(1.),.57);
    alpha=smoothstep(.24,.67,q.y)*(.39+.34*C.z);
  `
  );
  // The nearest ridge is now, with lows on the left. Older rows flow
  // to the horizon. Re-use a row after it has disappeared into the haze.
  const ridge =
    history +
    `
    vec3 mountain(float x,float age,out float energy){
      float column=11.*x;
      int tick=int(min(127.,age*127.+.001));
      energy=historyAt(column,tick);
      vec2 uv=vec2(column,age*14.-clock*3.28);
      vec4 peak=fieldAt(neuralA,field1,16,uv*.81);
      vec4 flow=fieldAt(neuralB,field2,8,uv*.43);
      vec4 road=fieldAt(neuralB,field3,8,uv*.64);
      float level=.46+.27*tone.w+.21*flow.x+.19*peak.y+.16*road.z;
      float wall=pow(abs(x-.5)*2.,2.7);
      float summit=1.62*wall+.44*peak.z+.52*flow.z+.46*sin(uv.x+uv.y);
      float h=level+summit+(1.63+.69*movement.x+.37*peak.x)*energy;
      float width=17.1+29.3*age;
      return vec3((x-.5)*width,-2.67+h-.83*age,5.41-age*27.);
    }
  `;
  sheet(
    w,
    1,
    198,
    127,
    `
    float energy;
    p=mountain(st.x,st.y,energy);
    paint=mix(dye[0],dye[2],sat(.82*energy+.31*st.y+.11*p.y+.08));
    alpha=energy;
  `,
    {
      code: ridge,
      fragment: `
    vec2 grid=st*vec2(44.,127.);
    vec2 q=abs(fract(grid+.5)-.5)/max(vec2(.001),fwidth(grid));
    float row=bell(q.y*1.94);
    float col=bell(q.x*1.91);
    float glint=bell(q.x*1.44)*bell(q.y*1.57);
    float near=1.-smoothstep(.03,.94,st.y);
    vec3 fill=mix(vec3(.006,.006,.028),dye[1]*.113,.71+.21*alpha);
    vec3 c=fill+paint*(.86*row+.22*col+.81*glint)*(.71+.33*alpha);
    gl_FragColor=vec4(mix(dye[2]*.376+dye[1]*.13,c,near),1.);
  `,
    }
  );
  scatter(
    w,
    2836,
    `
    float age=fract(id*.070624+.234*clock);
    float x=fract(id*.8412+.007*E.x);
    float k=floor(age*127.)/127.;
    float energy;
    p=mountain(x,k,energy);
    p.y+=.09+(.26+.66*energy)*abs(D.y)*(.78+.32*B.w);
    size=.048+.024*F.x+.025*energy;
    paint=mix(dye[0],dye[2],sat(.27+.46*energy+.27*A.w));
    alpha=falloff(age)*(.36+.47*energy);
  `,
    { code: ridge }
  );
  w.updates.push(() => {
    const v = w.movement.pose;
    w.view(
      [1.53 * v[4] + 0.71 * Math.sin(0.23 * w.time), 2.23 + 0.74 * v[5], 9.71 + 0.74 * v[6]],
      [0.81 * v[4], 0.93 + 0.14 * v[7], -6.82],
      47,
      1.34
    );
  });
  return w;
}
