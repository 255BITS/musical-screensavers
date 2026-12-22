import * as T from 'three';
import { clamp } from '../random.js';
import { voyage, jet, lantern } from './encounters.js';
import { studio, sheet, scatter, additive } from './stage.js';
import { water, globe, normals } from './ocean.js';
import { dreamGLSL, figures, omens } from './dream.js';

// The same growth ratio controls the coil and the width of its opening.
// At each turn the inner edge just meets the previous whorl.
const shell = /* glsl */ `
  const float growth=.168;
  const float sweep=6.48*pi;
  vec3 chamber(float u,float v){
    float a=(u-1.)*sweep;
    float theta=a-1.123;
    float radius=2.106*exp(growth*a);
    float breadth=radius*(1.018-2./(1.+exp(tau*growth)));
    float rim=.056*bell(121.*(u-.994));
    float ribs=.016*sin(a*24.+.47*sin(v))*smoothstep(.56,.95,u);
    vec2 q=turn(theta)*vec2(radius+cos(v)*(breadth+rim+ribs),0.);
    return vec3(q,(breadth*1.26+rim+ribs)*sin(v));
  }
`;

const lacquer = /* glsl */ `
  vec3 n=viewNormal(at),eye=normalize(cameraPosition-at);
  vec3 key=normalize(vec3(.46,.77,.63));
  float facing=sat(dot(n,eye));
  float light=.32+.72*sat(dot(n,key));
  float gloss=pow(sat(dot(n,normalize(key+eye))),37.);
  float rim=sq(1.-facing);
  float x=st.x,v=st.y*tau;
  float a=(x-1.)*sweep;
  vec2 path=vec2(a,cos(v));
  vec4 tide=fieldAt(neuralA,field1,16,path*vec2(1.18,1.63)+salt+.08*swift);
  vec4 grain=fieldAt(neuralB,field3,8,vec2(1.61*a,2.11*sin(v))-.088*swift);
  // Mineral growth lines remain fixed. The nacre changes specular
  // color as the animal rolls and two moving reflections cross.
  float branch=noise(vec2(a*4.,4.*cos(v)+.29*a)+salt);
  float band=.26*sin(1.23*a)+.058*cos(4.*v)+.181*branch-.128*cos(v)
    +.091*noise(vec2(a*19.,cos(v)*7.)+salt);
  float theta=28.33*(a+band*.47)+salt;
  float stripes=sin(theta)+.34*sin(2.37*theta+.42*branch)+.36*noise(path*vec2(23.,7.)+salt);
  float feather=smoothstep(.31,.86,cos(v)*.49+.41+.16*branch);
  float stain=smoothstep(1.07-1.26*feather,1.24-1.26*feather,stripes);
  float small=sin(169.*a+7.*cos(v)+1.4*branch);
  float rough=fbm(vec2(a*13.,52.*cos(v))+.31*branch);
  float speck=noise(vec2(a*86.,96.*cos(v))+.32*small);
  float chalk=.77+.26*rough+.071*small+.108*speck;
  vec3 porcelain=vec3(1.,.827,.574)*chalk;
  vec3 lacquer=mix(vec3(.151,.021,.009),dye[0],.32+.47*rough);
  vec3 pigment=mix(porcelain,lacquer,stain*smoothstep(.013,.112,-a));
  float shimmer=.5+.5*cos(11.8*dot(eye,n)+2.56*tide.x+2.91*grain.y+1.38*wash.z+.61*swift+.53*inflect.z+1.76*strain().z*cos(v));
  vec3 pearl=mix(dye[1],dye[2],shimmer);
  float interior=1.-smoothstep(.08,.79,cos(v)*.53+.46);
  pigment=mix(pigment,mix(vec3(.55,.42,.38),pearl,.49)*chalk,interior*.81);
  float seam=smoothstep(.49,1.,abs(cos(v)));
  pigment*=1.-.76*seam;
  float wave=bell(4.*sin(1.21*a-1.2*swift+.73*tide.z));
  float sheen=(.27+.25*mass.y+.28*punch.z)*wave;
  float shadow=smoothstep(.76,1.,x);
  vec3 lighted=pigment*(light+.1*grain.x+.16*wash.x+.12*mass.y)*(.46+.54*smoothstep(.2,.89,x));
  lighted+=pearl*(.17*rim+.48*sheen*interior+.78*gloss*(.57+lightLevel.w)+.064*tide.z);
  lighted*=.49+.47*facing;
  float edge=bell(115.*(x-.993));
  lighted+=vec3(.48,.26,.061)*edge*(.57+.38*glintHit.z);
  lighted+=vec3(.073,.11,.19)*(1.-shadow)*(.83+.37*shimmer);
  lighted=mix(lighted,vec3(.071,.017,.013),.68*bell(216.*(x-.988)));
  // The shell turns to stained glass as current washes over it.
  // Bow the partitions toward the lip. Each ring of 12 plays the spectrum.
  float glass=smoothstep(.05,.83,lantern+.21*sin(1.6+.32*a));
  float radial=cos(v);
  float septum=-a*2.42+.422*sq(radial)+.156*radial;
  float number=floor(septum);
  float within=fract(septum);
  float wall=1.-smoothstep(.011,.049+.44*fwidth(septum),min(within,1.-within));
  float level=beat(int(number+48.));
  float iridescence=.5+.43*cos(.68*number+1.9*tideOut.z+2.14*tide.y);
  vec3 gem=mix(dye[1],dye[2],iridescence);
  vec3 glassColor=vec3(.008,.019,.052)+gem*(.109+.099*facing+.58*level+.15*wave);
  glassColor*=.34+.66*sin(pi*within);
  glassColor=mix(glassColor,vec3(.784,.607,.341)+.42*gem,wall*(.69+.22*level));
  glassColor+=.52*gloss*pearl+.051*chalk;
  float mask=glass*smoothstep(.49,1.23,-a)*(1.-smoothstep(.61,1.,abs(radial)));
  // Color runs along growth lines on the outside and follows the ribs
  // inside. Short notes move the reflection while the shell coasts.
  float glint=dot(glintHit,vec4(.23,.27,.21,.29));
  float chine=bell(2.6*(stripes-.37))*smoothstep(.06,.45,-a);
  float flash=mix(chine,.21+.79*wall,mask)*(.31+.69*facing);
  lighted=mix(lighted,glassColor,.92*mask);
  lighted+=mix(gem,pearl,.62)*flash*(.197*glint+.078*inflect.y+.048*inflect.x);
  gl_FragColor=vec4(lighted,1.);
`;

const skin = /* glsl */ `
  vec3 n=viewNormal(at);
  float shade=.11+.81*sat(dot(n,normalize(vec3(.34,.84,.52))));
  float rim=1.-sat(dot(n,normalize(cameraPosition-at)));
  vec2 uv=vec2(atan(paint.x,paint.z)*4.57,paint.y*7.43);
  float patchy=fbm(uv+salt);
  float scale=noise(uv*5.12+.78*patchy);
  float blot=smoothstep(.52,.66,patchy+.098*scale);
  float sparkle=smoothstep(.65,.79,scale);
  vec3 c=mix(vec3(.78,.28,.101),dye[0],blot);
  c=mix(c,vec3(.934,.65,.39),.67*sparkle);
  c*=shade*(.79+.32*patchy+.13*mass.x);
  c*=.51+.49*smoothstep(.01,.72,paint.x+.46);
  c+=vec3(1.,.79,.47)*.29*pow(sat(dot(n,normalize(vec3(.09,.52,.94)))),23.);
  c+=dye[2]*sq(rim)*.22;
  gl_FragColor=vec4(c,1.);
`;
// Two of them share a name. At a peak Captain Nemo's boat
// (training/figures/submarine.py) comes out of the dark with its windows lit,
// finds the animal in its lamp, and slips away behind the shell.
function namesake(w, facing) {
  figures(w, ['submarine']);
  omens(w, { rest: 37, first: 16, rise: 2.8, hold: 9.6, fall: 3 });
  const code = /* glsl */ `
    const float way=${(-facing).toFixed(1)};
    vec3 inView(vec2 q,float near){
      mat4 v=modelViewMatrix;
      return cameraPosition+q.x*vec3(v[0][0],v[1][0],v[2][0])+q.y*vec3(v[0][1],v[1][1],v[2][1])+near*vec3(v[0][2],v[1][2],v[2][2]);
    }
    // From the drawing to the plane of the picture, nose a little down.
    vec2 craft(vec2 q){
      float t=omen.y;
      q=turn(.02-.07*sin(.42*t+.6))*q*3.75;
      return vec2(way*(q.x-12.6+.86*t),q.y+3.25+.22*sin(.5*t));
    }
  `;
  // The hull: soft iron, lit from the surface.
  scatter(
    w,
    1500,
    /* glsl */ `
    if(omen.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,99.);}
    else{
      vec2 q=dream(0,latent(0,id*3.731,.3*clock));
      if(abs(q.y)<.31&&q.x>-.8&&q.x<.9)q.y*=.95*sqrt(fract(id*.4421));
      p=inView(craft(q),-17.3);
      size=(q.x<-.62||q.y>.32?.2:.42)*(.7+.5*fract(id*.311));
      paint=mix(vec3(.004,.02,.045),vec3(.05,.17,.2),smoothstep(-.2,.34,q.y+.06*sin(id)));
      alpha=.36*sq(omen.x);
    }
  `,
    {
      glow: false,
      order: -3,
      code: dreamGLSL + code,
      fragment: 'float r2=dot(st,st);gl_FragColor=vec4(paint,alpha*smoothstep(1.,.2,r2));',
    }
  );
  // Rivets, portholes and what the screw stirs up.
  scatter(
    w,
    7000,
    /* glsl */ `
    if(omen.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,99.);}
    else{
      float t=omen.y,hot=fract(id*.61803),late=.4*fract(id*.7548);
      float here=smoothstep(late,late+.6,omen.x);
      if(idx<6200){
        vec2 q=dream(0,latent(0,id,.5*clock));
        // Four round windows, the saloon first.
        float room=min(min(length(q-vec2(.291,-.019))-.145,length(q-vec2(-.039,-.01))-.075),
          min(length(q-vec2(-.252,-.01))-.065,length(q-vec2(-.446,-.01))-.055));
        float lamp=1.-smoothstep(.0,.03,room);
        float lit=smoothstep(1.6,3.4,t+.8*q.x)*omen.x;
        if(q.x<-.865)q.y*=cos(7.*t);
        float back=smoothstep(-.1,.3,q.y);
        paint=mix(mix(vec3(.12,.42,.52),vec3(.55,.95,1.),back*hot),vec3(1.,.55,.24),.45*step(.6,fract(id*.387)));
        paint=mix(paint,vec3(1.,.7,.27)*(1.2+.5*punch.x),lamp*lit);
        q+=(1.-here)*.35*vec2(sin(id+t),cos(1.7*id+t));
        p=inView(craft(q),-17.);
        size=.036*(.65+.7*hot)*(1.+.5*lamp*lit);
        // A few grains always miss the drawing. The mast ends at .56.
        alpha=here*mix(.42+.3*back,.95,lamp*lit)*step(q.y,.6);
      }else if(idx<6240){
        // The glow of the windows in the water.
        float k=mod(id,4.);
        vec2 q=k<1.?vec2(.291,-.019):vec2(k<2.?-.039:k<3.?-.252:-.446,-.01);
        p=inView(craft(q),-16.9);
        size=k<1.?1.5:.7;
        paint=vec3(1.,.6,.2);
        alpha=.022*sq(omen.x)*smoothstep(2.,4.,t)*(1.+.6*punch.x);
      }else{
        float age=fract(.3*clock+id*.618);
        p=inView(craft(vec2(-.95-.85*age,.2*sin(id)*(.4+age)))+vec2(0.,1.5*age*age),-17.);
        size=.02+.07*pow(hot,5.);
        paint=vec3(.5,.9,1.);
        alpha=here*falloff(age)*(1.-age)*.7;
      }
    }
  `,
    { points: true, order: -2, code: dreamGLSL + code }
  );
  // The lamp in the bow feels its way to the animal.
  sheet(
    w,
    1,
    1,
    30,
    /* glsl */ `
    if(omen.x<=0.){p=vec3(0.,0.,99.);alpha=0.;}
    else{
      float t=omen.y,found=smoothstep(3.2,6.,t);
      vec3 bow=inView(craft(vec2(.95,0.)),-17.);
      vec3 goal=mix(vec3(way*-5.5,-4.6,-1.),vec3(way*1.2+.3*sin(.6*t),.7,2.1),found);
      vec3 axis=goal-bow;
      vec3 side=normalize(cross(axis,cameraPosition-bow));
      p=bow+axis*st.y+side*(2.*st.x-1.)*mix(.07,1.75,st.y);
      alpha=sq(omen.x)*smoothstep(2.,3.4,t);
    }
  `,
    {
      order: 4,
      material: additive,
      code: 'uniform vec4 omen;' + code,
      fragment: /* glsl */ `
    float edge=sq(1.-sq(2.*st.x-1.));
    float dust=.75+.5*noise(vec2(5.*st.x,16.*st.y-1.2*clock));
    gl_FragColor=vec4(vec3(1.,.86,.56),alpha*edge*dust*(.6*exp(-5.*st.y)+.2)*(1.-smoothstep(.72,1.,st.y)));
  `,
    }
  );
}

export function nautilus(models, seed) {
  const w = studio(models, seed, 'nautilus', { bloom: 0.11, exposure: 0.98 });
  w.palette([0xcb4116, 0xe65199, 0x39f2ed], [0xb91c14, 0x3a91ff, 0x6afae2], [0xbc4517, 0x557edf, 0xffb26c]);
  water(w, true);
  const path = voyage(w.design);
  const { facing, depth, lead, turn } = path;
  namesake(w, facing);
  w.uniforms.breath = { value: 0 };
  w.uniforms.lantern = { value: 0 };
  const animal = new T.Group();
  animal.scale.x = facing;
  w.scene.add(animal);
  const parent = {
    parent: animal,
    finish: /* glsl */ `
    // Blue scatter and light absorbed between the camera and the smaller
    // animal. Stay in linear light so neither the eye nor shell blows out.
    vec3 mist=vec3(.005,.039,.111)+vec3(.012,.03,.05)*smoothstep(0.,4.,at.y);
    vec3 farColor=mist+vec3(.19,.38,.51)*gl_FragColor.rgb;
    gl_FragColor.rgb=mix(gl_FragColor.rgb,farColor,smoothstep(1.8,3.22,-at.z));
  `,
  };
  sheet(
    w,
    1,
    416,
    96,
    /* glsl */ `
    p=chamber(st.x,tau*st.y);
  `,
    { ...parent, code: shell, fragmentCode: normals + shell + 'uniform float lantern;', fragment: lacquer }
  );
  // The pearl lip of the shell, the exposed hood, the hollow siphon.
  sheet(
    w,
    1,
    80,
    10,
    /* glsl */ `
    float a=tau*st.x, phi=tau*st.y;
    p=chamber(1.,a)+.047*vec3(cos(a)*cos(phi)*.42+sin(phi),-cos(a)*cos(phi),sin(a)*cos(phi));
  `,
    {
      ...parent,
      code: shell,
      fragmentCode: normals,
      fragment: /* glsl */ `
    float q=.5+.5*viewNormal(at).y;
    gl_FragColor=vec4(mix(dye[1],vec3(1.,.91,.73),q)*(.79+.4*sq(q)),1.);
  `,
    }
  );
  // Recessed umbilicus inside the aperture, dark even at grazing angles.
  sheet(
    w,
    1,
    84,
    16,
    /* glsl */ `
    vec3 q=chamber(.997,st.x*tau);
    p=mix(chamber(.997,0.)*.5+chamber(.997,pi)*.5,q,st.y);
    p.xy-=vec2(.41,.16)*(1.-st.y);
  `,
    {
      ...parent,
      code: shell,
      fragment: 'gl_FragColor=vec4(vec3(.029,.009,.012)+vec3(.26,.134,.076)*pow(st.y,6.),1.);',
    }
  );
  sheet(
    w,
    1,
    64,
    40,
    /* glsl */ `
    vec3 v=orb(st);
    paint=v;
    vec3 q=v*vec3(1.091,.87,.967);
    q.xy=turn(.31)*q.xy;
    p=vec3(1.23,-1.68,0.)+q;
  `,
    { ...parent, code: globe, fragmentCode: normals, fragment: skin }
  );
  sheet(
    w,
    1,
    74,
    34,
    /* glsl */ `
    vec3 q=orb(st); paint=q;
    float width=.78-.24*q.x;
    float h=.34+.19*(1.-q.x);
    q*=vec3(1.27,h,width);
    q.xy=turn(-.173)*q.xy;
    p=vec3(1.43,-1.014,0.)+q;
  `,
    { ...parent, code: globe, fragmentCode: normals, fragment: skin }
  );
  sheet(
    w,
    1,
    32,
    24,
    /* glsl */ `
    vec3 q=orb(st);paint=q;
    p=vec3(1.76+.048*breath,-2.23,0.)+q*vec3(.77+.084*breath,.253+.052*mass.x-.038*breath,.37-.048*breath);
    p.y-=.048*(1.+q.x)*breath;
  `,
    { ...parent, code: globe + 'uniform float breath;', fragmentCode: normals, fragment: skin }
  );
  // Dark aperture with a reflective collar. Its dimple, spots and broad
  // highlight all rotate with the eye and catch different parts of a note.
  sheet(
    w,
    2,
    48,
    32,
    /* glsl */ `
    float side=idx==0?1.:-1.;
    vec3 v=orb(st);paint=v;
    p=vec3(1.59,-1.49,side*.778)+v*vec3(.34,.336,.241);
  `,
    {
      ...parent,
      code: globe,
      fragment: /* glsl */ `
    vec2 q=paint.xy+vec2(.048*sin(.87*swift),.061*movement.x);
    float r=length(q),a=atan(q.y,q.x);
    float spokes=.5+.5*sin(58.*a+1.4*sin(7.*a)+4.6*r);
    vec3 c=mix(vec3(.079,.026,.018),vec3(.83,.47,.14),.24+.54*spokes+.17*punch.y);
    c=mix(c,vec3(.46,.16,.061)*(.37+.37*spokes),smoothstep(.71,.88,r));
    c=mix(c,vec3(.009,.006,.004),bell(27.*(r-.804)));
    c=mix(vec3(.002,.002,.006),c,smoothstep(.383,.419,r-.036*mass.x));
    c+=dye[2]*.23*bell(20.*(r-.49));
    c+=vec3(1.)*1.16*bell(10.2*length(q-vec2(.13,.215)));
    gl_FragColor=vec4(c,1.);
  `,
    }
  );
  // Thin, tapering tentacles with secondary feelers on either side.
  sheet(
    w,
    62,
    49,
    6,
    /* glsl */ `
    float x=st.x,a=tau*st.y;
    float phi=tau*fract(id*.618);
    float height=.29+.55*fract(id*.341);
    float power=beat(idx);
    // First draw the tentacles back into the hood on a jet, then
    // spread a sector of feelers and coil the fine ends.
    vec3 fans=chordAt(x,phi/tau);
    float fan=.77+.28*A.y+.07*mass.x+.12*power+.32*fans.y*x+.23*strain().y*x;
    float time=swift*(.97+.17*sin(id))+.85*C.w+phi;
    float wave=sin(time-6.47*x+.77*D.z);
    float r=(.16+.46*x+.53*x*x)*height;
    float stretch=1.67+.64*C.x+.38*A.z+.16*movement.x+.104*breath-.36*fans.x;
    float curl=smoothstep(.43,1.,x)*(.16+.11*C.w);
    float angle=7.7*x+1.87*fans.z-2.82+.74*D.w+.62*sin(time*.74);
    vec2 feel=vec2(cos(phi),sin(phi));
    float width=(.047+.016*E.z)*(.14+pow(1.-x,.76));
    p=vec3(1.74+stretch*x+curl*(cos(angle)-.67),
           -1.62+fan*feel.x*r+.19*x+.17*wave*x+curl*sin(angle)+.16*x*wash.y+.28*x*x*sin(.86*swift+.73*C.z),
           .73*feel.y*(r+.44)+.14*x*cos(6.7*x-time));
    p.yz+=vec2(cos(a),sin(a))*width;
    paint=vec3(B.y,F.x,power);
  `,
    {
      ...parent,
      code: 'uniform float breath;',
      fragmentCode: normals,
      fragment: /* glsl */ `
    vec3 n=viewNormal(at);
    float gleam=.45+.45*n.y;
    float spots=.5+.5*sin(34.*st.x+2.3*paint.x);
    vec3 c=mix(vec3(.59,.133,.065),vec3(.92,.66,.37),.12+.53*spots+.28*paint.x);
    c*=.46+.67*gleam+.22*lightLevel.y+.31*paint.z;
    c+=dye[1]*smoothstep(.61,1.,st.x)*(.28+.34*paint.y+.26*glintHit.z);
    gl_FragColor=vec4(c,1.);
  `,
    }
  );
  scatter(
    w,
    127,
    /* glsl */ `
    float age=fract(id*.357+swift*(.04+.015*sin(salt+id)));
    p=vec3(9.27*A.x+2.2*C.z+.32*sin(.81*swift+id),age*11.-5.5,-4.+4.51*F.y);
    size=.025+.16*pow(fract(id*.1473),4.);
    paint=mix(dye[2],vec3(.63,.9,.96),.65);
    alpha=(.23+.24*D.w+.17*lightLevel.z)*falloff(age);
  `,
    {
      fragment: /* glsl */ `
    float r=length(st);
    gl_FragColor=vec4(paint,alpha*(exp(-19.*abs(r-.81))+.87*exp(-28.*dot(st-.47,st-.47))));
  `,
    }
  );
  // Ribbons of kelp at two depths frame the open water.
  sheet(
    w,
    76,
    26,
    4,
    /* glsl */ `
    float t=st.x,k=st.y*2.-1.;
    float side=idx%2==0?-1.:1.;
    float near=idx%4<2?1.:0.;
    float tip=.7+2.9*fract(id*.612)+.39*A.y;
    float sway=.093*swift+.62*id+.42*C.w;
    float length=tip*t;
    float width=(.08+.09*fract(id*.891))*sin(pi*pow(t,.7))*(.86+.14*sin(24.*t));
    float leaf=sin(9.*t+.69*swift+id+.72*B.z);
    p=vec3(side*(6.74-2.56*near+1.51*C.x+.69*cos(3.72*t+sway)+.47*t*A.w)
         +.21*t*leaf+width*k,
         -5.13+1.41*near+length,
         -3.34+4.84*near+.86*E.z+.27*leaf);
    paint=vec3(t,near,D.z);
  `,
    {
      fragment: /* glsl */ `
    float vein=bell(31.*(st.y-.5));
    float value=.48+.29*sin(13.*st.x+swift+paint.z)+.27*vein+.17*punch.y;
    vec3 color=mix(vec3(.005,.041,.078),vec3(.002,.009,.026),paint.y);
    color+=dye[2]*.039*sq(paint.x)*value;
    gl_FragColor=vec4(color*(.73+.61*value),1.);
  `,
    }
  );
  // Only the group transform differs. Share the geometry and shader
  // programs and draw the little one beyond the large animal's focal plane.
  const smaller = path.companion ? animal.clone() : null;
  if (smaller) {
    smaller.scale.set(-0.417 * facing, 0.417, 0.417);
    w.scene.add(smaller);
  }
  w.updates.push(() => {
    const t = w.time,
      v = w.movement.pose,
      m = w.movement.response;
    const { glide, tilt, lift, breath } = jet(path, t, m.tideIn);
    w.uniforms.breath.value = breath + 0.84 * w.stroke.at(0, 0.04);
    // The lamp of the boat wakes the chambers inside the shell.
    const [seen, age] = w.uniforms.omen.value;
    const found = seen * seen * clamp((age - 5) / 1.6);
    w.uniforms.lantern.value = lantern(path, t, m.tideOut) * (1 - found) + 1.12 * found;
    animal.position.set(
      facing * (-0.84 + 0.45 * Math.sin(0.26 * t) + 0.27 * v[8] + glide + lead),
      0.676 + 0.158 * Math.sin(0.47 * t + 0.51 * v[10]) + 0.11 * m.mass[0] + lift,
      0.54 * depth
    );
    animal.rotation.set(
      0.13 * v[5] + 0.12 * Math.cos(0.217 * t),
      facing * (-0.124 + 0.29 * Math.sin(0.234 * t) + 0.226 * v[7] + 0.46 * turn),
      facing * (0.182 + 0.118 * Math.sin(0.26 * t) + 0.072 * v[9] + tilt + 0.22 * turn)
    );
    if (smaller) {
      const u = t * 0.72 + 2.46;
      const follower = jet(path, u, m.tideOut);
      const narrow = Math.max(0, Math.min(1, (1.61 - w.camera.aspect) * 3.125));
      smaller.position.set(
        facing * (4.96 - 1.32 * narrow - 0.43 * Math.sin(0.34 * u) - follower.glide + 0.49 * lead),
        // The boat needs its corner. It dives out of the way, and comes back.
        3.02 + 0.5 * narrow + 0.31 * Math.cos(0.41 * u) + follower.lift - 0.21 * v[9] - 4.1 * seen,
        -3.68 + 0.28 * Math.cos(0.24 * u)
      );
      smaller.rotation.set(
        0.12 * v[6],
        facing * (0.31 + 0.263 * Math.sin(0.47 * u)),
        facing * (-0.21 + 0.23 * Math.sin(0.38 * u) + follower.tilt)
      );
    }
    w.view(
      [0.81 * v[4], 0.36 * v[5], 8.81 + 0.36 * v[6]],
      [0.17 * v[4], 0.03 + 0.19 * v[5], 0.12],
      43 + 0.94 * v[7],
      1.29
    );
  });
  const coil = new T.Vector3();
  w.hero = () => ({
    at: animal.localToWorld(coil.set(-0.15, -0.45, 0)).toArray(),
    radius: 2.12,
    turn: animal.rotation.z,
  });
  return w;
}
