import * as T from 'three';
import { clamp, mix } from '../random.js';
import { studio, backdrop, scatter, sheet, additive } from './stage.js';
import { satellites, transit } from './encounters.js';
import { heavens } from './sky.js';
import { omens } from './dream.js';
import { recording, watcher, recordGLSL, pitch } from './rings-record.js';

export function rings(models, seed) {
  const w = studio(models, seed, 'rings', { bloom: 0.093, exposure: 0.885 });
  const [, body] = w.palette(
    [0x614162, 0xf29e6e, 0xffedaf],
    [0x213071, 0x46c2da, 0xd0f4ff],
    [0x633468, 0xdb7393, 0xffdeb3],
  );
  // The iris has the color that the clouds do not have.
  const irises = {
    0xf29e6e: [0x0fae9c, 0xd9ff8a],
    0x46c2da: [0xf0761a, 0xffe06a],
    0xdb7393: [0x3a62e8, 0x9dfff0],
  };
  w.uniforms.iris = { value: irises[body].map((c) => new T.Color(c)) };
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const route = satellites(w.design);
  w.uniforms.cyclone = {
    value: new T.Vector4(route.latitude, route.width, route.longitude, route.circulation),
  };
  const lunar = (w.uniforms.lunar = { value: new Float32Array(4) });
  recording(w, route, still);
  const { needle } = w.uniforms;
  const at = (angle, r, y) => {
    const { x: c, y: s } = plane;
    const out = r * Math.sin(angle);
    return [c * out - s * y, s * out + c * y, r * Math.cos(angle)];
  };
  watcher(
    w,
    route,
    [
      () =>
        at(
          Math.atan2(lunar.value[0], lunar.value[2]),
          Math.hypot(lunar.value[0], lunar.value[2]),
          lunar.value[1],
        ),
      () => at(needle.value.x, needle.value.y, 0),
    ],
    still,
  );
  const omen = omens(w, { rest: 44, first: 20, rise: 4.5, hold: 12.5, fall: 4.5 });
  // Ray-sphere intersections let the ring system cast a moving shadow
  // on the clouds, and let the planet eclipse individual ringlets.
  const equator = `
    uniform vec4 lunar,needle;
    vec3 center(vec4 satellite,vec3 pole) {
      return vec3(pole.y,-pole.x,0.)*satellite.x+pole*satellite.y+vec3(0.,0.,satellite.z);
    }
    float shade(vec3 delta,vec3 light,float r) {
      float axial=dot(delta,light);
      float width=.02+.011*max(axial,0.);
      return smoothstep(0.,.13,axial)*(1.-smoothstep(r-width,r+width,length(cross(delta,light))));
    }
    vec3 axis(){
      vec2 x=turn(-.36+.29*movement.w+.1*cos(swift*.15))*vec2(0.,1.);
      return vec3(x,0.);
    }
    vec4 stylus(){return vec4(sin(needle.x)*needle.y,.03+needle.z,cos(needle.x)*needle.y,.105);}
    float hit(vec3 origin,vec3 dir,float r) {
      float h=dot(dir,origin), g=h*h+r*r-dot(origin,origin);
      return g<0.?1e3:-h-sqrt(g);
    }
  `;
  backdrop(
    w,
    `
    ${heavens}
    ${equator}
    ${recordGLSL}
    ${watching}
    uniform vec4 cyclone,omen;
    // Two scales of impact basin. Keep the mineral grain locked to
    // the rock, with a changing glimmer in the icy seams on its dark side.
    float crater(vec2 q){
      vec2 tile=floor(q);
      vec2 d=fract(q)-.5+.284*(vec2(hash21(tile),hash21(tile+6.24))-.5);
      float size=.062+.224*pow(hash21(tile-7.11),2.);
      float r=length(d)/size;
      float inner=1.-smoothstep(.5,1.,r);
      return .44*bell(6.1*(r-1.02))-.39*inner+.17*inner*dot(d,vec2(.77,.64))/size;
    }
    vec3 stone(vec3 n,vec3 ray,vec3 centerPt,vec3 sun,bool inner){
      vec2 rock=vec2(atan(n.x,n.z),asin(clamp(n.y,-1.,1.)));
      vec2 q=rock*vec2(1.1,1.74)+salt+vec2(swift*.082,0.);
      float ridges=fbm(q*4.1);
      float ancient=crater(q*2.9)+.48*crater(q*8.1);
      float face=sat(dot(n,-ray));
      vec3 slate=mix(vec3(.173,.109,.097),vec3(.906,.882,.71),sat(ridges+.45*ancient));
      vec3 ice=mix(slate,dye[2],inner?.46:.17);
      float day=dot(sun,n)+.069*ancient;
      float night=shade(-centerPt,sun,2.21);
      ice*=max(.154,.7+.53*ridges+.63*ancient);
      ice*=.032+.97*sat(day)*(1.-.94*night);
      float crack=bell(22.*(ridges-.62));
      vec4 rill=fieldAt(neuralB,field3,8,q+.19*tideOut.xy);
      ice+=dye[1]*(.01+.164*crack*(.47+.32*rill.w+.29*lightLevel.y))*(1.-smoothstep(-.53,.54,day));
      ice+=dye[2]*sq(1.-face)*(.046+.19*sat(day+.32));
      return ice;
    }
    float gravel(float r){
      float v=smoothstep(2.65,3.13,r)*(1.-smoothstep(5.43,5.51,r));
      v*=.22+.78*smoothstep(3.32,3.35,r);
      v*=1.-.91*smoothstep(4.31,4.34,r)*(1.-smoothstep(4.53,4.56,r));
      v*=1.-.62*bell((r-5.17)*91.);
      return v+.17*bell((r-5.72)*25.);
    }
    vec3 sky(vec3 ray,vec2 xy){
      vec3 eye=cameraPosition,Y=axis();
      vec3 sun=normalize(vec3(-1.,.7,.215+.43*lens.x));
      if(cyclone.x<0.)sun=reflect(sun,Y);
      vec3 space=heavens(ray)*.67;
      float halo=length(cross(eye,ray))-2.21;
      vec3 moon=center(lunar,Y),little=center(stylus(),Y);
      float t=hit(eye,ray,2.21);
      float big=hit(eye-moon,ray,lunar.w);
      float small=hit(eye-little,ray,.105);
      float v=-dot(Y,eye)/(dot(Y,ray)+1e-6);
      if(min(big,small)<t){
        t=min(big,small);
        vec3 centerPt=small<big?little:moon;
        space=stone(normalize(eye+t*ray-centerPt),ray,centerPt,sun,small<big);
      }else if(t<100.){
        vec3 pt=eye+ray*t;
        vec3 n=pt/2.21;
        float h=dot(n,Y);
        vec2 u=vec2(atan(dot(n,vec3(Y.y,-Y.x,0.)),n.z),h);
        float longitude=mod(u.x-cyclone.z+pi,tau)-pi;
        vec2 storm=vec2(.552*longitude,h-cyclone.x)/(cyclone.y*(1.+.7*gaze.x));
        float radius=length(storm);
        // The belts part and flow around the open eye, as water does round a
        // stone, and run in six straight stretches about the pole.
        vec2 rim=storm/vec2(1.32,1.02);
        h=cyclone.x+(h-cyclone.x)*(1.-.9*gaze.x/max(1.,dot(rim,rim)));
        h+=.017*smoothstep(.72,.88,abs(h))*(1.-smoothstep(.985,1.,abs(h)))*cos(6.*u.x+.3*swift);
        vec2 k=vec2(4.1*u.x+swift*.57+sin(14.*h),h*34.)+salt;
        vec4 eddy=fieldAt(neuralA,field2,8,k*.41);
        float cloud=fbm(k+eddy.xz*.47);
        // A middle note wrinkles the cloud belts from pole to pole.
        float curl=h+.039*(cloud-.5)+.008*eddy.y;
        curl+=.009*partAt(1.,.5+.5*h,u.x/tau)*(1.-h*h)*cos(4.*u.x);
        float swirls=.28*fbm(k*vec2(2.,3.)+.32*eddy.z);
        float layer=noise(vec2(salt,curl*24.+.5*swirls));
        float pigment=swirls+.48*layer+.13*cloud+.163*noise(vec2(curl*71.,salt))+.17*(1.-h*h);
        float diffuse=dot(n,sun);
        float pitchSun=dot(sun,Y);
        float scale=-dot(pt,Y)/(abs(pitchSun)<.0001?.0001:pitchSun);
        float shadow=scale>0.?gravel(length(pt+sun*scale)):0.;
        shadow=max(shadow,shade(moon-pt,sun,lunar.w));
        shadow=max(shadow,shade(little-pt,sun,.105));
        float edge=pow(1.-sat(dot(-ray,n)),3.7);
        // Carry a long-lived storm along the cloud belt. The curl carries
        // the same bands into the vortex before the eye becomes visible.
        // Low notes thicken a cloud belt. The planet itself stays in orbit.
        pigment+=.079*mass.x*sin(19.*h+2.83*longitude)+.051*lean.y;
        // Adjacent bands trade colour as the storm travels between them.
        vec3 material=ramp(sat(pigment),sin(23.*h+3.*longitude));
        if(radius<1.79){
          float edge=1.-smoothstep(1.06,1.76,radius);
          vec2 swirled=turn(cyclone.w*(5.62*bell(radius*1.12)+.447*edge))*storm;
          vec4 flow=fieldAt(neuralB,field3,8,swirled+.013*swift);
          vec2 ridge=vec2(3.7*swirled.x,15.*swirled.y)+.163*flow.yz+salt;
          float lace=fbm(ridge+.253*eddy.xz)+.117*eddy.y;
          float r=radius+.119*(lace-.5)+.032*flow.w;
          float rain=.244*noise(vec2(7.55*r+lace,salt))+.53*lace+.188;
          float wall=bell(12.1*(r-.717))+.69*bell(19.*(r-1.01));
          vec3 cloud=mix(dye[0],dye[2],sat(rain+.13*flow.y));
          cloud=mix(cloud,mix(vec3(.67,.189,.064),dye[1],.46)*(.43+rain),1.-smoothstep(.46,.789,r));
          cloud+=dye[2]*(.37*wall+.054*mass.y*edge);
          cloud*=.36+.64*smoothstep(.061,.228,r);
          material=mix(material,cloud,.83*edge);
          if(gaze.x>.004)material=lids(storm,material,swirled,lace);
        }
        vec3 base=material*(.007+(.068+.98*sat(diffuse))*(1.-.75*shadow));
        space=base+vec3(.008,.011,.029)+dye[2]*edge*(.05+.59*sat(diffuse+.34));
      }else space+=dye[2]*exp(-halo*15.)*(.19+.13*dot(sun,normalize(eye-ray*dot(ray,eye))));
      if(v>0. && v<t){
        vec3 pt=eye+v*ray;
        float r=length(pt);
        float pol=atan(dot(pt,vec3(Y.y,-Y.x,0.)),pt.z);
        vec3 ripple=chordAt((r-2.7)*.37,pol/tau);
        r+=(.051*ripple.x+.019*strain().x)*sin(3.*pol)+.037*ripple.y*cos(5.*r);
        float wide=fwidth(r);
        vec3 cut=cutAt(r,pol,wide)*vec3(vec2(1.-smoothstep(5.4,5.5,r)),1.);
        r+=${pitch.toFixed(3)}*cut.x;
        float dust=gravel(r);
        vec4 grain=fieldAt(neuralB,field1,16,vec2(r*21.,pol*1.24+swift*.13));
        float lines=noise(vec2(r*53.+.81*ripple.z+.16*grain.x+.62*inflect.z,salt));
        float broad=noise(vec2(r*11.,salt));
        float l=.29+.42*lines+.51*broad;
        int band=int(11.999*sat((r-2.7)/2.74));
        // Ripple the ice in five travelling arcs. As one catches light,
        // the next turns away, leaving the whole ring at a steady level.
        float wave=cos(5.*pol-.74*swift+2.3*r);
        float a=wave*(lightBand(band)+.47*lightLevel.z*bell(3.48*sin(r*6.-1.16*swift)));
        vec3 ice=mix(dye[1],dye[2],sat(.28+.55*broad+.36*grain.w+.24*a+.19*wash.x*wave));
        float occluded=(1.-smoothstep(2.09,2.27,length(cross(pt,sun))))*step(dot(pt,sun),0.);
        occluded=max(occluded,shade(moon-pt,sun,lunar.w));
        // Fine grooves shine only where they run square to the light. Two bright
        // wedges stand still while the disc turns under them.
        vec3 along=normalize(cross(Y,pt)),halfway=normalize(sun-ray);
        float across=dot(along,halfway);
        float sheen=(1.-occluded)*(.62*bell(5.2*across)+.5*bell(17.*across))*(.55+.75*lines);
        sheen*=(.3+.9*omen.x)*smoothstep(2.9,3.4,r);
        // The needle leaves the groove hot. It cools within a quarter of a turn.
        float hot=exp(-9.*cut.z);
        vec3 song=mix(dye[2],vec3(1.,.96,.88),.4+.6*hot)*cut.y*(1.15+3.4*hot)*mix(1.,.3,occluded);
        float far=length(pt-little);
        song+=vec3(1.,.83,.6)*(.028/(far*far+.02))*(.3+.7*mass.x)*disc.y;
        float glint=1.+.18*a+.099*wave*crest((r-2.7)*.37);
        // Dark vinyl under the grooves, so that the song can be read on it.
        ice*=mix(1.,.2,omen.x*(1.-.5*lines));
        float writing=smoothstep(4.,3.,cut.z);
        ice*=1.-.42*writing;
        space=mix(space,ice*(.25+lines*.4+.34*broad)*mix(1.,.071,occluded)*glint,sat(dust*l+.35*writing*omen.x));
        space+=mix(dye[2],vec3(1.),.35)*sheen*sat(dust)+song;
      }
      return space;
    }`,
  );
  // An outer halo of ice crystals. Discard those behind the sphere.
  scatter(
    w,
    17020,
    `
    float a=tau*fract(id*.980143)+swift*.031+.25*A.x+.12*C.y;
    float r=5.59+.147*A.z+.087*E.x+pow(hash21(vec2(id,salt)),6.)*2.56;
    vec3 Y=axis();
    p=vec3(Y.y,-Y.x,0.)*r*cos(a)+vec3(0.,0.,r*sin(a));
    p+=Y*(.21*partAt(2.,(r-5.4)*.37,a/tau)*cos(2.*a)+.063*C.w+.083*E.z+.056*A.y+.061*D.x*beat(idx));
    vec3 v=p-cameraPosition;
    vec3 lamp=normalize(vec3(-1.,.7,.215+.43*lens.x));
    float sun=dot(normalize(p),lunar.y<0.?reflect(lamp,Y):lamp);
    size=(.046+.023*B.x+.021*F.x)*(.54+.74*hash21(vec2(salt,id)));
    paint=mix(dye[1],dye[2],sat(.42+.58*D.x+.31*E.y));
    vec3 ray=normalize(v);
    float stop=min(hit(cameraPosition,ray,2.21),hit(cameraPosition-center(lunar,Y),ray,lunar.w));
    alpha=step(length(v),stop)*
      (.215+.17*sun+.19*lightBand(idx)+.106*B.y);
  `,
    { code: equator },
  );
  const plane = new T.Vector2(1, 0);
  w.updates.push(() => {
    const v = w.movement.pose;
    transit(route, w.time, false, lunar.value);
    const tilt = -0.36 + 0.29 * v[11] + 0.1 * Math.cos(0.15 * w.time);
    // At the peak we rise over the pole and see what the whole thing is.
    const above = omen.value.x * (still ? 0.45 : 1);
    const high = mix(0.35 + 0.07 * v[5] + 0.05 * Math.sin(w.time * 0.233), 1.2, above);
    const far = mix(11.3 + 1.1 * v[6], 15.2, above);
    const y = route.side * far * Math.sin(high);
    w.view(
      [-Math.sin(tilt) * y, Math.cos(tilt) * y, far * Math.cos(high)],
      [
        mix(0.83 * Math.sin(0.17 * w.time) + 0.69 * v[4], 1.5, above),
        route.side * mix(0.48 * v[7], 0, above),
        0,
      ],
      33.2,
      1.52,
    );
    plane.set(Math.cos(tilt), Math.sin(tilt));
  });
  grooves(w, route.side, plane);
  sparks(w, equator);
  arm(w, equator);
  w.hero = () => ({ at: [0, 0, 0], radius: 2.21, turn: -0.137 * w.time });
  return w;
}

// Splinters of ice fly from the needle, along the ring and up, harder on a beat.
function sparks(w, equator) {
  scatter(
    w,
    700,
    /* glsl */ `
    float hot=fract(id*.61803),lag=fract(id*.7548777),t=fract(lag+clock*(.35+.4*hot));
    vec4 tip=stylus();
    vec3 Y=axis(),U=vec3(Y.y,-Y.x,0.);
    vec3 out_=U*sin(needle.x)+vec3(0.,0.,cos(needle.x)),along=U*cos(needle.x)-vec3(0.,0.,sin(needle.x));
    float kick=.25+1.1*punch.x+.5*mass.x;
    p=center(tip,Y)+along*disc.x*(.08+t*(.5+1.1*hot)*kick)+out_*(hot-.5)*.7*t*kick
      +Y*(sin(pi*t)*.38*kick*fract(id*.4142));
    paint=mix(vec3(1.,.9,.7),dye[2],t);
    alpha=(1.-t)*(.1+.8*kick)*step(needle.z,.02);
    if(hit(cameraPosition,normalize(p-cameraPosition),2.21)<length(p-cameraPosition))alpha=0.;
    size=.011+.018*hot*hot;
  `,
    { points: true, order: 6, code: equator + 'uniform vec2 disc;' },
  );
}

// Seen from the pole the needle needs an arm. The tail of the little moon grows
// away from the sun, over the edge of the disc and out to the dark.
function arm(w, equator) {
  sheet(
    w,
    26,
    60,
    1,
    /* glsl */ `
    float grown=smoothstep(.12,.85,omen.x);
    if(grown<=0.){p=vec3(0.,0.,99.);alpha=0.;}
    else{
      float k=st.x,f=(id+.5)/26.;
      vec4 tip=stylus();
      vec3 Y=axis(),U=vec3(Y.y,-Y.x,0.);
      vec3 from=center(tip,Y),to=U*12.5-vec3(0.,0.,4.6)+Y*1.1;
      vec3 dir=to-from,side=normalize(cross(dir,Y));
      // An arm with the bend that every tone arm has, spread out like a tail.
      float s=k*grown;
      float open_=(f-.5)*(.05+.62*smoothstep(.1,1.,s));
      vec3 here=from+dir*s+side*(.62*sin(pi*s)*(1.-s)+open_+.02*sin(9.*s-3.*clock+id)*s)+Y*(.1+.5*sin(pi*min(1.,s*1.4)));
      float thin=.012+.03*fract(id*.618);
      vec3 across=normalize(cross(dir,here-cameraPosition));
      p=here+across*(st.y-.5)*thin*(1.+2.*s);
      float run=fract(s*1.7-clock*(.35+.3*fract(id*.618))+fract(id*.7548));
      paint=mix(mix(vec3(1.,.97,.9),dye[2],.5),dye[1],.7*s);
      alpha=grown*(1.-s)*(.34+.9*bell(5.*(run-.5))*(.3+mass.x))*(1.-.6*abs(2.*f-1.));
    }
  `,
    {
      code: equator + 'uniform vec4 omen;',
      order: 7,
      material: additive,
      fragment: 'gl_FragColor=vec4(paint,alpha*bell(3.2*(st.y-.5)));',
    },
  );
}

// An eye made of weather. The swirl of the storm is the iris, the belts of cloud
// are the lids, and the calm in the middle is the pupil.
const watching = /* glsl */ `
uniform vec4 gaze;
uniform vec3 iris[2];
vec3 lids(vec2 q,vec3 cloud,vec2 swirled,float lace){
  float open=gaze.x,x=q.x/1.34;
  float arch=pow(max(0.,1.-x*x),.72);
  float up=arch*mix(-.12,.98,open)-q.y,low=q.y+arch*mix(.02,.66,open);
  float gap=min(up,low)-.08*smoothstep(.9,1.02,abs(x));
  float aa=max(.012,fwidth(q.y)*1.2);
  // Brows of cloud: a bright roll at the rim, a dark crease behind it.
  float near=(1.-smoothstep(.8,1.04,abs(x)))*smoothstep(.02,.2,open);
  cloud*=1.-.6*near*bell(9.*(gap+.2));
  cloud+=dye[2]*.42*near*bell(15.*(gap+.045));
  if(gap<-aa)return cloud;
  vec2 round_=vec2(q.x*1.72,q.y);
  vec2 g=round_-vec2(gaze.y*1.15,gaze.z);
  float r=length(g)/.8,a=atan(g.y,g.x);
  // The white is high cloud with a trace of the swirl left in it.
  float vein=fbm(vec2(3.*swirled.x,9.*swirled.y)+salt);
  vec3 white=mix(mix(dye[2],vec3(1.),.22),dye[1],.62*smoothstep(.36,.72,vein))*(1.02-.42*x*x);
  // Fibers wind inwards. The angle wraps, so take the noise on a circle.
  vec2 on=vec2(cos(a+.8*r),sin(a+.8*r));
  float fiber=noise(on*13.+vec2(2.6*r,salt))*.6+noise(on*31.+salt+r)*.4;
  float folds=noise(on*3.+vec2(salt,5.*r-.25*swift));
  vec3 color=mix(iris[0]*.55,iris[1],smoothstep(.2,.86,fiber*.75+.55*(1.-r)*folds+.12*lightLevel.x));
  color=mix(color,iris[1]*1.15,bell(6.5*(r-gaze.w-.16))*(.35+.5*fiber));
  color*=1.-.86*smoothstep(.72,1.,r);
  // Lit from the upper left, the light falls through to the lower right.
  color*=.75+.75*sat(dot(g,vec2(.5,-.6)))+.25*lace;
  float soft=max(.03,1.6*aa);
  color=mix(vec3(.006,.004,.012),color,smoothstep(-soft,soft,r-gaze.w+.05*(fiber-.5)));
  vec3 ball=mix(color,white,smoothstep(-soft,soft,r-1.));
  // The lid throws a shadow, and the sun stands in the wet of the eye.
  ball*=mix(.32,1.,smoothstep(0.,.42,up));
  vec2 s=round_-vec2(gaze.y*1.02,gaze.z)-vec2(-.24,.27);
  ball+=vec3(1.,.97,.9)*1.5*(1.-smoothstep(.75,1.,length(s*vec2(1.,1.25))/.13));
  ball+=vec3(.7,.82,1.)*.35*bell(6.*(length(s-vec2(.47,-.56))));
  return mix(cloud,ball,smoothstep(-aa,aa,gap));
}
`;

// The title stands on the near side of the rings. The camera drifts, so look
// for the longest piece of a ringlet that is in the frame and nearly level, and
// follow it slowly. The letters rise out of the ice and face the audience: flat
// in the plane they would be foreshortened beyond reading.
function grooves(w, side, plane) {
  // Seen from above the outer edge is nearer, from below it is the inner one.
  const radii = side > 0 ? [5.3, 4.75, 4.2, 3.6, 3.1, 2.8] : [2.6, 2.9, 3.4, 4, 4.6];
  const steps = 48,
    reach = 1.5,
    tall = 0.12;
  const foot = new T.Vector3(),
    head = new T.Vector3(),
    next = new T.Vector3(),
    up = new T.Vector3();
  const on = (out, r, a) => out.set(plane.x * r * Math.cos(a), plane.y * r * Math.cos(a), r * Math.sin(a));
  // One em is the same part of the picture everywhere along the ringlet.
  const lift = (out, base, lean) => {
    const { matrixWorld, matrixWorldInverse, projectionMatrix } = w.camera;
    const deep = -out.copy(base).applyMatrix4(matrixWorldInverse).z;
    const size = (2 * tall * deep) / projectionMatrix.elements[5];
    return out
      .copy(base)
      .addScaledVector(up.setFromMatrixColumn(matrixWorld, 1), size * Math.cos(lean))
      .addScaledVector(up.setFromMatrixColumn(matrixWorld, 0), -size * Math.sin(lean));
  };
  const seat = { ring: 0, from: 0, to: 0, size: 0 };
  function search(r) {
    const { camera } = w;
    let best = { size: 0 },
      from = null,
      run = 0,
      x0 = 0,
      y0 = 0;
    for (let i = 0; i <= steps + 1; i++) {
      const a = Math.PI / 2 + reach * (1 - (2 * i) / steps);
      on(foot, r, a).project(camera);
      on(next, r, a - 0.03).project(camera);
      const steep = Math.abs(next.y - foot.y) / Math.max(1e-4, (next.x - foot.x) * camera.aspect);
      const good =
        i <= steps &&
        next.x > foot.x &&
        steep < 0.42 &&
        Math.abs(foot.x) < 0.9 &&
        foot.y > -0.72 + 0.25 * clamp((foot.x - 0.12) / 0.3, 0, 1) &&
        foot.y < 0.72 &&
        foot.y + 2 * tall < 0.96;
      if (good) {
        if (from === null) from = a;
        else run += Math.hypot((foot.x - x0) * camera.aspect, foot.y - y0);
        x0 = foot.x;
        y0 = foot.y;
      } else if (from !== null) {
        if (run > best.size) best = { size: run, from, to: a + (2 * reach) / steps };
        from = null;
        run = 0;
      }
    }
    return best;
  }
  const near = (a, b) => (seat.size ? a + (b - a) * 0.03 : b);
  w.perch = (k) => {
    if (!k) {
      let found = search(radii[seat.ring]);
      if (found.size < 1.5 || !seat.size) {
        const all = radii.map(search);
        const top = all.reduce(
          (i, v, j) => (v.size > all[i].size * (seat.size ? 1.25 : 1) ? j : i),
          seat.ring,
        );
        if (top !== seat.ring) seat.size = 0;
        seat.ring = top;
        found = all[top];
      }
      // A short stretch would make small letters. Then they float instead.
      if (found.size < (seat.size ? 1.05 : 1.3)) seat.size = 0;
      else {
        seat.from = near(seat.from, found.from);
        seat.to = near(seat.to, found.to);
        seat.size = found.size;
      }
    }
    if (!seat.size) return null;
    const a = seat.from + (seat.to - seat.from) * k,
      r = radii[seat.ring];
    on(foot, r, a);
    // A letter stands square on its piece of the line, whatever its slope.
    next.copy(foot).project(w.camera);
    on(head, r, a - 0.03)
      .project(w.camera)
      .sub(next);
    return [foot, lift(head, foot, Math.atan2(head.y, head.x * w.camera.aspect))];
  };
}
