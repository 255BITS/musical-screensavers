import * as T from 'three';
import { studio, backdrop, scatter, sheet, batch, additive } from './stage.js';
import { tracery } from './encounters.js';
import { heavens } from './sky.js';

// A sphere actually occults the luminous disc. The camera creeps across
// totality, revealing a moving crescent on either side of the limb.
export function eclipse(models, seed) {
  const w = studio(models, seed, 'eclipse', { bloom: 0.186, exposure: 0.92 });
  w.palette(
    [0xff4143, 0xff8612, 0xffe0a7],
    [0xb331ff, 0xff3969, 0xffc55a],
    [0x4441cd, 0x14c4fd, 0x80ffdb],
    [0xcd104a, 0xff602c, 0xffe699]
  );
  backdrop(
    w,
    heavens +
      `
    vec3 sky(vec3 ray,vec2 xy){
      return heavens(ray)*.93+mix(dye[0],dye[1],.52+.37*ray.x)*.019*bell(length(xy)*.88);
    }
  `
  );
  batch(w, new T.SphereGeometry(1.54, 96, 56), 1, '', {
    material: { side: T.FrontSide },
    fragment: `
      vec3 n=normalize(at),v=normalize(cameraPosition-at);
      vec2 lat=turn(clock*.023)*n.xy;
      float sea=fbm(lat*3.71+movement.z+salt)*.83+.17*noise(n.yz*32.);
      float limb=sat(1.-dot(n,v));
      float edge=pow(limb,6.);
      float shadow=smoothstep(.1,.9,sea)*(.14+.73*limb);
      vec3 earth=mix(vec3(.0013,.0007,.0042),vec3(.017,.023,.052),shadow);
      earth+=mix(dye[0],dye[2],.12)*(.09*edge+.32*pow(limb,23.));
      gl_FragColor=vec4(earth,1.);
    `,
  });
  sheet(w, 1, 1, 1, 'p=vec3(13.*position.xy,-.66);', {
    order: 1,
    material: additive,
    fragment: `
      vec2 l=at.xy;
      float r=length(l);vec2 d=l/max(.01,r);
      float t=swift*.091;
      vec2 q=turn(t)*d;
      vec4 current=fieldAt(neuralA,field1,16,3.56*q+.44*t+salt);
      vec4 dust=fieldAt(neuralB,field2,8,6.11*q-.33*t);
      vec4 flare=fieldAt(neuralA,field3,8,5.46*q+.071*at.xy+salt);
      float edge=1.694+.011*dust.x+.018*wash.w;
      float above=max(r-edge,0.);
      float prominence=fbm(6.73*q+.27*dust.xy+.23*t);
      float wind=.63+.22*current.x+.14*flare.y+.42*prominence;
      vec2 flow=turn(.063*r+.24*movement.w)*q;
      float rough=noise(flow*46.+t-.6*r)+.45*noise(flow*116.-r);
      float ray=pow(.38+.52*rough,4.)*wind*wind;
      vec3 fire=ramp(.31+.6*prominence+.16*current.w-.17*r+.19*wash.x);
      float rim=bell(33.*(r-edge+.006));
      float flash=bell(6.83*length(d-vec2(sin(t*2.),cos(t*2.))));
      float reach=.46+.58*ray+.16*wash.z+.32*mass.x*prominence;
      float fog=exp(-above/max(.23,reach));
      vec3 flareLight=mix(dye[1],dye[2],.61+.14*current.y);
      vec3 color=fire*fog*(.42*ray+.18*wind)
        +flareLight*exp(-above*6.41)*(.31+.46*ray+.16*flare.z)
        +dye[2]*(1.6*rim+(.83+.4*rough)*(1.-smoothstep(edge-.031,edge,r)));
      color+=mix(dye[1],vec3(1.),.37)*flash*exp(-4.21*above)*(1.31+1.6*lightLevel.w);
      gl_FragColor=vec4(color,1.-smoothstep(4.4,6.4,r));
    `,
  });
  // Twelve independent footpoint pairs, one for each band. Each bundle
  // of field lines twists out of the plane before returning to the sun.
  sheet(
    w,
    12 * 32,
    56,
    1,
    `
    int band=idx/32;float arm=float(band),t=st.x,theta=t*pi;
    float layer=(mod(id,32.)+.5)/32.;
    float width=layer-.5;
    decode(band);
    float drift=swift*(.27+.071*cos(arm+salt))+arm*7.481+.66*A.y;
    float longitude=tau*(arm+.28*C.x)/12.+.087*swift+.17*movement.z+.09*wash.y;
    float heave=.6+.31*sin(drift)+.19*B.y+.13*D.x;
    float force=beat(band);
    vec3 flare=chordAt(t,arm/12.);
    float rise=.51+.334*flare.x+heave*(.64+.54*layer)+.37*force+.36*mass.x*(.5+.5*cos(arm));
    vec3 c=A.xyz;
    decode(gl_InstanceID);
    float side=sin(theta)*(.132*flare.y+.092*flare.z*sin(theta*4.)+.074*E.w+.15*A.z+.031*inflect.y);
    float arch=sin(theta)*(rise+.16*B.x)+.05*sin(7.*t+drift);
    float r=1.53+arch+.024*(st.y-.5);
    float a=longitude+(.151+.14*layer+.063*c.y)*cos(theta)
      +.128*arch*sin(drift+t*4.13)+side+.12*width*arch;
    p=vec3(cos(a)*r,sin(a)*r,-.44+.84*width+.4*C.w*sin(theta)+.22*arch*cos(5.7*t+drift));
    float flow=bell(12.*(t+.16-fract(.22*swift+arm*.519+layer*.187)*1.32));
    paint=ramp(.16+.47*layer+.25*c.x+.39*flow+.28*force);
    alpha=(.146+.15*lightBand(band)+.25*flow*(1.+lightLevel.w)+.13*lightLevel.z*B.w)
      *(.78+.52*heave)*falloff(t);
  `,
    {
      material: additive,
      order: 2,
      fragment: `
     gl_FragColor=vec4(paint,alpha*bell(3.3*(st.y-.5)));
  `,
    }
  );
  scatter(
    w,
    3912,
    `
    float age=fract(hash21(vec2(salt,id))+.14*swift*(1.+.22*sin(id+salt))+.043*A.y);
    float liftOff=age*(.33+age*(2.81+1.3*B.z+.22*punch.x));
    float t=tau*u+.086*swift+.26*C.z+.081*E.w+.23*age*D.y;
    float r=1.59+liftOff;
    p=vec3(cos(t)*r,sin(t)*r,-.32+A.z+.27*F.y);
    size=.02+.025*sq(C.x)+.021*lightBand(idx);
    shape=vec2(1.+liftOff,.81);angle=t;
    paint=ramp(.6+.37*E.x-.45*age);
    alpha=falloff(age)*(.21+.35*lightLevel.z+.28*B.w);
  `
  );
  w.updates.push(() => {
    const t = w.time,
      v = w.movement.pose;
    w.view(
      [
        1.26 * Math.sin(t * 0.196) + 0.68 * v[4],
        0.92 * Math.cos(t * 0.156) + 0.43 * v[5],
        7.27 + 0.82 * v[6] + 0.32 * Math.cos(0.23 * t),
      ],
      [0.46 * v[7], 0.27 * v[8], 0],
      40,
      1
    );
  });
  return w;
}
// A moving nave of twelve twisted bays. Build the glass, its embossed
// leading, and the floating ribs from the same continuous cross-section.
const nave = `
  uniform vec4 tracery;
  float advance(){return .407*swift;}
  float phase(float z){return z-advance();}
  vec3 tunnel(float a,float z,float depth){
    vec3 arch=chordAt((1.27-z)/26.,a/tau);
    float wave=phase(z);
    float ray=cos(6.*a+.44*sin(.87*wave));
    float r=2.37+.19*ray+.063*cos(12.*a)+.17*sin(wave*.81)+depth;
    r+=.027*arch.x*ray+.009*arch.z*cos(12.*a)+.13*movement.x+.12*sin(3.*a-.32*wave)*lean.y;
    float angle=a+.007*arch.y+tracery.y*(.093*wave+.201*sin(.49*wave+.71*movement.w))+.097*reverb.x;
    return vec3(vec2(cos(angle),sin(angle))*r+
      vec2(.74*sin(.23*wave+.39*movement.y),.57*cos(.27*wave+.43*movement.z)),z);
  }
`;
export function vitrail(models, seed) {
  const w = studio(models, seed, 'vitrail', { bloom: 0.125, exposure: 0.9 });
  const { petals, twist, tips, weave } = tracery(w.design);
  w.uniforms.tracery = { value: new T.Vector4(petals, twist, tips, weave) };
  w.palette(
    [0x00adc9, 0x4333de, 0xffbc60],
    [0xff4355, 0x670fab, 0x0aefdf],
    [0x08dbc2, 0x063ea1, 0xff406a],
    [0xf811b9, 0x302589, 0xffc335]
  );
  backdrop(
    w,
    `
    vec3 sky(vec3 ray,vec2 xy){
      float r=length(ray.xy);
      return vec3(.01,.002,.032)+dye[2]*.34*bell(r*22.);
    }
  `
  );
  sheet(
    w,
    1,
    216,
    192,
    `
    float a=tau*st.x;
    float z=1.27-46.4*st.y;
    p=tunnel(a,z,0.);
  `,
    {
      code: nave,
      fragmentCode:
        nave +
        `
    float stroke(float x,float w){
      float thick=max(.0001,fwidth(x));
      return (1.-smoothstep(w,w+thick,abs(x)))*min(1.,w*2.4/thick);
    }
  `,
      fragment: `
    float cell=st.x*12.,depth=-at.z;
    float bay=-phase(at.z)/2.9;
    vec2 tile=vec2(cell,bay);
    vec2 q=(fract(tile)-.5)*vec2(2.,3.74);
    vec2 where=floor(tile)+salt;
    vec4 glass=fieldAt(neuralA,field1,16,where+.23);
    vec4 flint=fieldAt(neuralA,field2,8,where+.71);
    vec4 flower=fieldAt(neuralB,field3,8,where+.63);
    float vol=lightBand(int(mod(floor(cell),12.)));
    float a=atan(q.y,q.x), r=length(q);
    // A travelling flourish in the leadwork rather than a shake of
    // the tunnel. Keep the outer bars registered with the ribs.
    vec3 twirl=chordAt(depth/26.,(where.x+.5)/12.);
    float ray=.24*twirl.y+.39*strain().y*cos(.63*depth)+.17*twirl.z*flower.z+tracery.x*a+.71*flower.x+.27*wash.y+tracery.w*r+.24*tideIn.y;
    float leaf=cos(ray);
    // Rounded or pointed glass, with light following the actual leads.
    leaf=mix(leaf,2.*pow(.5+.5*leaf,3.)-1.,tracery.z);
    float seam=abs(abs(q.x)-1.), arch=abs(abs(q.y)-1.87);
    float bars=min(seam,arch);
    float rim=abs(r-.83);
    float petal=r-.435-.216*leaf-.067*glass.y-.074*mass.x-.041*twirl.x*leaf;
    float knot=length(abs(q)-vec2(.5,1.36+.11*flint.w));
    float panel=abs(q.y)-.73*abs(q.x)-.892;
    float tip=abs(q.x)+abs(q.y)*.33-.91;
    float veins=min(min(abs(petal),min(abs(r-.17),rim)),
      min(abs(panel),min(abs(knot-.26),abs(tip))));
    float leading=min(veins,bars);
    float joint=1.-stroke(leading,.022);
    float spoke=stroke(sin(ray)*r,.022)*smoothstep(.2,.44,r);
    float glint=stroke(veins-.038,.009);
    float trim=stroke(bars-.042,.018)+.6*stroke(rim-.053,.014);
    float anther=stroke(r-.09,.038)+stroke(knot-.127,.014);
    float typ=.37+.21*glass.z+.21*flower.z;
    // Filter the glass boundaries in screen space. A thin petal should
    // pass continuously across a pixel as the camera travels through it.
    vec4 borders=vec4(petal,panel,tip,knot-.26);
    vec4 w=max(vec4(.0001),fwidth(borders)*.78);
    typ+=dot(2.*smoothstep(-w,w,borders)-1.,vec4(.19,.097,.123,.16));
    vec3 ink=ramp(typ+.091*leaf+.18*wash.x);
    vec3 halo=mix(dye[0],dye[2],sat(.62+.42*flint.z+.42*leaf));
    // Sweep a shaft of light around the nave as it advances. Its
    // twelve panes meet it in turn, a half-cycle apart at opposite walls.
    float pulse=bell(2.53*sin(depth*.42+swift*1.46+inflect.z+tracery.y*pi*st.x));
    float cloud=noise(q*6.7+where)+.36*noise(q*27.2+where);
    float pane=(.083+.31*vol+.22*cloud+.18*flower.y+.34*pulse*lightLevel.w);
    vec3 color=ink*max(.05,pane)*joint*(1.-.68*spoke);
    float garland=bell(4.8*sin(a+.51*swift+.43*tideOut.w+.14*bay));
    color+=mix(halo,dye[1],.46)*bell(veins*8.)*joint*(.17+.35*lightLevel.y+.146*garland);
    color+=halo*garland*bell(28.*(petal-.061))*(.41+.66*glintHit.y);
    color+=halo*anther*(.58+.81*glintHit.z+.16*glintHit.x)+vec3(1.,.57,.21)*(.38*trim+.13*glint);
    color*=.31+.71*bell((depth-5.21)*.23);
    color*=.54+.69*smoothstep(.0,.108,bars);
    float haze=smoothstep(7.,26.,depth);
    color=mix(color,vec3(.012,.007,.021)+.027*dye[1],haze);
    gl_FragColor=vec4(color,1.);
  `,
    }
  );
  sheet(
    w,
    12 * 16,
    40,
    4,
    `
    float arch=floor(id/12.);
    float d=mod(2.9*arch+1.27-advance(),46.4);
    float z=1.27-d;
    float x=st.x;
    // Fold the near ribs back against the glass before the camera
    // passes them, so a bright arch never fills the edge of the lens.
    float open=smoothstep(.44,2.86,-z);
    float across=(.039+.071*open)*(st.y-.5);
    // Each arch has two springing points. Transfer its weight from
    // one foot to the other on a note, keeping the span in place.
    float wing=sin(x*pi),seat=(mod(id,12.)+.5)/12.;
    vec3 pick=chordAt(d/26.,seat);
    float sway=.26*pick.x-.17*pick.z+.086*(beat(idx)-lightBand(idx));
    float height=wing*(.41+.23*A.x+.21*lightBand(idx)+sway*(1.-2.*x));
    float a=tau*(mod(id,12.)+x)/12.;
    p=tunnel(a,z+across,.032*cos(tau*st.y)-.16-height*(.19+.81*open));
    paint=mix(vec3(.14,.071,.027),ramp(.63+.41*D.y+.22*F.x),wing);
    paint*=.16+.48*sq(sin(st.y*tau))+.35*lightLevel.z*wing;
    paint+=vec3(1.,.81,.46)*bell((st.y-.75)*10.)*.76;
    paint*=(.38+.62*open)*(1.-smoothstep(6.,24.,d));
  `,
    { code: nave }
  );
  scatter(
    w,
    1104,
    `
    float z=mod(advance()+id*.35157,31.)-29.8;
    float a=tau*fract(id*.618034);
    p=tunnel(a,z,-.37-.27*A.x-.152*B.z-.15*C.w);
    size=.025+.06*sq(F.y)+.027*lightLevel.z;
    paint=ramp(.74+.28*E.x);
    alpha=(.56+.47*lightBand(idx)+.25*glintHit.z)*(1.-smoothstep(11.,21.,-z));
  `,
    { code: nave }
  );
  w.updates.push(() => {
    const t = w.time,
      v = w.movement.pose;
    const eye = [
      0.54 * Math.sin(0.214 * t + 0.39 * v[9]) + 0.26 * v[4],
      0.42 * Math.cos(0.251 * t + 0.43 * v[10]) + 0.17 * v[5],
      0,
    ];
    w.view(eye, [0.46 * v[7], 0.42 * v[8], -5.2], 68 + 9 * v[6], 0.86);
  });
  return w;
}
// Paint both halves of the horizon in one pass. The water samples the
// same two moons through a foreshortened moving wave field.
export function mirage(models, seed) {
  const w = studio(models, seed, 'mirage', { bloom: 0.153, exposure: 0.92 });
  w.palette(
    [0x00e9ed, 0x6819d7, 0xff6165],
    [0xff51a4, 0x3314a1, 0xffb956],
    [0x17b3f2, 0x4431b1, 0xff9ebf],
    [0xffb61f, 0xb716ab, 0x19efe2]
  );
  backdrop(
    w,
    heavens +
      `
    vec3 planet(vec3 skyColor,vec2 p,vec3 lit,vec3 shaded,float ring){
      vec2 q=turn(.28+.061*wash.y+.21*movement.w+.037*inflect.y*ring)*p;
      float r=length(q);
      float y=sqrt(max(0.,1.-r*r));
      float radius=length(q*vec2(1.,5.91));
      float path=smoothstep(1.17,1.21,radius)*(1.-smoothstep(1.67,1.69,radius));
      float band=sin(87.*radius)+.71*sin(170.*radius+.73*swift);
      vec3 rim=lit*path*ring*(.42+.14*band+.28*lightLevel.z);
      skyColor+=lit*(.19*bell((r-1.)*4.6)+.051*bell((r-1.)*1.51));
      skyColor+=rim*step(0.,q.y);
      vec3 norm=vec3(q.x,q.y,y);
      float sun=dot(norm,normalize(vec3(.54,.83,-.19+.31*ring)));
      float terminator=smoothstep(-.38,.81,sun);
      float flow=fbm(vec2(3.21*q.x+.046*swift,11.62*q.y+norm.z)+salt);
      float stripe=.51+.49*cos(72.*q.y+5.87*flow+wash.y*2.);
      float inner=bell((r-.99)*54.);
      vec3 color=mix(shaded*(.031+.063*flow),lit*(.82+.42*flow+.27*stripe),terminator);
      color+=lit*inner*(.38+.67*terminator)+shaded*.31*bell(3.1*sun);
      skyColor=mix(color,skyColor,smoothstep(.994,1.007,r));
      return skyColor+rim*(1.-step(0.,q.y));
    }
    vec3 sky(vec3 ray,vec2 xy){
      vec2 p=ray.xy*2.62/max(.1,-ray.z);
      float t=swift*.128;
      float h=abs(p.y);
      vec2 uv=vec2(p.x,h);
      float watery=1.-step(0.,p.y);
      vec3 swell=chordAt(.74*h,.31*p.x);
      vec2 surface=vec2(p.x*1.82,6.72)/(.266+h)+vec2(t,-4.18*t);
      // Carry the inclination of the rings down one side of each
      // reflected crest, reversing it on the other. Pin the shore.
      surface+=h*vec2(.31*inflect.y,.056*inflect.z)*sin(7.2*h+1.54*p.x-1.3*t);
      vec4 wave=fieldAt(neuralB,field3,8,surface+.21);
      float glint=noise(surface*vec2(1.42,5.5)+wave.x);
      float ripple=.47*sin(11.4*surface.y+1.62*swell.x+1.01*swell.z*wave.y+4.72*wave.x+.76*p.x)+.33*wave.z+glint-.5;
      uv+=watery*(.07+h)*vec2(.062*wave.y+(.091*strain().y+.11*swell.y)*cos(10.*h),(.164+.19*strain().x)*ripple+.1*wave.w);
      float x=uv.x,y=uv.y;
      vec4 peaks=fieldAt(neuralA,field1,16,vec2(5.4*x+t*.46,salt+1.));
      vec4 aurora=fieldAt(neuralA,field2,8,vec2(1.73*x-.61*t,salt+2.3));
      vec2 moon=vec2(-.38+.29*movement.x+.08*cos(.53*t),.562+.101*movement.y);
      float radius=.36+.076*lens.z+.063*wash.z;
      vec3 night=vec3(.001,.002,.029);
      vec3 dawn=mix(dye[2],dye[0],sat(.41+.31*x+.23*wash.x));
      float sparkle=pinpoints(uv*31.,.14)+.39*pinpoints(uv*76.,.06);
      float haze=exp(-2.97*y);
      vec3 top=night+sparkle*.68;
      vec3 color=mix(top,dye[1],.54*bell((y-.312)*2.3))+dawn*haze;
      color+=vec3(.96,.71,.49)*.74*bell(5.26*y)*bell(x*.65);
      float curtain=y+.142*swell.y*cos(3.*x)-.76-.151*aurora.x-.182*sin(3.71*x+1.31*t)-.15*wash.w;
      // A bow pulls the folds of the curtain and their reflection sideways.
      float pleat=x+.067*swell.y*sin(2.3*y+.43*t);
      float textureSky=noise(vec2(21.41*pleat+.37*y,1.13*t))+.41*sin(74.*pleat+aurora.z);
      color+=mix(dye[0],dye[1],sat(.49+.36*aurora.z))*bell(5.*curtain)*
        (.06+.18*textureSky)*(.84+.41*lightLevel.z);
      color=planet(color,(uv-moon)/max(radius,.22),mix(dye[2],vec3(1.),.39),dye[1],1.);
      vec2 small=vec2(.69+.21*movement.z,.61+.19*sin(t*.63));
      color=planet(color,(uv-small)/.128,dye[0],dye[1],0.);
      float valley=smoothstep(.08,1.81,abs(x-.19));
      float hill=.31*noise(vec2(x*4.6+salt,.14*t))+.127*noise(vec2(16.*x,t*.23));
      hill+=.038*noise(vec2(48.*x,.081*t))+.09*peaks.x+.014*sin(61.*x);
      float farEdge=.033+(.36+valley)*hill+.236*valley+.036*wash.w;
      float nearEdge=.014+(.13+valley)*(.21+.161*peaks.z+.237*hill);
      color=mix(mix(dye[2],dye[1],.71)*(.099+.41*exp(-9.23*y)),color,smoothstep(farEdge-.007,farEdge,y));
      color=mix(night+dye[1]*(.046+.084*peaks.y),color,smoothstep(nearEdge-.004,nearEdge,y));
      color+=dawn*.29*bell(35.*(y-.019));
      float trail=bell(3.8*(x-moon.x+.23*wave.z+.11*swell.x*sin(11.*h)));
      float trail2=bell(6.7*(x-small.x+.228*wave.y));
      float crestLight=bell(5.24*(ripple-.36));
      vec3 sea=.011*dye[0]+night+color*(.38+.34*glint)*exp(-.72*h);
      sea+=(trail*dye[2]+trail2*dye[0])*(.08+crestLight*(.76+.81*lightLevel.w))*(.33+.77*glint);
      sea+=dye[0]*(.046+.118*lightLevel.y)*crestLight*bell(3.81*sin(9.*h-2.71*t));
      return mix(color,sea,watery)+.004*(hash21(xy*378.34)-.5);
    }
  `
  );
  w.updates.push(() => {
    const t = w.time,
      v = w.movement.pose;
    w.view(
      [0.12 * Math.sin(0.14 * t), 0.47 + 0.126 * v[5], 0.23 * v[6]],
      [0.36 * v[4], 0.87 + 0.23 * v[7], -6.1],
      42 + 4 * v[6],
      1.13
    );
  });
  return w;
}
