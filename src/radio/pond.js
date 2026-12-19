import * as T from 'three';
import { studio, backdrop, sheet, scatter, batch } from './stage.js';
import { normals } from './ocean.js';

import { school } from './encounters.js';
// The spine follows an ellipse with a travelling lateral wave. All meshes
// of a fish use this frame, including the loose trailing edge of its fins.
// A change in tempo advances the head first and reaches the tail later.
const spine = /* glsl */ `
  uniform vec4 formation,route;
  vec2 orbit;
  float seat,angle, directionOfSwim, scale, depth, stroke, seed, force, span, roll, drift, variety;
  void fish(int i) {
    readFields(61*i+71);
    float k=float(i);
    variety=mod(k+route.w,route.z);
    bool school=k>=formation.x;
    scale=school?.594+.069*C.y:1.276-.1*formation.x+.085*B.w+.052*movement.y;
    orbit=school?vec2(4.49,2.75):vec2(2.58,1.52);
    orbit+=vec2(-.49*route.y,route.y)+vec2(.149,.128)*sin(.31*swift+.73*salt);
    drift=.19*cos(.27*swift+2.094*k+salt);
    orbit+=vec2(drift,.87*drift);
    orbit+=vec2(.26*A.z+.12*wash.z,.164*B.x+.12*movement.w);
    directionOfSwim=formation.z*(school?formation.w:1.);
    seed=k*13.11+salt;
    float slot=school?(k-formation.x)/formation.y:k/formation.x;
    seat=slot+.18*float(school);
    angle=directionOfSwim*swift*(school?.145:.214)+tau*slot
      +.24*salt+.108*A.y+.21*movement.z+.33*drift;
    force=.74*beat((i*5)%12)+.24*mass.x;
    depth=school?-.74-.106*k:.11-.061*k;
    depth+=.135*cos(swift*.54+k)+.067*D.z;
    stroke=swift*(2.42+.37*sin(seed))+1.4*k+.72*B.z;
    roll=.42*B.y+.38*sin(.62*swift+seed);
    span=.89+.13*A.w+.094*wash.y;
  }
  float widthAt(float s){
    float head=sqrt(sat(s/.157))*sqrt(1.-.42*sat(s/.157));
    return (.114+.45*exp(-5.15*sq(s-.32)))*head*(1.-.19*s)*span;
  }
  // s=0 at the mouth, 1 at the peduncle, >1 across the caudal fin.
  vec2 axis(float s){
    float u=s-.39;
    // First harmonic of inverse arc length. Keep body length through
    // the tight turns, especially for the smaller outer school.
    float a=angle-directionOfSwim*4.54*u*scale/(orbit.x+orbit.y);
    a+=.45*(orbit.x-orbit.y)/(orbit.x+orbit.y)*sin(2.*a);
    vec2 dir=vec2(cos(a),sin(a));
    float flex=(.052+.223*sq(s)+.022*force)*sin(stroke-5.22*s+.27*A.w);
    // A bend changes sign as it travels aft. All cross sections,
    // pectorals, shadows and both sides of the wake use this tangent.
    vec4 kick=excitationAt(0.,.073+.62*s);
    flex+=sq(s)*(.148*shareOf(kick,seat)*cos(stroke-4.31*s)+.075*kick.g);
    vec2 v=dir*(orbit+scale*flex);
    v=turn(route.x+.11*sin(salt)+.056*movement.w)*v;
    return v+vec2(.19*movement.y,.108*movement.x);
  }
  vec3 swim(float s,float side,float up){
    vec2 tangent=normalize(axis(s-.012)-axis(s+.012));
    vec2 crossSection=turn(roll*.47)*vec2(side,up)*scale;
    return vec3(axis(s)+vec2(-tangent.y,tangent.x)*crossSection.x,
      depth+crossSection.y+.048*sin(stroke-4.13*s));
  }
`;

const scales = /* glsl */ `
  vec3 n=viewNormal(at),v=normalize(cameraPosition-at);
  float back=1.-sat(dot(n,v));
  float side=paint.x;
  float kind=paint.y;
  vec2 p=vec2(st.x,side);
  vec4 cell=fieldAt(neuralA,field2,8,p*vec2(4.62,2.14)+salt+kind);
  vec4 glint=fieldAt(neuralB,field3,8,at.xy*2.5+vec2(.23*swift,.16*clock));
  vec2 spotUV=vec2(6.7*p.x,1.45*p.y)+.18*cell.xy+salt+kind*9.1;
  float blot=fbm(spotUV)*.89+.11*noise(spotUV*8.3);
  float black=fbm(spotUV*1.42+23.);
  float head=bell(17.*(p.x-.142))*bell(1.7*p.y);
  float mark=smoothstep(.47,.536,blot+.53*head+.057*cell.z);
  vec3 base=mix(vec3(.88,.78,.61),vec3(.98,.053,.009),mark);
  if(kind>.5 && kind<1.5) base=mix(vec3(.68,.145,.005),vec3(1.,.64,.082),.34+.65*mark);
  if(kind>1.5) base=mix(base,vec3(.013,.008,.02),smoothstep(.43,.51,black+.094*cell.x-.31*head));
  if(kind>2.5){
    vec3 silver=mix(vec3(.059,.142,.26),vec3(.58,.75,.83),smoothstep(.0,.61,abs(side)+cell.y*.16));
    base=mix(silver,vec3(.87,.136,.032),.81*head);
  }
  vec2 grid=p*vec2(31.,5.4);
  grid.x+=.5*mod(floor(grid.y),2.);
  vec2 g=fract(grid)-.5;
  float rim=bell(9.*(length(vec2(g.x+.32,1.14*g.y))-.67));
  float fleck=hash21(floor(grid)+kind);
  float skin=smoothstep(.17,.32,p.x);
  float light=.13+.79*sat(dot(n,normalize(vec3(.27,.36,.84))));
  vec2 rays=at.xy*vec2(1.51,.93)+.26*glint.xy+.19*swift;
  float glitter=bell(13.*(fbm(rays)-.52+.041*inflect.w));
  vec3 color=base*light*(1.+skin*(.27*fleck-.31*rim))*(.78+(.19+.21*lightLevel.x)*glitter+.13*mass.y);
  float fire=sat(.27+.45*glint.z+.43*lightLevel.z+.23*glintHit.z+.16*inflect.z);
  color+=vec3(1.,.76,.28)*skin*rim*(.11+.41*fleck)*fire;
  color+=vec3(.53,.86,1.)*sq(back)*.17;
  color+=vec3(1.,.92,.72)*pow(sat(dot(n,normalize(v+vec3(-.4,.8,.24)))),34.)*(.24+.69*fire);
  color=mix(color,vec3(.007,.074,.086),.61*(1.-smoothstep(-2.36,.04,at.z)));
  gl_FragColor=vec4(color,1.);
`;

export function koi(models, seed) {
  const w = studio(models, seed, 'koi', { bloom: 0.091, exposure: 0.947 });
  const { inner, outer, count, direction, current, angle, aspect, markings, offset } = school(w.design);
  w.uniforms.formation = { value: new T.Vector4(inner, outer, direction, current) };
  w.uniforms.route = { value: new T.Vector4(angle, aspect, markings, offset) };
  w.palette([0x07665a, 0x75d877, 0xff935b], [0x006072, 0x5ad8ab, 0xf85192], [0x136456, 0xd7cb5c, 0xffb4a7]);
  backdrop(
    w,
    /* glsl */ `
    vec3 sky(vec3 ray,vec2 xy){
      vec2 pos=cameraPosition.xy-ray.xy*(cameraPosition.z+2.)/ray.z;
      vec2 p=pos*.61+salt;
      vec4 water=fieldAt(neuralA,field3,8,p*1.44+.132*swift);
      float deep=fbm(p*.54+.13*water.xy);
      // The two crossing light paths slide past one another on a
      // middle note, bending along the flow under the fish.
      float flow=.14*swift+.047*strain().y*water.x;
      float glint=fbm(1.8*p+.27*water.zw+flow);
      float second=fbm(2.2*p.yx-.19*water.xy-flow);
      // The crossing caustics tighten on high notes while their
      // sunlit edges spread with the bass, following the water field.
      float caustic=bell((17.+5.*punch.z)*(glint-.5+.033*inflect.z))*.47
                   +bell((23.-6.*punch.x)*(second-.5+.041*inflect.x))*.41;
      float l=bell(1.11*length(xy-vec2(.31,.26)));
      vec3 c=mix(vec3(.001,.008,.015),vec3(.004,.086,.113),.32*deep+.56*l);
      c+=dye[0]*(.073+.11*deep+.11*l)*(.89+.28*wash.x);
      c+=vec3(.086,.43,.47)*sq(caustic)*(.18+.29*l+.13*mass.z+.29*lightLevel.y);
      c+=vec3(.19,.38,.45)*.096*sq(second+glint-.92);
      return c;
    }
  `
  );
  // Soft shadows move with each backbone on the pebbles below.
  sheet(
    w,
    count,
    36,
    1,
    /* glsl */ `
    fish(idx);
    p=swim(st.x,(st.y-.5)*2.51*(widthAt(st.x)+.43),0.);
    p+=vec3(.29,-.24,-2.4);
  `,
    {
      code: spine,
      order: -1,
      material: { transparent: true, depthWrite: false },
      fragment: 'gl_FragColor=vec4(.001,.003,.012,.63*falloff(st.x)*bell(3.5*(st.y-.5)));',
    }
  );
  sheet(
    w,
    count,
    88,
    44,
    /* glsl */ `
    fish(idx);
    float q=st.x, a=(st.y-.5)*tau;
    float width=widthAt(q);
    p=swim(q,width*sin(a),1.12*width*cos(a));
    paint=vec3(sin(a),variety,force);
  `,
    { code: spine, fragmentCode: normals, fragment: scales }
  );
  sheet(
    w,
    count * 6,
    32,
    18,
    /* glsl */ `
    int fin=idx%6;
    fish(idx/6);
    float side=fin%2==0?-1.:1.;
    float t=st.x,y=st.y,crest=sin(y*pi);
    float hue=variety;
    if(fin==0){
      // The two lobes fan open just as the bend reaches the tail.
      // Reuse the spine's delay at the peduncle. Keep its width fixed.
      float fan=partAt(0.,.647+.31*t,seat);
      float lateral=(2.*y-1.)*(.093+t*(.39+.17*force+.21*fan));
      float end=1.418-.133*crest+.018*cos(15.*y)+.044*A.z;
      float wave=.15*sin(stroke-5.3*t);
      p=swim(mix(.926,end,t),lateral+.11*wave*t,.24*lateral+wave*t);
    }else if(fin==1){
      p=swim(.295+.522*t,.035*sin(8.*t+stroke)*y,
        widthAt(.295+.522*t)+sin(pi*t)*(.25+.076*sin(stroke-3.8*t))*y);
    }else{
      float s=fin<4?.237:.618;
      float length=fin<4?.66:.376;
      // Sweep back from the leading tip, front pair before rear pair.
      float finBeat=partAt(1.,(1.-t)*.53+.28*s,seat+side*.18);
      float fan=(length+.08*force+.06*C.z+.238*finBeat)*(.92+.23*cos(stroke+.81));
      p=swim(s+.072*y+t*(.032+.24*y+.066*crest),
        side*(.73*widthAt(s)+t*fan*(.64+.44*crest-.37*y)),t*(.052+.182*sin(stroke-2.4*t)+.12*finBeat)- .068);
    }
    paint=vec3(hue,force,fin==1?1.:0.);
  `,
    {
      code: spine,
      order: 2,
      material: { transparent: true, depthWrite: false },
      fragment: /* glsl */ `
      float line=mix(st.y,st.x,paint.z),x=mix(st.x,st.y,paint.z);
      float vein=.5+.5*cos(tau*16.*line);
      vec3 c=mix(vec3(1.,.252,.035),vec3(1.,.87,.58),smoothstep(.19,.83,x));
      c=mix(c,vec3(1.,.54,.08),.66*bell(3.*(paint.x-1.)));
      if(paint.x>2.5)c=mix(vec3(.31,.54,.72),vec3(.85,.89,.96),x);
      c*=.71+.47*vein+.21*paint.y+.23*lightLevel.z;
      gl_FragColor=vec4(c,(.69-.4*x+.28*pow(vein,3.))*smoothstep(.0,.06,line)*(1.-smoothstep(.96,1.,line)));
  `,
    }
  );
  batch(
    w,
    new T.SphereGeometry(1, 20, 12),
    count * 2,
    /* glsl */ `
    float side=idx%2==0?-1.:1.;
    fish(idx/2);
    vec3 eye=swim(.119,widthAt(.119)*.87*side,widthAt(.119)*.46);
    p=eye+position*scale*.088;
    paint=position;
  `,
    {
      code: spine,
      material: { side: T.FrontSide },
      fragment: /* glsl */ `
    float r=length(paint.xy);
    vec3 color=mix(vec3(.003,.005,.008),vec3(1.,.46,.011),bell(11.*(r-.77)));
    color+=vec3(1.)*.93*bell(7.*length(paint.xy-vec2(-.21,.31)));
    gl_FragColor=vec4(color,1.);
  `,
    }
  );
  sheet(
    w,
    count * 2,
    14,
    1,
    /* glsl */ `
    float side=idx%2==0?-1.:1.;
    fish(idx/2);
    p=swim(.026-.062*sin(pi*st.x*.84)+.014*(st.y-.5),side*(.083+.19*st.x),.022);
  `,
    { code: spine, fragment: 'gl_FragColor=vec4(.61,.32,.055,1.);' }
  );
  // Two fine, broken bows of water follow each swimming head. Keep
  // them independent of the scattered rain. They trail the same spine.
  sheet(
    w,
    inner * 2,
    44,
    4,
    /* glsl */ `
    float side=idx%2==0?-1.:1.;
    fish(idx/2);
    float v=st.x;
    float s=-.085+v*.96;
    float reach=.78*sqrt(v)+.173*v+.027*sin(17.*v+.92*swift);
    reach+=v*(.14*partAt(2.,v,seat+side*.17)+.1*partAt(0.,v,seat));
    p=swim(s,side*(reach+.056*(st.y-.5)),0.);
    p.z=.581;
    paint=vec3(force,A.x,E.w);
  `,
    {
      code: spine,
      order: 2,
      material: { transparent: true, depthWrite: false },
      fragment: /* glsl */ `
    float d=st.y-.5;
    float wave=.48+.31*sin(24.*st.x-2.45*swift+.75*paint.y)+.19*paint.z;
    float crest=.41*bell(d*7.)+.15*bell((d-.33)*15.);
    gl_FragColor=vec4(.48,.82,.87,crest*sat(wave)*falloff(st.x)*(1.-st.x)*(.54+.38*paint.x));
  `,
    }
  );
  lilies(w);
  w.updates.push(() => {
    const v = w.movement.pose,
      t = w.time;
    w.view(
      [0.28 * v[4], 0.31 * v[5] + 0.19 * Math.sin(0.12 * t), 8.72 + 0.35 * v[6]],
      [0.21 * v[4], 0.16 * v[5], 0],
      44 + 2.6 * v[6],
      1.28
    );
  });
  return w;
}

function lilies(w) {
  const pad = /* glsl */ `
    vec3 mooring(float i){
      float k=mod(i,4.);
      vec2 pivot=vec2(k<2.?-1.:1.,k==0.||k==3.?1.:-1.)*vec2(3.95,1.96);
      float f=ceil(i*.249);
      if(i==0.||i==2.)pivot*=.89;
      else {
        if(k==1.||k==3.)pivot*=1.26;
        pivot+=turn(f*2.49+2.9*k+.12*salt)*vec2(.64+.117*f,0.);
      }
      pivot+=.14*A.xy+.062*vec2(sin(.56*swift+i),cos(.37*swift+i));
      return vec3(pivot,.89+.23*C.y+.025*f);
    }
  `;
  sheet(
    w,
    23,
    58,
    12,
    /* glsl */ `
    float theta=tau*(.02+.94*st.x);
    float r=st.y*(.58+.18*B.w+.116*A.z+.13*sin(id*11.27));
    r*=1.+.061*sin(6.*theta+B.x)+.029*cos(13.*theta);
    float a=theta+id*1.68+.23*D.y+.08*sin(.85*swift+id);
    p=mooring(id)+vec3(vec2(cos(a),sin(a)) * r, .051*r*r+.031*r*cos(6.*theta));
    paint=vec3(A.w,B.y,D.w);
  `,
    {
      code: pad,
      fragment: /* glsl */ `
    float a=tau*(.02+.94*st.x),r=st.y;
    float streak=abs(sin(a*7.+.53*sin(3.*r)));
    float vein=bell(12.*streak*r);
    float hairs=bell(12.*sin(a*24.+2.3*r));
    float speckle=noise(at.xy*76.);
    vec3 c=mix(dye[0]*.31,dye[1],sat(.14+.24*paint.x+.081*speckle+.2*vein+.061*hairs+.082*r));
    c*=vec3(.66,.82,.73)*(.73+.39*noise(at.xy*2.57+.26*paint.y));
    c*=.38+.53*sq(r)+.31*noise(at.xy*2.3+salt)+.17*mass.z;
    c+=vec3(.14,.17,.012)*bell(35.*(r-.994));
    gl_FragColor=vec4(c,1.);
  `,
    }
  );
  sheet(
    w,
    2 * 28,
    12,
    9,
    /* glsl */ `
    float flower=2.*floor(id/28.);
    float petal=mod(id,28.), layer=floor(petal/10.);
    float theta=petal*2.4+salt;
    float grant=beat(idx);
    float length=.56-.11*layer+.048*E.x;
    float halfWidth=.114+.021*F.w;
    readFields(int(flower));
    float t=st.x,s=st.y*2.-1.;
    float spread=sin(pi*pow(t,.87));
    float fold=partAt(2.,.26*t+.19*layer,theta/tau);
    float r=length*(.039+t)*(.89+.16*grant+.12*punch.y-.32*t*fold);
    vec2 q=turn(theta)*vec2(r,halfWidth*spread*s);
    float cup=(.21+.38*fold)*sq(t)+.081*sq(s)*spread+.13*layer+.028*grant;
    p=mooring(flower)+vec3(q,.099+cup);
    paint=vec3(layer,grant,F.w);
  `,
    {
      code: pad,
      fragmentCode: normals,
      fragment: /* glsl */ `
    float fold=.69+.44*sat(dot(viewNormal(at),normalize(vec3(.63,.79,.54))));
    float v=abs(st.y-.5)*2.;
    vec3 petal=mix(dye[2]*.68,vec3(1.,.789,.72),smoothstep(.1,1.16,st.x+.19*v));
    petal*=fold*(.61+.23*paint.y+.081*cos(45.*st.y+st.x)+.069*paint.x);
    gl_FragColor=vec4(petal,1.);
  `,
    }
  );
  // Surface rings grow out of individual water beads, fading at both
  // ends of the cycle. Let the treble stretch each pair of rings
  // along one axis. The centre and the area of each ring stay put.
  sheet(
    w,
    31,
    1,
    1,
    /* glsl */ `
    float age=fract((.19+.048*sin(id)) *swift+id*.618);
    float r=.128+1.21*age;
    float spread=1.+.56*partAt(2.,age,id*.38);
    vec2 axis=turn(E.y*2.8)*(position.xy*vec2(spread,1./spread));
    p=vec3(axis*2.*r+vec2(5.41*A.x+2.61*C.z,3.32*A.y+2.41*B.w),.63);
    paint=vec3(age,E.y,lightBand(idx));
    alpha=(.068+.064*D.y+.16*paint.z)*falloff(age)*(1.-age);
  `,
    {
      order: 3,
      material: { transparent: true, depthWrite: false },
      fragment: /* glsl */ `
    float r=2.*length(st-.5);
    float line=bell(118.*(r-.951))+.69*bell(127.*(r-.799));
    gl_FragColor=vec4(vec3(.58,.91,.97),alpha*line);
  `,
    }
  );
  scatter(
    w,
    631,
    `
    float age=fract(id*.864+swift*.029);
    p=vec3(7.1*A.x+3.8*B.z,4.21*A.y+2.52*C.w,1.+.21*C.x);
    p.xy+=.35*vec2(cos(id+.39*swift),sin(3.6*id+swift*.21));
    size=.013+.028*sq(.5+.43*E.z);
    paint=mix(vec3(1.,.61,.08),vec3(.39,.81,.71),.56+.43*D.x);
    alpha=falloff(age)*(.25+.24*B.y+.59*glintHit.z);
  `,
    { points: true }
  );
}
