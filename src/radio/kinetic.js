import * as T from 'three';
import { printInscription } from '../transport/press.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Parts, brass, gold, iron, metal, wood, lit, RIGHT } from '../craft.js';
import { TAU } from '../random.js';
import { chimes, chimePitch } from './encounters.js';
import { Table, radius, bumper, width, depth } from './table.js';
import { studio, backdrop, scatter, sheet, batch, additive, arcPerch, linePerch } from './stage.js';
import { figures, omens, dreamGLSL } from './dream.js';

// Long studio lights reflected in a curved surface. Keep grazing
// highlights narrow so the colored enamel reads in the midtones.
const studioLight = `
  vec3 litMetal(vec3 base,vec3 n,vec3 pos,float polish) {
    vec3 v=normalize(cameraPosition-pos);
    vec3 r=reflect(-v,n);
    vec3 key=normalize(vec3(-.56,.92,.39));
    vec3 fill=normalize(vec3(.81,.61,-.46));
    float lamp=bell((r.x+.58)*14.)*smoothstep(-.09,.15,r.y);
    float box=bell((r.y-.72)*13.)*smoothstep(.06,.58,r.z);
    float shine=pow(sat(dot(r,fill)),66.)+.81*box+.64*lamp;
    float fresnel=pow(1.-sat(dot(n,v)),3.);
    vec3 value=base*(.21+.81*sat(dot(n,key))+.42*sat(dot(n,fill)));
    vec3 reflection=mix(dye[0],dye[2],sat(.5+.61*r.x));
    return value+polish*(.284*fresnel*reflection+shine*mix(vec3(1.),base,.36));
  }
`;
function salon(w) {
  backdrop(
    w,
    `
    vec3 sky(vec3 ray,vec2 xy){
      vec3 light=mix(dye[0],dye[1],sat(.38+.32*xy.x));
      return vec3(.003,.004,.011)+light*.042*bell(1.18*xy.y-.34);
    }`
  );
}

export function keys(models, seed) {
  const w = studio(models, seed, 'keys', {
    sky: 0x9eadc5,
    fill: 0x29142c,
    light: 0xffd5a5,
    dir: [-0.57, 0.87, 0.49],
    fog: 0x201020,
    fade: [11.6, 16],
    bloom: 0.093,
  });
  w.palette([0x51daff, 0x6666fb, 0xffb85e], [0xff5a43, 0xe8317c, 0xffdf80], [0xf3c957, 0x26ddbe, 0x6ba8ff]);
  salon(w);
  const b = new Parts(w);
  const walnut = wood(0x632b18),
    rim = metal(0x281a23, 0.57);
  b.soft(walnut, 0, -0.61, -0.85, 13.62, 0.67, 9.14);
  b.box(0x101327, 0, -0.25, -0.79, 12.78, 0.09, 8.71);
  b.soft(rim, 0, -0.473, 3.67, 13.63, 0.58, 0.24);
  b.rod(brass, [-6.7, -0.27, 3.79], [6.7, -0.27, 3.79], 0.024);
  for (const s of [-1, 1]) {
    b.soft(walnut, 6.42 * s, 0, -0.94, 0.71, 1.16, 8.97);
    b.soft(rim, 6.45 * s, 0.59, -1.01, 0.61, 0.166, 8.82);
    b.rod(gold, [6.25 * s, 0.683, -5.2], [6.25 * s, 0.683, 3.33], 0.019);
  }
  b.soft(rim, 0, 0.42, 0.336, 12.33, 0.49, 0.31);
  b.soft(0x8a182a, 0, 0.167, 0.512, 12.27, 0.116, 0.084);
  for (const y of [0.29, 0.6]) b.rod(brass, [-6.15, y, 0.493], [6.15, y, 0.493], 0.017);
  b.soft(walnut, 0, 0.23, -5.04, 13.61, 1.44, 0.57);
  b.soft(brass, 0, 0.89, -4.81, 12.64, 0.22, 0.44);
  b.soft(iron, 0, 0.07, -0.61, 12.25, 0.2, 0.34);
  for (let j = 0; j <= 5; j++) {
    const x = (j - 2.5) * 2.398;
    b.rod(brass, [x, 0.49, -0.02], [x * 0.91, 0.79, -4.9], 0.081, 10, 1.43);
    b.cyl(gold, x * 0.91, 1.011, -4.81, 0.141, 0.079);
  }
  for (let j = 0; j < 60; j++) {
    const x = (j - 29.5) * 0.179;
    b.cyl(iron, x, 1.086, -4.81, 0.061, 0.19, null, 8);
    b.box(0xd3a466, x, 1.19, -4.81, 0.061, 0.014, 0.063);
  }
  b.bake();
  // A spectrum is not a pitch detector. Use a chromatic layout as 12
  // frequency meters. The score and the impact field voice the octaves.
  // The octave under a hand of light goes down with its fingers.
  const action = `
    uniform vec4 omen;
    ${touch}
    const float offset[12]=float[12](0.,.5,1.,1.5,2.,3.,3.5,4.,4.5,5.,5.5,6.);
    float keyX,black,stroke,stringX,tension,reflection;
    vec3 tint;
    void note(int k){
      decode(k);
      int band=k%12;
      float stepX=offset[band];
      black=step(.125,fract(stepX));
      keyX=(float(k/12)*7.+stepX-17.)*.34;
      stringX=(float(k)-29.5)*.179;
      float impulse=smoothstep(-.32,.54,A.x+.49*D.y+.38*F.z+.29*movement.x);
      float velocity=beat(band);
      float idle=bell(5.1*sin(swift*1.83+float(k)*.234+E.y*2.));
      stroke=sat(impulse*(.84*velocity+.49*pluck[band]+.265*punch[band/4])+.54*idle*(1.-tone.w));
      // Play the lever, hammer, strings and felt from the same key.
      // Start each register near the attack and stagger the three
      // entrances slightly so a full chord rolls up the keyboard.
      float bank=float(k/20);
      float rank=.61*float(k%20)/19.+.106*bank;
      float touch=partAt(bank,rank,float(band)/12.);
      if(omen.x>0.)stroke=max(stroke*(1.-.6*omen.x),omen.x*fingers(keyX));
      reflection=stroke;
      stroke=mix(stroke,1.,.93*touch*touch*(.39+.61*touch));
      tension=stroke*(.66+.26*B.w+.17*C.z);
      tint=ramp(sat(float(band)/11.+.2*B.z+.13*movement.z+.143*wash.x));
    }
  `;
  batch(
    w,
    new RoundedBoxGeometry(1, 1, 1, 2, 0.059),
    60,
    `
    note(idx);
    vec3 scale=mix(vec3(.329,.256,3.04),vec3(.203,.22,1.85),black);
    p*=scale;
    p.z+=scale.z*.5;
    p.y+=black*.235;
    p.yz=turn(.047+stroke*mix(.056,.089,black))*p.yz;
    p+=vec3(keyX,.118,.391);
    vec3 ivory=mix(vec3(.73,.624,.47),vec3(.015,.011,.019),black);
    paint=litMetal(ivory,normal,p,.31);
    paint+=tint*reflection*(.061+.172*black);
    alpha=reflection;
  `,
    {
      code: action + studioLight,
      fragment: `
    float edge=min(st.x,1.-st.x);
    // Soundboard light reflects down the keyboard after the attack.
    // Its color and position follow the longer Afterglow envelopes.
    float echo=bell(1.69*(at.z-1.36-.41*wash.w-.28*reverb.z-.26*sin(.71*at.x+swift)));
    vec3 coat=mix(dye[0],dye[2],sat(.5+.46*wash.x+.36*reverb.y));
    vec3 key=paint*(.78+.22*smoothstep(.01,.13,edge));
    gl_FragColor=vec4(key+echo*coat*(.056+.067*alpha),1.);
  `,
    }
  );
  batch(
    w,
    new RoundedBoxGeometry(1, 1, 1, 1, 0.086),
    60,
    `
    note(idx);
    p*=vec3(.155,.39,.34);
    p+=vec3(stringX*1.046,.47+.52*stroke,-.71);
    paint=litMetal(mix(vec3(.14,.076,.026),tint,.12+.75*reflection),normal,p,.52);
  `,
    { code: action + studioLight }
  );
  sheet(
    w,
    120,
    2,
    26,
    `
    float delta=mod(id,2.)-.5;
    note(idx/2);
    float a=st.y;
    float vibrate=sin(swift*27.+a*19.23+id)*.052*tension;
    p=vec3(stringX*(1.054-.054*a)+delta*.049+vibrate*sin(pi*a)+.023*(st.x-.5),
      .52+.61*a+.21*stroke*(1.-a)+.11*tension*sin(pi*a),-.61-4.21*a);
    float sustain=bell((a-.49-.36*wash.z-.15*C.z)*4.7);
    paint=mix(vec3(.549,.317,.107),tint*2.,sat(reflection+.093*B.x+.24*sustain));
  `,
    { code: action }
  );
  sheet(
    w,
    60,
    1,
    5,
    `
    note(idx);
    p=vec3(keyX+.116*(st.x-.5),.318+black*.24+.23*st.y+.56*stroke*st.y,.529);
    paint=tint;
    alpha=reflection*1.19*(1.-st.y);
  `,
    { code: action, material: additive }
  );
  scatter(
    w,
    3720,
    `
    float k=fract(id*.0762+swift*.41+.119*B.y);
    vec3 force=A.xyz+.57*E.xyz;
    note(idx%60);
    p=vec3(keyX+k*.33*force.x,.47+black*.22+k*(1.16+stroke+.44*force.y),.53-k*1.21+.23*k*force.z);
    size=.053+.036*k+.018*F.x;
    paint=tint;alpha=(1.-k)*reflection*.83;shape=vec2(.58,1.56);
  `,
    { code: action }
  );
  w.updates.push(() => {
    const t = w.time,
      v = w.movement.pose;
    w.view(
      [3.71 * Math.sin(t * 0.107) + 1.43 * v[4], 6.78 + 1.62 * v[5], 7.66 + 0.88 * v[6]],
      [1.81 * Math.sin(t * 0.107 + 0.72) + 0.71 * v[7], 0.37, 0.83],
      40,
      1.39
    );
  });
  pianist(w);
  // The title is strung over the soundboard, just behind the hammers, on the
  // stretch of wire that the camera is looking at.
  const gaze = new T.Vector3();
  w.perch = (k) => {
    w.camera.getWorldDirection(gaze);
    const over = w.camera.position.x + (gaze.x / Math.min(-0.2, gaze.z)) * (-2 - w.camera.position.z);
    const middle = Math.max(-1.2, Math.min(1.2, 0.8 * over));
    return linePerch([middle - 4.6, 0.75, -1.85], [middle + 4.6, 0.75, -1.85], [0, 0.24, -1.62])(k);
  };
  return w;
}

// The stretch of a straight edge that is inside the picture. A title that sat
// on the whole edge would be thrown off as soon as one end left the frame.
function shown(w, from, to, up, margin = 0.05) {
  const a = new T.Vector4(),
    b = new T.Vector4(),
    side = 1 - 2 * margin;
  const clip = (out, [x, y, z]) =>
    out.set(x, y, z, 1).applyMatrix4(w.camera.matrixWorldInverse).applyMatrix4(w.camera.projectionMatrix);
  return (k) => {
    clip(a, from);
    clip(b, to);
    const at = (c) => (c * a.w - a.x) / (b.x - a.x - c * (b.w - a.w));
    const first = a.x < -side * a.w ? at(-side) : 0,
      last = b.x > side * b.w ? at(side) : 1;
    if (a.w <= 0 || b.w <= 0 || !(last - first > 0.3)) return null;
    const u = first + (last - first) * k;
    const foot = new T.Vector3(...from).lerp(new T.Vector3(...to), u);
    return [foot, new T.Vector3(...up).add(foot)];
  };
}

// A figure of light over a bright scene needs a body of its own. The same
// generator lays soft, coloured points under the sparks.
const body = {
  points: true,
  glow: false,
  order: 7,
  fragment: 'gl_FragColor=vec4(paint,alpha*exp(-3.*dot(st,st)));',
};

// Two hands of light, a side of -1 for the left. They wander over the
// keyboard and roll through a chord. Finger 0 is the thumb.
const touch = /* glsl */ `
  uniform float bench;
  const float span=1.66;
  const float tips[5]=float[5](-.71,-.39,-.03,.31,.62);
  float handX(float side){return bench+1.95*side+.6*sin(.43*swift+1.3*side)+.25*sin(1.07*swift+side);}
  float press(float side,int finger){
    float roll=fract(.66*swift+.2*float(finger)*side+.25*side);
    return sat(bell((roll-.2)*6.)+.7*pluck[finger*2+(side>0.?1:0)]);
  }
  float fingers(float x){
    float down=0.;
    for(int i=0;i<10;i++){
      float side=i<5?-1.:1.;
      float d=abs(x-handX(side)-side*span*tips[i%5]);
      if(d<.24)down=max(down,press(side,i%5)*(1.-smoothstep(.11,.24,d)));
    }
    return down;
  }
`;

// Who is playing? At a peak the sparks that rise from the keys gather into
// the two hands of a pianist. They play on, and the keys go down under them.
function pianist(w) {
  figures(w, ['pianohand']);
  // They sit where the camera looks.
  const gaze = new T.Vector3();
  w.uniforms.bench = { value: 0 };
  w.updates.push(() => {
    const { position } = w.camera;
    w.camera.getWorldDirection(gaze);
    const x = position.x + (gaze.x / Math.min(-0.2, gaze.z)) * (2.4 - position.z);
    w.uniforms.bench.value = Math.max(-2.6, Math.min(2.6, x));
  });
  omens(w, { rest: 32, first: 13, rise: 1.9, hold: 8.6, fall: 2.4 });
  const pose = /* glsl */ `
    ${dreamGLSL}
    ${touch}
    // Lay the flat figure over the keys: an arched back, hanging fingers.
    vec3 hand(float side,vec2 q,out float glow){
      float a=atan(q.x,q.y+.45);
      int finger=a<-.6?0:a<-.17?1:a<.12?2:a<.43?3:4;
      float reach=smoothstep(.2,.86,length(q+vec2(0.,.2)));
      float down=press(side,finger);
      glow=down*reach;
      float y=.66+.42*bell((q.y-.1)*1.6)+reach*(.13-.34*down)+.06*sin(1.7*swift+side);
      return vec3(handX(side)+side*span*q.x,y,2.98-span*q.y);
    }
  `;
  const hands = (soft) => /* glsl */ `
    // Asleep it must cost nothing: no generator runs.
    if(omen.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,99.);}
    else{
      float side=mod(id,2.)*2.-1.,k=floor(id*.5);
      float lag=.45*fract(k*.7548);
      float here=smoothstep(lag,lag+.55,omen.x);
      float glow;
      vec2 q=dream(0,latent(0,k,.9*clock));
      ${soft ? 'if(mod(k,3.)<1.)q=vec2(.04,-.25)+.34*sqrt(fract(k*.381966))*vec2(cos(k),1.2*sin(k));' : ''}
      vec3 home=hand(side,q,glow);
      float a=fract(id*.618),b=fract(id*.387);
      vec3 far=omen.y>9.?home+vec3(.7*sin(id),1.1+1.9*a,-1.6*b)
        :vec3(home.x+2.4*(a-.5),.6+2.3*b,.4-.8*a);
      p=mix(far,home,here);
      p.xy+=.3*sin(pi*here)*vec2(sin(id+3.*clock),cos(id*1.7+2.*clock));
      ${
        soft
          ? `
      size=.27;
      paint=mix(dye[0],dye[2],sat(.35+.6*q.y+.3*glow))*(.16+.5*glow);
      alpha=.17*here*here;
      p.y-=.04;`
          : `
      float hot=fract(id*.7236);
      size=(.015+.017*hot*hot)*(1.+.6*glow);
      paint=mix(vec3(1.,.94,.84),mix(dye[0],dye[2],sat(.35+.6*q.y)),.45)*(.8+1.5*glow+1.5*glintHit.w);
      alpha=(.35+.65*here)*(.7+.3*sin(id+6.*clock));`
      }
    }
  `;
  scatter(w, 2600, hands(true), { ...body, code: pose });
  scatter(w, 7600, hands(false), { points: true, order: 8, code: pose });
}

export function pendulum(models, seed) {
  const w = studio(models, seed, 'pendulum', {
    bloom: 0.099,
    sky: 0xacc1de,
    fill: 0x0e1b32,
    light: 0xfde6c1,
  });
  w.palette([0x37e8ff, 0x653cd3, 0xff4b71], [0x00f8b9, 0x0088ff, 0xffb037], [0xffdb69, 0xfa4733, 0x55c8ff]);
  salon(w);
  const b = new Parts(w);
  for (const s of [-1, 1]) {
    b.rod(iron, [-6.92, 2.72, s * 0.42], [6.92, 2.72, s * 0.42], 0.103, 16);
    b.rod(brass, [-6.89, 2.76, s * 0.421], [6.89, 2.76, s * 0.421], 0.079, 12);
    for (let j = 0; j < 24; j++) {
      const x = (j - 11.5) * 0.546;
      b.cyl(metal(0x5b7396), x, 2.72, s * 0.42, 0.158, 0.126, [0, 0, RIGHT], 24);
      b.cyl(brass, x + 0.071, 2.72, s * 0.42, 0.134, 0.029, [0, 0, RIGHT]);
    }
    for (const q of [-1, 1]) {
      b.rod(iron, [s * 6.87, 2.72, q * 0.42], [s * 7.05, -2.87, q * 2.91], 0.116, 12);
      b.ball(brass, s * 6.87, 2.72, q * 0.42, 0.16);
    }
  }
  b.bake();
  // Adjacent lengths are chosen from neighboring frequencies. Drive the
  // time scale collectively, with a small individual response to a hit.
  const design = chimes(w.design);
  w.uniforms.pitches = { value: Float32Array.from({ length: 24 }, (_, i) => chimePitch(design, i)) };
  w.uniforms.pickup = { value: design.lead };
  const swing = `
    uniform float pitches[24], pickup;
    vec3 bob;
    float phase,amp;
    vec3 hue;
    void suspend(int i){
      decode(i);
      float f=pitches[i];
      float rate=1.57+.543*f;
      float arm=11.84/(rate*rate);
      float local=beat(i);
      phase=(swift*.86+pickup)*rate+.083*A.z+.123*C.y+.087*E.y+.121*wash.y*(f-.5);
      amp=.497+.139*movement.y+.092*local+.061*B.z+.116*mass[i%3]+.052*tideOut.y;
      // Let a push travel down the row. Change the angular excursion
      // and keep the wire taut, including in the reflection and trail.
      vec3 push=chordAt(float(i)/23.,f);
      amp+=.085*push.x+.043*push.z*cos(3.*phase);
      // A coupled row opens and closes like a fan. Keep the ends
      // in opposition and let the middle bob keep time.
      float fanAngle=float(i)*(pi/23.);
      amp+=.064*strain().x*cos(fanAngle);
      phase+=.119*push.y+.057*push.z+.058*strain().z*sin(fanAngle);
      float theta=amp*sin(phase);
      bob=vec3((float(i)-11.5)*.546,2.72-arm*cos(theta),arm*sin(theta));
      hue=ramp(sat(f+.13*movement.z+.091*F.y+.081*D.w));
    }
  `;
  batch(
    w,
    new T.SphereGeometry(0.259, 36, 22),
    24,
    `
    suspend(idx);
    p+=bob;
    paint=litMetal(hue,normal,p,1.37);
    float strike=bell(5.13*sin(phase));
    paint+=hue*(.173*beat(idx)+.087*glintHit[idx%3]+.144*strike*(.7+.63*mass.y));
    alpha=.51+.31*B.z+.29*D.y;
  `,
    {
      code: swing + studioLight,
      fragment: `
    float band=bell((st.y-.50)*50.);
    vec3 c=paint+vec3(.64,.87,.96)*band*(.19+.6*alpha);
    gl_FragColor=vec4(c,1.);
  `,
    }
  );
  // Each thread ends exactly at the moving sphere. The two halves
  // form the constrained plane of a bifilar suspension.
  batch(
    w,
    new T.CylinderGeometry(0.009, 0.009, 1, 5, 1, true),
    48,
    `
    int k=idx/2;
    float signZ=mod(id,2.)*2.-1.;
    suspend(k);
    vec3 anchor=vec3(bob.x,2.72,signZ*.42);
    vec3 axis=normalize(anchor-bob);
    p=mix(bob,anchor,uv.y)+vec3(position.x,0.,0.)+cross(vec3(1.,0.,0.),axis)*position.z;
    paint=mix(vec3(.37,.39,.52),hue,.41);
  `,
    { code: swing }
  );
  // A satin floor, with short caustics directly below each bob.
  sheet(
    w,
    1,
    1,
    1,
    `
    p=vec3(position.x*68.,-2.87,position.y*47.);
  `,
    {
      fragment: `
    float radius=length(at.xz*vec2(.114,.34));
    vec3 tile=vec3(.002,.005,.016)+.069*dye[1]*bell(.69*radius);
    float scratch=noise(at.xz*vec2(1.1,97.));
    gl_FragColor=vec4(tile*(.74+.52*scratch),1.);
  `,
    }
  );
  sheet(
    w,
    24,
    1,
    1,
    `
    suspend(idx);
    p=vec3(bob.x+position.x*1.41,-2.851,bob.z+position.y*4.1);
    paint=hue;
    alpha=(.208+.149*lightBand(idx)+.143*lightLevel[idx%3])/(1.74+.68*bob.y);
  `,
    {
      code: swing,
      material: additive,
      fragment: `
    float r=length(2.*st-1.);
    float rings=bell((r-.49-.076*inflect.y)*61.)+.56*bell((r-.62-.061*inflect.x)*49.);
    gl_FragColor=vec4(paint,alpha*(.16*rings+bell(3.4*r)));
  `,
    }
  );
  // Release a wave on each passage through the low point. Hide both
  // sides of the phase wrap and conserve the glow under the bobs.
  sheet(
    w,
    24,
    1,
    1,
    `
    suspend(idx);
    p=vec3(bob.x+position.x*3.96,-2.845,position.y*3.96);
    paint=hue*(.28+.28*beat(idx)+.16*mass.z+.083*D.w);
    alpha=fract(phase/pi);
  `,
    {
      code: swing,
      material: additive,
      fragment: `
    float age=alpha;
    float d=length(st*2.-1.)-.89*age-.027;
    float width=.012+.73*fwidth(d)+.011*age;
    float ridge=bell(d/width)+.48*bell((d+.084)/width);
    float light=falloff(age)*(.72-.58*age);
    gl_FragColor=vec4(paint,light*(ridge+.17*bell(d*13.)));
  `,
    }
  );
  // Re-evaluate the same arc at slightly earlier times for the echo.
  sheet(
    w,
    24,
    2,
    31,
    `
    int k=idx;
    suspend(k);
    float lag=st.y;
    float theta=amp*sin(phase-lag*1.14);
    float arm=length(bob.yz-vec2(2.72,0.));
    float width=.281+.102*punch[k%3]+.06*inflect.z;
    p=vec3(bob.x+width*(st.x-.5)*(1.-lag),2.72-arm*cos(theta),arm*sin(theta));
    paint=hue;
    alpha=(.34+.33*lightBand(k)+.14*lightLevel[k%3])*sq(1.-lag);
  `,
    { code: swing, material: additive }
  );
  scatter(
    w,
    2640,
    `
    float lag=fract(id*.279);
    vec2 drift=A.xy+.66*D.xy+.37*F.xy;
    int k=idx%24;
    suspend(k);
    float theta=amp*sin(phase-1.24*lag);
    float r=length(bob.yz-vec2(2.72,0.));
    p=vec3(bob.x,2.72-r*cos(theta),r*sin(theta));
    p.xy+=drift*(.11+.27*lag);
    paint=hue;size=.043+.019*lightBand(k);
    alpha=.64*(1.-lag);
  `,
    { code: swing }
  );
  w.updates.push(() => {
    const v = w.movement.pose,
      t = w.time;
    const a = 0.74 * Math.sin(0.136 * t) + 0.38 * v[4],
      r = 12.19 + 1.08 * v[6];
    w.view(
      [Math.sin(a) * r, 2.28 + 2.81 * v[5], Math.cos(a) * r],
      [0.77 * v[7], -0.36 + 0.41 * v[5], 0],
      35,
      1.61
    );
  });
  trapeze(w);
  // The title hangs from the beam, above the bobs, wherever we see the beam.
  w.perch = shown(w, [-6.5, 1.22, 0], [6.5, 1.22, 0], [0, 0.92, 0]);
  return w;
}
// The scene is a row of swings, so somebody takes one. Sparks gather into a
// trapeze artist under the beam, who lets go at the top, turns over in the
// air and is caught by the next trapeze.
function trapeze(w) {
  figures(w, ['aerialist', 'somersault']);
  omens(w, { rest: 33, first: 14, rise: 1.7, hold: 7.9, fall: 1.7 });
  const act = /* glsl */ `
    ${dreamGLSL}
    // Let go just before the top of the second swing, caught at the next.
    const float loose=4.38,flown=5.85;
    vec3 grip(float x,float a){return vec3(x+2.05*sin(a),2.72-2.05*cos(a),a);}
    vec3 left(){return grip(-2.75,-.98*cos(2.15*omen.y));}
    vec3 right(){return grip(2.75,-.98*cos(2.15*(omen.y-flown)));}
    float turning(){return sat((omen.y-loose)/(flown-loose));}
    float tucked(){float u=turning();return smoothstep(.0,.32,u)*(1.-smoothstep(.62,.96,u));}
    // Two swings and a flight between them, all on one clock.
    vec3 artist(vec2 q){
      float t=omen.y,u=turning(),tuck=tucked();
      vec3 one=left(),two=right();
      vec3 hold=t<loose?one:t>flown?two:mix(one,two,u);
      hold.y+=1.7*u*(1.-u);
      float angle=t<loose?one.z:t>flown?two.z:mix(one.z,two.z-tau,smoothstep(0.,1.,u));
      float speed=t<loose?sin(2.15*t):t>flown?sin(2.15*(t-flown)):1.-2.*u;
      // The legs trail behind the swing.
      float below=max(0.,.45-q.y);
      q.x+=(.26-.4*speed)*below*below*(1.-tuck);
      q-=mix(vec2(.14,.95),vec2(0.),tuck);
      vec2 v=turn(angle)*(q*mix(1.48,1.25,tuck));
      return vec3(hold.xy+v-vec2(0.,1.2*tuck),2.1);
    }
    // A sequined costume from the shoulders to the hips.
    float suit(vec2 q){return mix((1.-smoothstep(.38,.46,q.y))*smoothstep(-.36,-.24,q.y),1.-smoothstep(-.16,-.04,q.x),tucked());}
  `;
  scatter(
    w,
    1500,
    /* glsl */ `
    if(omen.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,99.);}
    else{
      vec2 q=dreamWalk(0,1,id*1.366,.6*clock,tucked());
      p=artist(q);
      p.z-=.05;
      size=.135;
      paint=mix(vec3(.17,.07,.05),dye[0]*.13,suit(q));
      alpha=.34*smoothstep(.45,1.,omen.x);
    }
  `,
    { ...body, code: act }
  );
  scatter(
    w,
    7600,
    /* glsl */ `
    if(omen.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,99.);}
    else{
      float lag=.4*fract(id*.7548);
      float here=smoothstep(lag,lag+.6,omen.x);
      float hot=fract(id*.61803);
      if(id<1800.){
        // Ropes and bars.
        bool first=id<900.,bar=id<200.||id>1600.;
        vec3 g=first?left():right();
        p=vec3(mix(vec2(first?-2.75:2.75,2.72),g.xy,bar?1.:fract(id*.381966)),2.1);
        p.z+=.3*(bar?2.*fract(id*.618)-1.:mod(id,2.)*2.-1.);
        size=.02;
        paint=mix(vec3(.9,.95,1.),dye[2],.3)*.9;
        alpha=.65*here;
      }else{
        vec2 q=dreamWalk(0,1,id,1.3*clock,tucked());
        p=artist(q);
        p.z+=.09*sin(id*3.1);
        size=.015+.016*hot*hot;
        paint=mix(vec3(1.,.88,.74),dye[0]*1.2+.12,.8*suit(q))*(.72+1.7*step(.94,hot)*(.5+.5*sin(id+9.*swift))+1.2*glintHit.w);
        alpha=.75*here;
      }
      float a=id*2.39996;
      vec3 far=p+vec3(cos(a),.4+sin(a),.3*sin(id))*(.5+1.5*lag);
      p=mix(far,p,here);
    }
  `,
    { points: true, order: 8, code: act }
  );
}

// Draw a dial once at print resolution. The actual needles are brass
// rods on pivots and are driven continuously by the low and high bands.
function meterFace() {
  const card = document.createElement('canvas');
  card.width = 720;
  card.height = 285;
  const c = card.getContext('2d');
  const dial = document.createElement('canvas');
  dial.width = card.width;
  dial.height = card.height;
  const labels = dial.getContext('2d', { willReadFrequently: true });
  labels.translate(360, 358);
  labels.textAlign = 'center';
  labels.font = 'bold 25px sans-serif';
  c.fillStyle = '#ffde91';
  c.fillRect(0, 0, 720, 285);
  c.save();
  c.translate(360, 358);
  for (let i = 0; i <= 40; i++) {
    const red = i >= 31,
      major = i % 5 === 0;
    c.save();
    c.rotate(-0.76 + (1.52 * i) / 40);
    c.fillStyle = red ? '#c12721' : '#211914';
    c.fillRect(-1.72, -315, 3.44, major ? 31 : 15);
    if (major) {
      labels.save();
      labels.fillStyle = c.fillStyle;
      labels.rotate(-0.76 + (1.52 * i) / 40);
      labels.fillText(['−20', '−12', '−9', '−6', '−4', '−2', '0', '+1', '+3'][i / 5], 0, -252);
      labels.restore();
    }
    c.restore();
  }
  c.restore();
  c.lineWidth = 7;
  c.strokeStyle = '#281b19';
  c.beginPath();
  c.arc(360, 358, 314, -RIGHT - 0.76, -RIGHT + 0.418);
  c.stroke();
  c.strokeStyle = '#c12721';
  c.beginPath();
  c.arc(360, 358, 314, -RIGHT + 0.418, -RIGHT + 0.77);
  c.stroke();
  labels.font = 'bold 34px serif';
  labels.fillStyle = '#201613';
  labels.fillText('VU', 0, -151);
  printInscription(labels);
  c.drawImage(dial, 0, 0);
  const tex = new T.CanvasTexture(card);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

export function turntable(models, seed) {
  const w = studio(models, seed, 'turntable', {
    sky: 0xadbcdb,
    fill: 0x401824,
    light: 0xffecca,
    fog: 0x170c22,
    fade: [13, 25],
    dir: [-0.58, 0.79, -0.33],
    bloom: 0.101,
  });
  w.palette([0x192d52, 0xe5422b, 0xffbd44], [0x331750, 0x0496a9, 0xfabe44], [0x201637, 0xb11860, 0xff9e4f]);
  salon(w);
  const b = new Parts(w);
  const satin = metal(0x6c7791, 0.64),
    black = metal(0x1e222e, 0.24),
    silver = metal(0xc6cbd7, 0.79);
  b.soft(wood(0x8a421f), 0, -0.691, 0, 12.92, 1.33, 9.26, null, 0.093);
  b.soft(black, 0, 0.014, 0, 12.38, 0.24, 8.86, null, 0.083);
  b.soft(iron, 0, -1.38, 0, 12.52, 0.23, 8.78);
  b.soft(brass, 0, -0.43, 4.625, 12.67, 0.037, 0.044);
  for (const x of [-5.87, 5.87])
    for (const z of [-4.06, 4.06]) {
      b.cyl(satin, x, 0.148, z, 0.086, 0.057, null, 18);
      b.box(0x1a1f28, x, 0.182, z, 0.113, 0.012, 0.012);
    }
  const center = -1.84;
  for (const [y, r, h, m] of [
    [0.246, 3.96, 0.23, satin],
    [0.399, 3.96, 0.126, black],
    [0.481, 3.99, 0.054, silver],
    [0.53, 3.89, 0.077, iron],
    [0.587, 3.804, 0.047, black],
    [0.717, 0.076, 0.256, silver],
  ]) {
    b.cyl(m, center, y, 0, r, h, null, 108);
  }
  for (let j = 0; j < 178; j++) {
    b.at(center, 0, 0, [0, (TAU * j) / 178], () => b.box(silver, 0, 0.394, 3.96, 0.057, 0.057, 0.023));
  }
  b.ball(silver, center, 0.841, 0, 0.075, 0.064, 0.075);
  // Tonearm pivot, counterweight post, pitch slider and cue buttons.
  b.cyl(satin, 4.29, 0.31, -2.38, 0.813, 0.347, null, 52);
  b.cyl(iron, 4.29, 0.53, -2.38, 0.679, 0.126, null, 52);
  b.cyl(brass, 4.29, 0.73, -2.38, 0.44, 0.31, null, 40);
  b.cyl(black, 4.29, 0.876, -2.38, 0.366, 0.17, null, 40);
  b.soft(iron, 3.01, 0.21, -2.49, 0.323, 0.16, 2.17);
  b.soft(silver, 3.01, 0.358, -2.86, 0.46, 0.169, 0.183);
  for (let i = 0; i < 13; i++) b.box(satin, 2.654, 0.18, -1.53 - i * 0.163, 0.18, 0.07, 0.023);
  for (let i = 0; i < 2; i++) {
    const z = 1.17 + i * 1.21;
    b.soft(satin, 4.47, 0.241, z, 2.79, 0.21, 1.188);
    b.soft(iron, 4.47, 0.32, z, 2.65, 0.154, 1.09);
  }
  for (let i = 0; i < 3; i++) {
    b.cyl(satin, 3.49 + i * 0.91, 0.26, 3.65, 0.276, 0.249, null, 32);
    b.cyl(i === 0 ? lit(0xff7340, 1) : black, 3.49 + i * 0.91, 0.39, 3.65, 0.221, 0.041, null, 32);
  }
  b.bake();
  const face = meterFace();
  w.uniforms.dialMap = { value: face };
  w.dispose = () => face.dispose();
  sheet(
    w,
    2,
    1,
    1,
    `
    p=vec3(4.47+position.x*2.48,.401,1.17+id*1.21-position.y*.982);
  `,
    {
      fragment: `
    float aura=1.32-.77*length(st-.5);
    gl_FragColor=vec4(texture(dialMap,st).rgb*aura,1.);
  `,
      fragmentCode: 'uniform sampler2D dialMap;',
    }
  );
  const needles = [];
  for (let i = 0; i < 2; i++) {
    // Hide the part below the scale inside the fascia.
    b.rod(0x31121b, [0, -0.23, 0], [0, 0, -1.07], 0.017);
    b.rod(0x31121b, [0, 0, -1.07], [0, 0, -1.176], 0.017, 8, 0.5);
    const m = b.bake();
    m.position.set(4.47, 0.457, 1.91 + 1.21 * i);
    needles.push(m);
  }
  b.cyl(silver, 0, 1.021, 0, 0.234, 0.34, null, 32);
  b.cyl(iron, 0, 1.205, 0, 0.162, 0.081, null, 32);
  b.cyl(satin, 0, 1.073, -0.751, 0.267, 0.541, [RIGHT], 32);
  for (let i = 0; i < 5; i++) b.cyl(iron, 0, 1.073, -0.57 - 0.092 * i, 0.272, 0.023, [RIGHT], 32);
  b.curve(
    silver,
    [
      [0, 1.068, -0.91],
      [0, 1.068, 0.34],
      [0, 0.998, 2.86],
      [0.11, 0.948, 3.72],
      [-0.19, 0.914, 4.39],
      [-0.33, 0.914, 4.79],
    ],
    0.068,
    false,
    38,
    12
  );
  b.soft(0x292d37, -0.36, 0.879, 4.792, 0.441, 0.216, 0.647, [0, -0.34]);
  b.soft(0xed5e26, -0.421, 0.737, 4.88, 0.22, 0.107, 0.367, [0, -0.34]);
  b.rod(silver, [-0.421, 0.728, 4.88], [-0.424, 0.622, 4.998], 0.017);
  b.rod(brass, [-0.3, 0.939, 4.676], [0.31, 1.163, 4.88], 0.027);
  const arm = b.bake();
  arm.position.set(4.29, 0, -2.38);
  w.uniforms.armAngle = { value: 0 };
  // The groove directions rotate with the record. Their reflections stay
  // locked to the two softboxes. Sample the label design in disc space.
  sheet(
    w,
    1,
    1,
    1,
    `
    p=vec3(-1.84+position.x*7.61,.614,position.y*7.61);
  `,
    {
      fragmentCode: 'uniform float armAngle;',
      fragment: `
    vec2 local=at.xz+vec2(1.84,0.);
    float radius=length(local);
    if(radius>3.804)discard;
    vec2 disk=turn(-3.49066*clock)*local;
    vec4 die=fieldAt(neuralA,field1,16,vec2(disk.x,disk.y)*.91);
    vec3 view=normalize(cameraPosition-at);
    float r=radius+.004*sin(7.*disk.x+.48*die.z);
    vec2 dir=local/max(.003,radius);
    // A pressure wave travels from the rim to the runout. Catch it in
    // the softbox reflection: the low register bows the groove, the
    // high register cuts finer ripples across the same highlight.
    float seat=atan(dir.y,dir.x+.0001)/tau;
    vec3 needle=chordAt((3.71-r)/2.15,seat);
    float cut=.27*needle.x*sin(6.*r+dir.x)+.17*needle.y*dir.y+.15*needle.z*sin(21.*r+7.*dir.x);
    cut+=.078*strain().z*sin(4.3*r+.32*swift);
    float radial=dot(turn(cut)*dir,normalize(vec2(-.47,.73)+.47*view.xz));
    float spec=pow(abs(radial),26.)+.42*pow(abs(radial),7.);
    vec3 base=vec3(.012,.015,.022);
    r+=.047*needle.x*sin(3.*dir.y)+.027*needle.y*cos(6.*dir.x+2.*r);
    float groove=sin(294.*r+2.1*needle.z*dir.y)*(.21+.79*bell(fwidth(r)*44.));
    float space=smoothstep(1.56,1.61,r)*(1.-smoothstep(3.67,3.71,r));
    float gap=smoothstep(.092,.145,abs(sin((r+.32)*8.33)));
    vec3 iridescence=.58+.39*cos(vec3(1.1,2.4,4.1)+r*13.+2.*view.x+.86*wash.y+.81*inflect.z+.41*punch.y);
    base+=vec3(.19,.27,.43)*spec*(.51+.62*space);
    base+=space*gap*(vec3(.014,.017,.021)+.19*iridescence*spec)*(1.+.47*groove);
    // Interrupted arcs of light move along the grooves. Each band
    // catches a different part of the note, even at grazing angles.
    float arc=bell(2.12*(dir.y-.63*sin(3.14*r-.78*swift+.86*inflect.x+.58*needle.y)));
    float voice=mix(lightLevel.x,lightLevel.z,smoothstep(1.59,3.64,r));
    // The two arcs trade pigment as the needle crosses a new note.
    iridescence=mix(iridescence,iridescence.zxy,.26*(punch.x+punch.y));
    base+=space*gap*iridescence*(.44*arc+.48*sqrt(arc)+.08)*(.019+.135*voice)*(.78+.36*groove);
    float trackGlow=bell(5.91*(r-.32*needle.x-2.65+.82*sin(swift*.61+.34*tideIn.z)+.082*tideOut.y));
    base+=space*gap*iridescence*trackGlow*(.04+.123*lightLevel.x+.063*wash.z);
    base+=vec3(.17)*bell((r-3.765)*72.);
    if(radius<1.26){
      // The little landscape is printed on the spinning label.
      vec3 swell=chordAt(.6+.35*disk.x,.42*disk.x+.28*disk.y);
      float sun=length(disk-vec2(.17+.092*swell.y,-.23-.13*swell.x));
      vec3 card=mix(dye[0],dye[1],sat(.56-.6*disk.y));
      if(sun<.64)card=dye[2];
      for(int k=0;k<5;k++){
        float j=float(k);
        float horizon=.12+.143*j+.163*cos(3.71*disk.x+.67*j)+.091*sin(7.*disk.x-.36*j+.45*die.x+.53*reverb.y);
        horizon+=.12*swell.x*cos(j-.5)+.081*swell.z*sin(9.*disk.x+j);
        if(disk.y>horizon)card=mix(dye[1],dye[0],j*.26);
      }
      if(radius>1.12)card=dye[0];
      card+=dye[2]*(bell((radius-1.16)*125.)+.71*bell((radius-.226)*92.));
      base=card*(.82+.11*hash21(floor(disk*317.)))+vec3(.069)*spec;
    }
    vec2 arm=turn(armAngle)*(at.xz+vec2(-4.29,2.38));
    float shadow=bell((arm.x+.17)*3.7)*smoothstep(0.,1.8,arm.y)*(1.-smoothstep(4.85,5.44,arm.y));
    gl_FragColor=vec4(base*(1.-.76*shadow),1.);
  `,
    }
  );
  // Two illuminated meter strips along the edge of the plinth.
  batch(
    w,
    new T.BoxGeometry(),
    144,
    `
    int k=idx/12;
    float segment=mod(id,12.);
    p*=vec3(.17,.024,.099);
    p+=vec3(3.36+segment*.201,.193,-.66+.105*float(k));
    float amount=beat(k)*(.93+.129*A.x+.117*C.w+.079*E.x);
    paint=mix(vec3(.012,.022,.029),ramp(.094+.076*segment)*1.53,
      1.-smoothstep(amount-.092,amount+.12,(segment+.38)/12.));
  `
  );
  scatter(
    w,
    2400,
    `
    float a=tau*fract(id*.618)+.74*swift+.26*A.x+.23*D.z;
    float r=3.836+.116*B.w+.067*E.w+.09*C.z;
    float pitch=beat(idx);
    float h=fract(id*.177+.32*swift);
    vec3 skip=chordAt(h,a/tau);
    r+=.29*h*skip.y;
    a+=.18*h*skip.z;
    p=vec3(-1.84+r*cos(a),.62+h*(.39+pitch+.24*F.z+.61*skip.x),r*sin(a));
    size=.047+.024*B.y;
    paint=ramp(sat(.51+.53*C.z+.22*F.w));alpha=(.049+.63*lightBand(idx))*falloff(h);
  `
  );
  w.updates.push((t) => {
    const v = w.movement.pose;
    const angle = -0.669 - 0.39 * (0.5 - 0.5 * Math.cos(t * 0.071));
    arm.rotation.y = w.uniforms.armAngle.value = angle;
    needles.forEach(
      (n, i) =>
        (n.rotation.y =
          0.747 -
          Math.min(
            1.47,
            1.43 * (i ? w.movement.high : w.movement.low) +
              0.407 * w.stroke.at(i ? 2 : 0, 0.09) +
              0.21 * w.stroke.part(1, 0.13, 0.5 * i)
          ) -
          0.072 * Math.sin(t * 2.2 + i))
    );
    const a = 0.32 * Math.sin(0.154 * w.time) + 0.19 * v[4],
      h = 0.94 + 0.23 * v[5],
      r = 12.86 + 0.78 * v[6];
    w.view(
      [r * Math.sin(a) * Math.cos(h), r * Math.sin(h), r * Math.cos(a) * Math.cos(h)],
      [0.38 * v[7], 0.32, 0.28],
      38.8,
      1.49
    );
  });
  carousel(w);
  // The title is pressed into the near half of the record, around the label.
  // Seen from high up the rim leaves the picture, so the words move inwards.
  const near = new T.Vector3();
  const span = 2.1;
  const fits = (r) => {
    const { x, z } = w.camera.position;
    const facing = Math.atan2(z, x + 1.84);
    return [-0.5, -0.25, 0, 0.25, 0.5].every((k) => {
      const a = facing + k * span;
      return near.set(-1.84 + r * Math.cos(a), 0.64, r * Math.sin(a)).project(w.camera).y > -0.67;
    });
  };
  w.perch = (k) => {
    let r = 3.6;
    if (!fits(r)) for (let i = 0, step = 0.55; i < 9; i++, step /= 2) r += fits(r) ? step : -step;
    return arcPerch(w, [-1.84, 0.64, 0], r, Math.max(1.3, r - 1.4), span)(k);
  };
  return w;
}
// The dust of the last groove rises and the record becomes a merry-go-round:
// horses on poles gallop round the label under a ring of lamps.
function carousel(w) {
  figures(w, ['galloper']);
  omens(w, { rest: 32, first: 13, rise: 2.2, hold: 8.4, fall: 2.6 });
  const ride = /* glsl */ `
    ${dreamGLSL}
    // Horse j, and the point of the figure it is made of.
    vec3 horse(float j,vec2 q,float depth,out float a){
      a=j*tau/5.+.72*swift+salt;
      // Lean the figures back a little, towards a camera that looks down.
      vec3 up=normalize(vec3(0.,1.,0.)+.5*vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]));
      // Legs reach and fold. The mane and the tail stream.
      float gait=sin(4.6*swift+j*2.1+(q.x>0.?0.:2.4));
      bool pole=abs(q.x)<.035&&abs(q.y)>.3;
      q.x+=.16*gait*max(0.,-.08-q.y)*step(.12,abs(q.x));
      q.y+=.03*sin(9.*q.x+7.*swift)*step(q.x,-.5);
      float bob=.17*sin(2.3*swift+j*2.1)+.12*punch[int(j)%3];
      vec3 v=vec3(-1.84+2.42*cos(a),.66,2.42*sin(a));
      vec3 along=vec3(-sin(a),0.,cos(a)),across=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
      // A drawing seen from its edge is a stick. Each horse turns its flank
      // to the camera and wheels round quickly where it changes sides.
      float flank=dot(along,across);
      along=normalize(along+1.1*across*flank/sqrt(flank*flank+.02));
      // And it has a body: a round trunk, a leg on each side, a narrow neck.
      float trunk=.27*sqrt(max(0.,1.-sq((q.x+.02)/.52)))*smoothstep(-.24,-.08,q.y)*(1.-smoothstep(.2,.36,q.y));
      float wide=max(trunk,q.y<-.16?.18:.07);
      v+=normalize(cross(along,up))*(pole?0.:wide*depth);
      return v+along*q.x*1.17+up*(1.12+q.y*1.12+(pole?0.:bob));
    }
    vec3 livery(float j){return mix(dye[int(j)%3],vec3(1.,.8,.5),j>2.5?.45:.12);}
    // From the rim of the record, and back into its grooves.
    vec3 dust(float a,float here,float id){
      float b=a+1.5*(1.-here)+.6*sin(id);
      float rim=omen.y>8.?1.4+2.2*fract(id*.31):3.8;
      return vec3(-1.84+rim*cos(b),.66+.5*fract(id*.77),rim*sin(b));
    }
  `;
  scatter(
    w,
    3000,
    /* glsl */ `
    if(omen.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,99.);}
    else{
      float j=mod(id,5.),a;
      vec2 q=dream(0,latent(0,floor(id/5.)*3.41,.8*clock));
      if(abs(q.x)<.035&&abs(q.y)>.3)q=vec2(.3*sin(id),.05);
      p=horse(j,q,0.,a);
      size=.19;
      paint=livery(j)*(.24+.34*sat(q.y+.4));
      alpha=.26*smoothstep(.45,1.,omen.x);
    }
  `,
    { ...body, code: ride }
  );
  scatter(
    w,
    9400,
    /* glsl */ `
    if(omen.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,99.);}
    else{
      float lag=.5*fract(id*.7548);
      float here=smoothstep(lag,lag+.5,omen.x);
      float hot=fract(id*.61803),a;
      vec3 home;
      if(id<7000.){
        float j=mod(id,5.);
        vec2 q=dream(0,latent(0,floor(id/5.)*1.463,1.2*clock));
        home=horse(j,q,q.y<-.16?mod(floor(id/5.),2.)*2.-1.:2.*fract(id*.7548)-1.,a);
        paint=mix(mix(vec3(1.,.95,.84),livery(j),.5),vec3(1.,.72,.34),step(abs(q.x),.035));
        paint*=.72+1.3*step(.92,hot)+1.4*glintHit.w;
        size=.016+.015*hot*hot;
      }else{
        // A scalloped rim with bulbs, and the ribs of a pointed roof.
        float k=id-7000.,v=fract(k*.61803);
        float turning=.72*swift+salt;
        bool rib=k>1100.,pole=k>1800.;
        a=(pole?mod(k,5.)*.2:rib?floor(v*10.)*.1:v)*tau+turning;
        float r=rib&&!pole?fract(k*.7548):1.;
        float high=pole?2.12*fract(k*.7548):rib?2.86-.62*sqrt(r):2.2-.15*abs(sin(5.*(a-turning)));
        vec3 up=normalize(vec3(0.,1.,0.)+.5*vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]));
        home=vec3(-1.84+2.42*r*cos(a),.66,2.42*r*sin(a))+up*high;
        float bulb=rib?0.:step(.86,cos(40.*(a-turning)));
        paint=mix(vec3(1.,.72,.34),dye[2],.4)*((pole?.85:rib?.4:.6)+2.2*bulb*(.4+.6*step(.0,sin(id+5.*swift))));
        size=.016+.034*bulb;
      }
      p=mix(dust(a,here,id),home,here);
      p.y+=.5*sin(pi*here)*fract(id*.77);
      alpha=.9*(.25+.75*here)*smoothstep(0.,.2,omen.x);
    }
  `,
    { points: true, order: 8, code: ride }
  );
}

export function metropolis(models, seed) {
  const w = studio(models, seed, 'metropolis', { bloom: 0.159 });
  w.palette([0x13caff, 0x4b24b9, 0xfc1862], [0x35ffbf, 0x1055be, 0xff5722], [0x306eff, 0x8636bc, 0xff9455]);
  backdrop(
    w,
    `
    vec3 sky(vec3 ray,vec2 xy){
      vec2 p=ray.xy;
      // The same crosswind parts the clouds and ruffles the puddles.
      vec2 wind=vec2(.24*inflect.x,.17*inflect.y)*sin(6.*p.yx+.27*swift);
      float cloud=fbm(p*vec2(5.,13.)+clock*.024+salt+wind);
      vec2 moon=p-vec2(.062+.051*lens.x,.274+.094*movement.y+.026*reverb.x);
      float d=length(moon);
      vec3 color=mix(vec3(.003,.005,.019),dye[1]*.36,bell(3.47*p.y));
      color+=mix(dye[0],dye[2],.7)*(.23*bell(7.8*d)+.08*cloud*cloud);
      color+=mix(vec3(1.),dye[2],.44)*1.12*(1.-smoothstep(.069,.071,d))*(1.-.64*cloud);
      return color;
    }`
  );
  // The road and architecture use the same distance counter so that
  // the paint, viaducts and lead cars keep pace through a speed change.
  const road = `
    float mile(){return swift*2.64+.31*travel;}
    // The camera moves out of the cone of the approaching headlight
    // before the car passes. The red tail lenses are diffuse.
    float beamAt(vec3 p,float heading){
      if(heading>0.)return 1.;
      float facing=normalize(cameraPosition-p).z;
      return .17+.83*smoothstep(.61,.935,facing);
    }
    float fog(float z){return smoothstep(6.,124.+17.*wash.w,-z);}
    vec3 haze(){return mix(dye[1],dye[0],sat(.16+.15*wash.x+.11*reverb.y));}
    vec3 traffic(float car){
      float dir=mod(car,2.)*2.-1.;
      float z=4.-mod(floor(car/2.)*17.+(dir>0.?11.:0.)-mile()*(dir>0.?.33:1.65),136.);
      float lane=3.43+.31*sin(car*3.73)+.11*lean.y+.19*tideOut.x;
      return vec3(dir*lane,dir,z);
    }
  `;
  sheet(
    w,
    1,
    1,
    1,
    `
    p=vec3(position.x*93.,-.02,7.-st.y*151.);
  `,
    {
      fragmentCode: road,
      fragment: `
    float lane=abs(at.x),z=-at.z+mile();
    vec2 uv=vec2(at.x,z);
    // Pressure drives a little cross-current through the puddles.
    // Paint, building edges, tires and the road coordinates stay put.
    vec2 current=.24*strain().zx*sin(uv.yx*vec2(1.14,3.6)-.61*swift);
    current+=vec2(.34*inflect.x,.16*inflect.y)*sin(uv.yx*vec2(.82,2.4)+.53*swift);
    float damp=fbm(uv*vec2(.84,2.04)+salt+current);
    vec4 rain=fieldAt(neuralA,field3,8,uv*vec2(.87,1.46));
    // The puddles inherit the same Tide field as the road. Slow,
    // low notes widen the reflected neon. A fresh hit breaks up just
    // the bright edge so the whole street never flashes together.
    float swell=.56*lightLevel.x+.44*lightLevel.y;
    // Drizzle hits both tracks at different phases. Treble opens the
    // ripples and the attack catches their rims in reflected signage.
    vec2 cell=uv*vec2(1.43,.857);
    float seed=hash21(floor(cell)+salt);
    float age=fract(1.37*swift+seed*17.43);
    vec2 bead=fract(cell)-.5+.116*vec2(sin(17.*seed),cos(39.*seed));
    vec3 spray=chordAt(.18-.017*at.z,.11*at.x);
    float radius=.019+age*(.293+.032*inflect.z+.135*spray.z);
    float rim=bell((length(bead)-radius)*31.)*falloff(age);
    float rainlight=rim*(.069+.24*lightLevel.z+.16*lightLevel.w)*smoothstep(.34,.61,damp);
    float ripples=damp+.132*rain.x+.071*swell*rain.y+.042*inflect.y*rain.z;
    float flow=.45*rain.z+.25*rain.x+.15*tideIn.y+.17*lean.x;
    // Draw the submerged reflection sideways through the ripples.
    flow+=(.86*spray.x+.49*strain().x)*sin(1.74*at.z+rain.x)+.82*spray.y*rain.y;
    flow+=.32*reverb.z*rain.x+.34*wash.z*rain.y+.24*wash.y*sin(z*.79);
    float edge=bell((lane-5.12)*17.);
    float stripe=smoothstep(.4,.44,fract(.178*z))*(1.-smoothstep(.91,.94,fract(.178*z)));
    float paint=bell((lane-1.86)*19.)*stripe+edge;
    // A thin wave rolls across the submerged lane lights. It refracts
    // the paint beneath the puddle but leaves the dry parts of the road.
    float wave=sin(z*3.64+7.*lane+.52*rain.y);
    float refract=(.16*spray.x+(.14*spray.z+.125*strain().z)*wave)*smoothstep(.23,.71,ripples);
    float r=at.x+(.72+.32*swell)*(ripples-.5)+.23*flow+refract;
    float lineInWater=bell((lane-1.86+refract)*19.)*stripe+edge;
    paint=mix(paint,lineInWater,.75);
    float hot=bell((abs(r)-3.54)*.92)+.31*bell((abs(r)-2.06)*2.1);
    vec3 signColor=mix(dye[0],dye[2],smoothstep(-.9,1.1,r));
    vec3 base=vec3(.006,.008,.021)+dye[1]*.076;
    base+=signColor*hot*(.015+(.37+.21*swell)*pow(max(0.,ripples),3.));
    // Let the reflected headlight split and rejoin along the wet
    // road, keeping the line of its source fixed on the passing car.
    float lights=abs(r)-2.88-.72*flow+.19*spray.y*sin(4.*at.z+1.3*rain.x);
    float wake=bell(lights*(5.4-2.5*swell))*smoothstep(.36,.77,ripples);
    base+=mix(signColor,dye[2],.23)*(wake*(.076+.146*swell+.105*lightLevel.w)+rainlight*(.18+.69*hot));
    base+=mix(vec3(.47,.57,.65),dye[2],.24)*paint*(.63+.36*damp);
    base+=dye[2]*bell((lane-.84)*2.)*.064*ripples;
    gl_FragColor=vec4(mix(base,haze()*.36,fog(at.z)),1.);
  `,
    }
  );
  batch(
    w,
    new T.BoxGeometry(),
    2 * 4 * 24,
    `
    float side=mod(id,2.)*2.-1.,stack=mod(floor(id/2.),4.);
    float z=6.-mod(floor(id/8.)*5.8+stack*1.61-mile(),139.2);
    float height=6.4+4.2*stack+(.5+.48*A.x)*13.4+3.3*hash21(vec2(id,salt));
    vec3 scale=vec3(5.64,height,5.47+.31*B.x);
    p=p*scale+vec3(side*(9.06+stack*6.2+.26*C.z),.5*height-.06,z);
    float warm=sat(.5+.48*side+.37*D.y+.28*B.z);
    paint=mix(dye[0],dye[2],warm);
    alpha=id;
  `,
    {
      code: road,
      fragmentCode: road,
      fragment: `
    vec2 q=vec2(st.x*9.,at.y*2.04);
    vec2 k=floor(q);
    vec2 uv=fract(q);
    float edge=min(st.x,1.-st.x);
    float glass=smoothstep(.09,.18,uv.x)*(1.-smoothstep(.79,.86,uv.x))*
      smoothstep(.09,.16,uv.y)*(1.-smoothstep(.57,.71,uv.y));
    // A row of distant windows can be narrower than a screen pixel.
    // Converge to its expected lit area instead of strobing as it passes.
    float thin=smoothstep(.34,1.34,max(fwidth(q.x),fwidth(q.y)));
    float chance=hash21(k+salt+alpha);
    int band=int(mod(k.y,12.));
    float lit=smoothstep(.65-.102*lightBand(band)-.052*lightLevel[band%3],.79,chance);
    float screen=smoothstep(.15,.24,st.y)*(1.-smoothstep(.61,.64,st.y))*
      smoothstep(.076,.091,st.x)*(1.-smoothstep(.23,.258,st.x))*step(.45,fract(alpha*.61213));
    float print=step(.32,fract(st.y*51.))*step(.28,hash21(vec2(floor(st.y*51.),2.)));
    float line=bell((edge-.025)*128.)*smoothstep(.42,.52,st.y)+bell((st.y-.97)*152.);
    float row=.5+.5*sin(.38*k.y+2.9*alpha+.47*travel+1.33*tideOut.w);
    vec3 panes=mix(paint,dye[2],.24*mass.y*row);
    vec3 tint=mix(panes,vec3(1.,.69,.43),.39*step(.91,chance));
    vec3 base=vec3(.006,.007,.016)+.017*dye[1]+.022*paint*st.x;
    float light=mix(glass*lit,.405*(.28+.051*lightBand(band)),thin);
    base+=tint*light*(.26+.29*lightBand(band)+.21*lightLevel.z+.155*lightLevel[band%3]*row);
    base+=paint*(screen*(.41+print*.67)+line*.58);
    gl_FragColor=vec4(mix(base,haze()*.28,fog(at.z)),1.);
  `,
    }
  );
  // Crash barriers with sequential markers.
  batch(
    w,
    new T.BoxGeometry(),
    136,
    `
    float side=mod(id,2.)*2.-1.;
    float z=4.-mod(floor(id/2.)*2.-mile(),136.);
    p=p*vec3(.31,.83,1.993)+vec3(side*5.71,.41,z);
    paint=mix(dye[0],dye[2],step(0.,side));
    alpha=lightBand(idx);
  `,
    {
      code: road,
      fragmentCode: road,
      fragment: `
    float bounce=partAt(0.,.08-.023*at.z,step(0.,at.x)*.5);
    float rail=bell((at.y-.72)*32.)+.43*bell((at.y-.62+.21*bounce)*49.);
    float marker=smoothstep(.34,.43,at.y)*(1.-smoothstep(.49,.52,at.y))*
      smoothstep(.47,.54,st.x)*(1.-smoothstep(.81,.92,st.x));
    vec3 wall=vec3(.011,.022,.042)+paint*(rail*(.63+.51*alpha)+(1.17+.51*glintHit.w)*marker);
    gl_FragColor=vec4(mix(wall,haze()*.34,fog(at.z)),1.);
  `,
    }
  );
  // Elevated crossings with a row of ceiling lights.
  batch(
    w,
    new T.BoxGeometry(),
    6 * 14,
    `
    int kind=idx%14;
    float z=4.-mod(floor(id/14.)*24.-mile(),144.);
    if(kind==0){
      p=p*vec3(13.2,1.38,2.49)+vec3(0.,7.64,z);
      paint=vec3(.016,.015,.038);
    }else if(kind==1){
      p=p*vec3(13.2,.071,.21)+vec3(0.,7.19,z+1.23);
      paint=dye[1]*.88;
    }else{
      // Twelve reflectors tilt in sequence. Neighbours hang from
      // opposite edges and rotate down, clear of the viaduct.
      float key=(float(kind)-1.5)/12.;
      vec3 roll=chordAt(key,key);
      p*=vec3(.89,.061,.37);
      float hinge=2.*mod(float(kind),2.)-1.;
      vec2 pin=vec2(0.,.185*hinge);
      float tip=atan(dot(roll,vec3(1.18,.91,.67)));
      p.yz=turn(-hinge*tip)*(p.yz-pin)+pin;
      p+=vec3(float(kind)-7.51,6.915,z+.21);
      // Roll off the strip of light as it passes overhead.
      paint=ramp(sat((float(kind)-2.)/11.+.044*A.x))*
        (.44+.8*lightBand(kind-2))*(.64+.36*smoothstep(6.,18.,-z));
    }
    paint=mix(paint,haze()*.28,fog(p.z));
  `,
    { code: road }
  );
  // The same sixteen cars cast the light, carry it and leave the wet
  // trail. Group the glass, bodywork, bumpers and tires in a single draw.
  batch(
    w,
    new RoundedBoxGeometry(1, 1, 1, 1, 0.103),
    16 * 8,
    `
    float car=floor(id/8.);
    vec3 lane=traffic(car);
    int part=idx%8;
    float side=mod(id,2.)*2.-1.;
    float dir=lane.y;
    float distance=lane.z;
    vec3 sky=mix(dye[0],dye[2],.5+.38*dir);
    vec3 alloy=mix(dye[1],sky,sat(.41+.44*hash21(vec2(salt,car))+.12*D.w));
    vec3 lamp=dir>0.?vec3(1.,.052,.008):vec3(.5,.81,1.);
    // A soft strip runs the length of the car under each viaduct.
    float ceiling=bell(5.*sin((mile()+lane.z-1.97)*pi/24.));
    if(part==0) {
      p.x*=1.-.13*max(0.,p.y);
      p=p*vec3(1.89,.63,4.22)+vec3(0.,.456,-2.18);
      float lip=bell(24.*(p.y-.58));
      paint=vec3(.009,.011,.023)+alloy*(.059+.053*normal.y+.17*lip);
      paint+=sky*(.097+.041*mass.z)*ceiling*sat(normal.y);
      paint+=lamp*.094*bell(4.*(abs(p.x)-.65))*smoothstep(-.54,0.,p.z);
    }else if(part==1){
      float rise=p.y+.5;
      p.x*=1.-.233*rise;
      p.z*=1.-.59*rise;
      p=p*vec3(1.73,.537,2.97)+vec3(0.,.928,-2.12+.15*dir);
      float trim=smoothstep(.35,.76,normal.y)+.56*smoothstep(.43,.75,abs(p.x));
      paint=mix(vec3(.004,.009,.025),.225*alloy,trim*.62);
      paint+=sky*(.024+.21*ceiling)*(.62+.35*normal.y)+.06*dye[1]*sat(C.w);
    }else if(part<4){
      p=p*vec3(.93,.068,.102)+vec3(.464*side,.31,-.057);
      paint=.13*alloy+.069*sky+.019*lamp;
    }else{
      vec2 edge=p.yz;
      p.yz=edge*.5/max(.5,length(edge));
      p=vec3(p.x*.24,p.y*.48,p.z*.49);
      p+=vec3(.813*side,.23,part<6?-.84:-3.37);
      paint=vec3(.004,.005,.011)+sky*.017*abs(normal.x);
    }
    alpha=float(part);
    body=p;
    heading=dir;
    p.x+=lane.x;p.z+=distance;
  `,
    {
      code: road + 'varying vec3 body; varying float heading;',
      fragmentCode: road + 'varying vec3 body; varying float heading;',
      fragment: `
        vec3 color=paint;
        float x=abs(body.x);
        float y=body.y;
        float z=body.z;
        float side=sign(body.x);
        vec3 neon=side<0.?dye[0]:dye[2];
        // Keep light bars, grill and rims legible on the nearest cars.
        float local=1.-smoothstep(8.,33.,-at.z);
        if(alpha<.5){
          float face=smoothstep(-.191,-.078,z);
          float band=1.-smoothstep(.048,.087,abs(y-.537));
          float bar=smoothstep(.302,.328,x)*(1.-smoothstep(.861,.891,x));
          vec3 lamp=heading>0.?vec3(1.,.035,.009):vec3(.62,.9,1.);
          lamp*=.46+.54*beamAt(at,heading);
          float grate=.36+.64*smoothstep(.19,.24,abs(fract(9.*x)-.5));
          color+=face*local*lamp*band*mix(.103,1.24,bar)*grate;
          color+=face*local*lamp*bell((y-.452)*131.)*bar*.53;
          float plate=(1.-smoothstep(.165,.21,x))*(1.-smoothstep(.046,.06,abs(y-.411)));
          color=mix(color,vec3(.27,.34,.41),plate*local*face);
          float trim=bell(82.*(y-.668))+.37*bell(92.*(y-.258));
          color+=neon*local*trim*.32;
          float reflection=.5+.5*sin(3.74*at.z+2.14*at.x+43.*y+.66*inflect.z);
          color+=neon*local*(.067+.044*lightLevel.y)*reflection*reflection*smoothstep(.24,.93,x);
        }else if(alpha<1.5){
          float rim=bell((y-1.137)*73.)+bell((y-.789)*94.);
          float pillar=bell((abs(z+1.91)-.098)*41.);
          float glass=sin(12.*at.x+3.64*at.z+2.*at.y);
          color+=neon*local*(.124*rim+.051*glass*glass+.076*pillar*smoothstep(.48,.75,x));
          color+=vec3(.038,.052,.087)*local*smoothstep(.83,1.204,y);
          color+=vec3(.5,.021,.008)*local*step(.0,heading)*bell((y-.839)*75.)*bell(5.*x);
        }else if(alpha>3.5){
          float d=length(vec2(z+(alpha<5.5?.84:3.37),y-.23));
          color+=neon*local*.16*bell(45.*(d-.128))*smoothstep(.88,.924,x);
        }
        gl_FragColor=vec4(mix(color,haze()*.28,fog(at.z)),1.);
      `,
    }
  );
  // Warm tail lights and cold oncoming lights leave long narrow wakes
  // in the spray, lit from the surface up.
  sheet(
    w,
    64,
    1,
    7,
    `
    float car=floor(id/4.),side=mod(id,2.)*2.-1.;
    vec3 lane=traffic(car);
    float dir=lane.y,z=lane.z,x=lane.x+.67*side;
    bool glint=(idx%4)<2;
    // Keep each tail light attached. Only its trail in the water
    // forks in the wake of the tyres, then closes behind the car.
    vec3 wake=chordAt(st.y,car*.38197);
    float split=glint?0.:st.y*(side*1.74*wake.x+1.25*wake.y+.57*wake.z*sin(st.y*11.)+.72*inflect.x);
    p=vec3(x+split+(st.x-.5)*(glint?.42:.66),glint?.54:.012,
      z+st.y*(glint?1.9:6.2));
    alpha=sq(1.-st.y)*(1.-fog(z))*(glint?2.31*beamAt(vec3(x,.54,z),dir):.27);
    paint=dir>0.?vec3(1.,.066,.012):vec3(.51,.84,1.);
  `,
    {
      code: road,
      material: additive,
      fragment: `
    gl_FragColor=vec4(paint,alpha*bell((st.x-.5)*4.3)*(.38+.62*noise(at.xz*6.)));
  `,
    }
  );
  scatter(
    w,
    32,
    `
    float car=floor(id/2.),side=mod(id,2.)*2.-1.;
    vec3 lane=traffic(car);
    float dir=lane.y,z=lane.z;
    p=vec3(lane.x+.67*side,.54,z);
    size=.535+.226*smoothstep(2.,10.,-z);shape=vec2(1.,.428);
    paint=dir>0.?vec3(1.,.061,.012):vec3(.42,.81,1.);
    alpha=beamAt(p,dir)*(1.-fog(z))*(.91+1.85*smoothstep(2.34,10.,-z));
  `,
    { code: road }
  );
  scatter(
    w,
    11400,
    `
    float v=fract(id*.18165+clock*.632+.046*A.y);
    p=vec3(13.6*(fract(id*.0527)-.5),8.9*(1.-v),3.-mod(27.*fract(id*.737)-mile(),27.));
    p+=.57*E.xyz+.37*C.xyz+.53*F.xyz;
    paint=mix(dye[0],dye[2],smoothstep(-3.,3.,p.x+.67*B.z));
    vec3 gust=chordAt(v,p.x*.053);
    float crosswind=.43*gust.y+.21*gust.x*v+.32*gust.z*C.x;
    p.x+=crosswind;
    p.y+=.36*gust.z*sin(id);
    angle=.14+.12*E.z+.93*crosswind;
    shape=vec2(.134,2.37);
    size=.068+.025*B.y+.022*tone.z;
    alpha=falloff(v)*(.14+.11*lightBand(idx)+.048*glintHit.z);
  `,
    { code: road }
  );
  w.updates.push(() => {
    const v = w.movement.pose,
      t = w.time;
    w.view(
      [0.67 * Math.sin(0.46 * t) + 0.54 * v[4], 1.32 + 0.236 * v[5], 1],
      [0.76 * v[4], 3.37 + 0.91 * v[7], -17],
      63 + 4.1 * v[6],
      1.16
    );
  });
  nightowl(w);
  return w;
}
// A pair of headlights far down the street leaves the road and turns into two
// round eyes. The rain draws an owl around them, and it glides over the car.
function nightowl(w) {
  figures(w, ['nightowl', 'owlface']);
  omens(w, { rest: 34, first: 13, rise: 3.2, hold: 6.2, fall: 1.9 });
  const flight = /* glsl */ `
    ${dreamGLSL}
    vec3 owl(vec2 q){
      float t=omen.y;
      float beat_=smoothstep(1.2,2.6,t)*(1.-smoothstep(4.2,5.4,t))+smoothstep(7.6,8.6,t);
      float lift=.1+.46*beat_*sin(5.6*t)+.05*sin(1.3*t);
      // The wings fold at the shoulder and sweep back a little.
      float w=max(0.,abs(q.x)-.15),s=q.x<0.?-1.:1.;
      // Five broad feathers with a little air between them, longest outside.
      float quill=.165*(floor(w/.165)+.5),fan=(1.-smoothstep(.1,.42,q.y));
      w=mix(w,quill,.5*fan*step(.02,w));
      q.y-=.2*fan*sat(w*1.3)*step(.02,w);
      w*=1.24;
      float bend=lift*(1.+.7*w);
      vec3 v=vec3(s*(min(abs(q.x),.15)+w*cos(bend)),q.y+w*sin(bend),-.34*w);
      v.xy=turn(.13*sin(.62*t))*v.xy;
      vec3 seat=vec3(-3.35*(1.-smoothstep(.6,4.4,t))+.6*sin(.55*t),
        mix(.54-.43*3.3,3.5,smoothstep(.7,3.6,t))+.2*sin(1.1*t)+3.6*sq(smoothstep(8.,11.3,t)),
        -45.+38.5*pow(t/11.3,.78));
      return seat+3.3*v;
    }
    // The head rides on the shoulders and looks where the street goes.
    vec3 crown(vec2 q){
      vec2 look=vec2(.05*sin(.8*omen.y),.45)+turn(.12*sin(1.1*omen.y))*q*.37;
      return owl(vec2(0.,.0))+3.3*vec3(turn(.13*sin(.62*omen.y))*look,.16-.1*dot(q,q));
    }
  `;
  scatter(
    w,
    6800,
    /* glsl */ `
    if(omen.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,99.);}
    else{
      bool head=id<2600.;
      vec2 q=dream(head?1:0,latent(head?1:0,id,1.4*clock));
      float lag=.5*fract(id*.7548);
      float here=smoothstep(lag,lag+.5,omen.x);
      p=head?crown(q):owl(q);
      // Drops fall into their place and drip out of it again.
      float drip=fract(id*.381966+.7*clock);
      p.y-=(head?.1:.34)*drip*drip;
      p+=vec3(1.2*sin(id),9.*(omen.y>8.?-.6:1.)*(.3+fract(id*.77)),0.)*(1.-here);
      float hot=fract(id*.61803);
      size=(head?.05:.075)+.04*hot;
      paint=mix(dye[0],dye[2],smoothstep(-.7,.7,q.x));
      paint=mix(paint,vec3(1.),.22+.3*step(.9,hot))*(1.15+1.5*step(.93,hot)+1.6*glintHit.w);
      alpha=(.2+.8*here)*(1.-.8*drip)*smoothstep(0.,.1,omen.x);
    }
  `,
    {
      points: true,
      order: 8,
      code: flight,
      fragment: 'gl_FragColor=vec4(paint,alpha*exp(-st.x*st.x*30.-st.y*st.y*3.4));',
    }
  );
  scatter(
    w,
    2,
    /* glsl */ `
    if(omen.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,99.);}
    else{
      float risen=smoothstep(.8,3.,omen.y);
      p=crown(vec2((id*2.-1.)*mix(.6,.37,risen),-.06));
      p.z+=.05;
      size=mix(.62,.4,risen);
      paint=mix(vec3(.55,.86,1.),vec3(1.,.74,.26),risen);
      // Owls blink. Headlights do not.
      float wink=1.-bell((fract(.37*omen.y)-.5)*38.)*risen;
      shape=vec2(1.,max(.06,wink));
      alpha=smoothstep(0.,.25,omen.y)*smoothstep(0.,.3,omen.x+1.-risen)*1.5;
    }
  `,
    { order: 9, code: flight }
  );
}
export function marbles(models, seed) {
  const w = studio(models, seed, 'marbles', { bloom: 0.119, sky: 0x87a3e4, fill: 0x1a1c48, light: 0xffdca1 });
  w.palette([0x28eadd, 0x296fff, 0xff7334], [0x26deff, 0xeb2b83, 0xffb927], [0xff3e58, 0x6c2aff, 0x4bffdf]);
  salon(w);
  const table = new Table(w.sample);
  const path = new T.DataTexture(table.path, 16, 32, T.RGBAFormat, T.FloatType);
  w.uniforms.lanes = { value: path };
  w.uniforms.headRow = { value: 0 };
  w.uniforms.posts = { value: table.posts.map(() => new T.Vector4()) };
  w.uniforms.rims = { value: table.posts.map(() => new T.Vector4()) };
  w.dispose = () => path.dispose();
  w.simulations.push((dt) => table.advance(dt, w.movement.action.tempo, w.meter, w.movement.action.pose));
  w.updates.push(() => {
    path.needsUpdate = true;
    w.uniforms.headRow.value = table.head;
    table.posts.forEach(({ x, y, hit }, i) => {
      w.uniforms.posts.value[i].set(x, y, hit, w.meter.lightBands[i]);
      const { angle, reach, note } = table.rim(i, w.time, w.uniforms.punch.value, w.uniforms.inflect.value);
      w.uniforms.rims.value[i].set(Math.cos(angle), Math.sin(angle), reach, note);
    });
  });
  const b = new Parts(w);
  b.soft(wood(0x77331f), 0, -0.43, 0, 12.51, 0.74, 7.51);
  for (const sign of [-1, 1]) {
    b.soft(iron, 0, 0.126, sign * (depth + 0.178), 12.44, 0.481, 0.357);
    b.soft(iron, sign * (width + 0.179), 0.126, 0, 0.359, 0.481, depth * 2);
    b.soft(brass, 0, 0.37, sign * (depth + 0.12), 12.28, 0.047, 0.054);
    b.soft(brass, sign * (width + 0.118), 0.37, 0, 0.058, 0.047, depth * 2);
    for (const x of [-width, width]) {
      b.cyl(gold, x * 1.035, 0.41, sign * (depth + 0.189), 0.091, 0.061);
    }
  }
  for (const { x, y } of table.posts) {
    b.cyl(metal(0x25394d, 0.49), x, 0.206, y, bumper, 0.409, null, 36);
    b.ring(brass, x, 0.397, y, 0.346, 0.028, [RIGHT], 36);
  }
  b.bake();
  const pins = 'uniform vec4 posts[12],rims[12];';
  const paths = `
    uniform sampler2D lanes;
    uniform int headRow;
    vec3 ball(int k,int age){
      return texelFetch(lanes,ivec2(k,(headRow-age)&31),0).xyz;
    }
  `;
  sheet(
    w,
    1,
    1,
    1,
    `
    p=vec3(position.x*11.7,0.,position.y*6.56);
  `,
    {
      fragmentCode: paths + pins,
      fragment: `
    float edge=min(5.69-abs(at.x),3.12-abs(at.z));
    vec3 tile=vec3(.005,.013,.027)+.017*dye[1]*noise(at.xz*4.);
    tile+=dye[2]*.24*(bell(edge*52.)+bell((edge-.11)*51.));
    for(int i=0;i<12;i++){
      vec4 post=posts[i];
      vec2 arm=at.xz-post.xy;
      float r=length(arm);
      if(r>1.45)continue;
      vec4 rim=rims[i];
      float halo=bell((r-.412)*3.17);
      // A second pair of arcs on the felt follows the tail of the note.
      // They rotate optically, leaving bumper collisions untouched.
      float spin=.53*wash.y+.41*reverb.x+.78*wash.z*sin(float(i)*2.4+swift);
      vec3 tap=chordAt(.083*float(i),.382*float(i));
      spin+=.74*tap.y-.43*tap.z;
      vec2 axis=turn(spin)*rim.xy;
      float along=abs(dot(arm,axis))/max(.01,r);
      float arc=smoothstep(.81-.44*rim.w,.91-.44*rim.w,along);
      vec3 hue=ramp(float(i)/11.);
      float echo=bell((r-.92-.18*wash.z)*14.);
      tile+=hue*(.14+.38*post.w)*halo;
      tile+=hue*echo*(.21+.39*post.w)*post.w*sq(1.-along*along);
      tile+=hue*(.17+.63*arc+.22*rim.w)*bell((r-rim.z-.123*tap.x)*(58.-23.*arc));
      tile+=hue*.54*post.z*bell((r-.43-.84*(1.-post.z))*35.);
    }
    for(int i=0;i<16;i++){
      float shade=length(at.xz-ball(i,0).xy-vec2(.031,.018));
      tile*=.24+.76*smoothstep(.093,.29,shade);
    }
    gl_FragColor=vec4(tile,1.);
  `,
    }
  );
  batch(
    w,
    new T.SphereGeometry(1, 26, 14),
    12,
    `
    vec4 post=posts[idx];
    vec3 hue=ramp(sat(u+.16*C.y+.13*F.w));
    p*=vec3(.311,.081+.069*post.z+.112*partAt(0.,u,id*.382),.311);
    p+=vec3(post.x,.401,post.y);
    paint=litMetal(hue,normal,p,.46)+hue*(.19+.52*post.w+.47*post.z);
  `,
    {
      code: studioLight + pins,
      fragment: `
    gl_FragColor=vec4(paint*(.61+.33*bell((st.y-.67)*29.)+.23*step(.79,st.y)),1.);
  `,
    }
  );
  batch(
    w,
    new T.SphereGeometry(radius, 32, 22),
    16,
    `
    vec3 spot=ball(idx,0);
    p+=vec3(spot.x,.204,spot.y);
    vec3 hue=ramp(sat(u+.143*E.x+.16*D.x));
    vec3 spin=normal;
    spin.xy=turn(spot.z+.99*partAt(1.,u,id*.382))*spin.xy;
    float iris=bell((spin.x+.31*sin(4.*spin.y+A.x))*3.);
    hue=mix(hue,vec3(.91,.95,.97),.166+.71*iris);
    paint=litMetal(hue,normal,p,1.47);
    paint+=hue*.27*sat(-normal.y);
  `,
    { code: paths + studioLight }
  );
  sheet(
    w,
    16,
    1,
    31,
    `
    int j=int(st.y*31.+.5);
    vec2 here=ball(idx,j).xy;
    vec2 last=ball(idx,min(31,j+1)).xy;
    vec2 next=ball(idx,max(0,j-1)).xy;
    vec2 t=normalize(next-last+vec2(.0001,0.));
    // Flex the chalk trail, never the simulation. No offset at the
    // marble or at the far end of the recorded path.
    vec3 twitch=chordAt(st.y,float(idx)/16.);
    float curl=sin(pi*st.y)*(.32*twitch.y+.21*twitch.z*sin(13.*st.y));
    vec2 point=here+vec2(t.y,-t.x)*(curl+(.088+.033*B.y+.061*punch[idx%3])*(st.x-.5)*(1.-st.y));
    p=vec3(point.x,.024,point.y);
    paint=ramp(sat(u+.14*C.y+.17*F.z));alpha=(.7+.26*lightLevel[idx%3])*sq(1.-st.y);
  `,
    { code: paths, material: additive }
  );
  scatter(
    w,
    1800,
    `
    int j=idx%16;
    float age=fract(id*.383);
    vec2 here=ball(j,int(age*29.)).xy;
    here+=age*(.17*A.xy+.16*E.xy+.12*D.xy);
    float jump=partAt(2.,age,float(j)*.382);
    p=vec3(here.x,.032+.15*age+.47*jump*sin(pi*age),here.y);
    size=.05+.021*B.x;
    paint=ramp(sat(float(j)/16.+.14*C.y));alpha=(1.-age)*(.61+.39*lightBand(j));
  `,
    { code: paths }
  );
  w.updates.push(() => {
    const v = w.movement.pose,
      t = w.time;
    const a = 0.28 * Math.sin(t * 0.211) + 0.233 * v[4],
      h = 1.131 + 0.27 * v[5],
      r = 12.02 + 0.62 * v[6];
    w.view(
      [r * Math.cos(h) * Math.sin(a), r * Math.sin(h), r * Math.cos(h) * Math.cos(a)],
      [0.42 * v[7], 0.18, 0],
      39.8,
      1.49
    );
  });
  scarab(w);
  // The title is routed into a sheet of glass over the far half of the table,
  // above the caps of the bumpers and clear of the controls.
  w.perch = shown(w, [-5.6, 0.62, -1.2], [5.6, 0.62, -1.2], [0, 0, -1.5]);
  return w;
}

// Somebody has to bring the marbles. A jewel beetle of light crosses the
// table and rolls a big one along in front of it.
function scarab(w) {
  figures(w, ['scarab']);
  omens(w, { rest: 33, first: 13, rise: 1.6, hold: 8.6, fall: 1.8 });
  const walk = /* glsl */ `
    ${dreamGLSL}
    // Where it is after t seconds, and which way it faces.
    vec2 trail(float t){
      float side=sin(37.*salt)>0.?1.:-1.;
      return vec2(side*(-5.1+.86*t),1.25*sin(.62*t+salt)+.35*sin(1.3*t));
    }
    mat2 facing(float t){vec2 v=normalize(trail(t+.05)-trail(t));return mat2(v.y,-v.x,v);}
    // Three legs step while the other three push.
    vec3 beetle(inout vec2 q,out float leg){
      leg=smoothstep(.33,.5,abs(q.x))*step(q.y,.2)+smoothstep(.24,.4,abs(q.x))*step(.3,q.y);
      float pair=q.y>.25?0.:q.y>-.24?1.:2.;
      float gait=sin(7.*omen.y+pi*(pair+step(0.,q.x)));
      q.y+=leg*.085*gait;
      vec2 r=q*vec2(2.4,1.25)+vec2(0.,.3);
      vec2 seat=trail(omen.y)+facing(omen.y)*(q*1.08);
      return vec3(seat.x,.5+.3*sqrt(sat(1.-dot(r,r)))+.05*leg*max(0.,gait),seat.y);
    }
    // The colour of the wing cases slides along the body as it turns.
    vec3 lacquer(vec2 q){return ramp(fract(.42*q.y+.3*abs(q.x)+.1*omen.y));}
  `;
  scatter(
    w,
    2200,
    /* glsl */ `
    if(omen.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,99.);}
    else{
      vec2 q=dream(0,latent(0,id,.6*clock));
      if(mod(id,2.)<1.)q=vec2(0.,-.26)+sqrt(fract(id*.381966))*vec2(.31,.44)*vec2(cos(id),sin(id));
      float leg;
      p=beetle(q,leg);
      p.y-=.06;
      size=.17-.08*leg;
      // Dark glass with one long light down each wing case.
      float shine=bell((abs(q.x)-.17)*13.)*smoothstep(-.7,.1,q.y);
      paint=lacquer(q)*(.1+.5*shine)*(1.+mass.y);
      alpha=.36*smoothstep(.45,1.,omen.x);
    }
  `,
    { ...body, code: walk }
  );
  scatter(
    w,
    6000,
    /* glsl */ `
    if(omen.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,99.);}
    else{
      vec2 q=dream(0,latent(0,id,1.1*clock));
      float leg;
      p=beetle(q,leg);
      float lag=.45*fract(id*.7548);
      float here=smoothstep(lag,lag+.55,omen.x);
      float a=id*2.39996;
      vec3 far=vec3(p.x+cos(a)*(.6+1.3*lag),.06+.3*lag,p.z+sin(a)*(.6+1.3*lag));
      p=mix(far,p,here);
      float hot=fract(id*.61803);
      size=.017+.017*hot*hot;
      paint=mix(lacquer(q),vec3(1.,.84,.55),.16+.5*leg)*(.62+1.5*step(.93,hot)+1.5*glintHit.w);
      alpha=.92*(.2+.8*here)*smoothstep(0.,.15,omen.x);
    }
  `,
    { points: true, order: 8, code: walk }
  );
  batch(
    w,
    new T.SphereGeometry(1, 40, 28),
    1,
    /* glsl */ `
    if(omen.x<=0.)p=vec3(0.,0.,99.);
    else{
      float t=omen.y,r=.43*smoothstep(0.,1.,omen.x);
      vec2 v=normalize(trail(t+.05)-trail(t)),seat=trail(t)+v*1.36;
      float roll=.86*t/.43;
      vec3 axis=vec3(v.y,0.,-v.x),n=normal;
      n=n*cos(roll)+cross(axis,n)*sin(roll)+axis*dot(axis,n)*(1.-cos(roll));
      p=p*r+vec3(seat.x,.47,seat.y);
      float iris=bell((n.x+.31*sin(4.*n.y))*2.6);
      vec3 hue=mix(ramp(.5+.5*n.y),vec3(.93,.96,1.),.12+.7*iris);
      paint=litMetal(hue,normal,p,1.5)+hue*(.2+.5*mass.y);
    }
  `,
    { order: 7, code: walk + studioLight }
  );
}
