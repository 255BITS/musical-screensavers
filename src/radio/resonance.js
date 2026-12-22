import * as T from 'three';
import { studio, backdrop, sheet, scatter, batch, additive } from './stage.js';
import { modes, resonators } from './encounters.js';
import { normals } from './ocean.js';
import { dreamGLSL, figures, omens } from './dream.js';

// Chladni modes on a hexagonal bed of beads. The rows are buried in
// darkness beyond the focal region. Near the camera each bead occupies
// four vertices and writes the depth of its curved surface.
export function cymatics(models, seed) {
  const w = studio(models, seed, 'cymatics', { bloom: 0.103, exposure: 0.988 });
  figures(w, ['nodal', 'violin']);
  omens(w, { rest: 38, first: 13, rise: 2.2, hold: 9.5, fall: 2.6 });
  w.palette(
    [0x152375, 0x19cedf, 0xff9676],
    [0x1c0969, 0xd63aa9, 0xffc44e],
    [0x140f49, 0x14eeb2, 0xffe6a4],
    [0x291b74, 0x8861ff, 0x64effa]
  );
  backdrop(
    w,
    `
    vec3 sky(vec3 ray,vec2 xy){
      float base=bell(3.41*(ray.y+.13));
      return vec3(.003,.004,.014)+dye[0]*.058+dye[1]*.042*base;
    }
  `
  );
  const pattern = modes(w.design);
  w.uniforms.modes = {
    value: new T.Vector4(pattern.petals, pattern.harmonic, pattern.overtone, pattern.center),
  };
  const beads = 144;
  const code = /* glsl */ `
    uniform vec4 modes;
    varying vec4 ball;
    varying vec3 metal;
  `;
  sheet(
    w,
    beads * beads,
    1,
    1,
    /* glsl */ `
    const float n=${beads}.;
    vec2 ij=vec2(mod(id,n),floor(id/n));
    vec2 pos=(ij+.5-.5*n+vec2(.5*mod(ij.y,2.),0.))*vec2(.168,.14549);
    float t=swift*.45;
    vec2 q=turn(.116*t+.23*movement.z)*pos*.62;
    float radius=length(q);
    vec4 form=fieldAt(neuralB,field1,16,q*.82+vec2(salt,.091*t));
    vec4 pulse=fieldAt(neuralA,field2,8,q*.61-.18*t);
    float phase=sin(.36*t+salt);
    // Reposition the nodes of the standing wave. The beads ride
    // across an antinode and the faster notes scatter them tangentially.
    vec3 crestWave=chordAt(.18*radius,atan(q.y,q.x)/tau);
    float m=modes.y+.053*crestWave.y+.47*phase+.16*wash.y;
    float k=modes.z+.38*cos(.42*t+.72*salt)+.22*lightLevel.y;
    // Alternate lobes bend toward and away from the nodal line.
    vec2 plane=q+.129*form.xy+.083*pulse.xy+.069*strain().xy*sin(1.3*q.yx+.52*t);
    float cym=cos(plane.x*m)*cos(plane.y*k)-cos(plane.x*k)*cos(plane.y*m);
    float angle=atan(q.y,q.x);
    float petals=cos(angle*modes.x-t*.37+.43*form.w);
    float concentric=sin(radius*3.43-2.33*t-.62*pulse.w+(.42+.31*strain().z)*petals);
    float timbre=.5+.49*sin(.62*t+salt+.35*movement.w+1.71*modes.w);
    float frequency=11.*sat(.47+.36*sin(angle+1.73*phase)+.17*sin(radius*.93-t));
    int side=int(floor(frequency));
    float amp=mix(beat(side),beat(side+1),fract(frequency));
    float standing=mix(cym*.73,concentric*(.57+.71*petals),.14+.73*timbre);
    float crest=bell(2.62*standing);
    float sheen=mix(lightBand(side),lightBand(side+1),fract(frequency));
    float amount=(.79+.18*lightLevel.x+.17*movement.y+.21*sheen)*(.512+.76*bell(.24*radius));
    // A wave crosses the plate in alternating lobes. The advancing
    // front displaces loose beads first on one slope, then the next.
    float skew=sin(3.*angle+.24*t+.32*form.y);
    float signal=sin(3.1*radius-2.5*t+.35*E.w+(.73+.27*crestWave.y+.48*(amp-sheen))*skew);
    pos+=vec2(-q.y,q.x)/(.38+radius)*(.041*crestWave.z*signal);
    float y=.16*crestWave.x*signal+standing*amount+(.116+.23*sheen)*signal+.041*A.z+.036*F.x+.16*form.w;
    // Raise one side of a standing ripple as its neighbour lands.
    float nod=.17*(amp-sheen)*skew+.21*(mass.x-lightLevel.x)*sin(angle+radius);
    y+=(nod+.32*mass.y*petals*bell(radius*.41))*smoothstep(.0,2.,radius);
    // Keep each sphere close to its cast size. Concentrate the
    // response in the bead's excursion and the angle of its reflection.
    float sphere=(.058+.007*crest+.005*B.w+.006*sheen)*(1.+.077*lightLevel.x);
    vec3 origin=vec3(pos.x+.027*C.x,y,pos.y+.032*D.y);
    float dist=-(viewMatrix*vec4(origin,1.)).z;
    float gate=smoothstep(.45,3.3,dist)*(1.-smoothstep(5.36,7.84,radius));
    float blend=.41+.53*standing+.077*form.z+.094*D.y+.16*signal+.097*wash.x;
    blend+=.28*sin(1.96*radius-t+.54*form.w)+.29*crest;
    float note=bell(4.7*(signal-.41))*(.19+.51*sheen+.61*lightLevel.z);
    float luminance=.61+.31*B.y+.19*sheen+.48*crest;
    paint=ramp(blend)*luminance;
    metal=mix(paint,dye[2],.74+.17*A.w)*(note+.17*glintHit.w*crest);
    ball=vec4(-dist,sphere,gate,y);
    p=origin+transpose(mat3(viewMatrix))*vec3(position.xy*sphere*2.08,0.);
  `,
    {
      code,
      fragmentCode: code + 'uniform mat4 projectionMatrix;',
      fragment: /* glsl */ `
      vec2 q=2.08*(st-.5);
      float r2=dot(q,q);
      if(r2>=1.||ball.z<.003)discard;
      vec3 n=vec3(q,sqrt(1.-r2));
      vec4 clip=projectionMatrix*vec4(0.,0.,ball.x+ball.y*n.z,1.);
      gl_FragDepth=clip.z/clip.w*.5+.5;
      float sun=sat(dot(n,vec3(-.43,.72,.54)));
      float top=bell(7.71*(n.y-.51*n.x-.47));
      float glint=bell(11.4*length(n.xy-vec2(-.29+.23*ball.w,.41)));
      float edge=pow(1.-n.z,2.);
      float shadow=smoothstep(-1.6,1.75,ball.w);
      vec3 c=paint*(.049+.73*sun*sun+.13*edge)*(.41+.79*shadow);
      c+=mix(dye[2],vec3(1.),.49)*(.136*top*sun+.79*glint);
      c+=paint*(.21*edge+.081*sq(n.y));
      c+=metal*(.58+.4*top+.24*edge);
      vec3 night=vec3(.003,.004,.014)+dye[0]*.058;
      c=mix(night,c,ball.z*(.59+.41*smoothstep(-19.,-3.,ball.x)));
      gl_FragColor=vec4(c,1.);
    `,
    }
  );
  w.updates.push(() => {
    const v = w.movement.pose,
      t = w.time;
    const theta = 0.069 * t * pattern.rotation + 0.28 * v[4] + w.design[8];
    const tilt = 0.896 + 0.366 * Math.sin(0.169 * t + 2.72 * w.design[9]) + 0.213 * v[5];
    const distance = 8.86 + 0.86 * v[6] + 0.45 * Math.sin(0.21 * t);
    const radius = Math.cos(tilt) * distance;
    w.view(
      [radius * Math.sin(theta), distance * Math.sin(tilt), radius * Math.cos(theta)],
      [0.41 * v[4], 0.091, 0.29 * v[5]],
      45 + 3.5 * v[6],
      1.12
    );
  });
  violin(w);
  w.hero = () => ({ at: [0, 0, 0], radius: 1.7, normal: [0, 1, 0], turn: 0.052 * w.time });
  return w;
}

// Chladni bowed the edge of his plates with a violin bow. At a peak the
// beads leap off this plate into a nodal flower, and the flower becomes the
// instrument itself. The outline and the neck are learned; the scene fills it,
// strings it, and draws a bow over it.
function violin(w) {
  const pose = /* glsl */ `
    vec3 hung(vec2 q,float near){
      vec3 right=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
      vec3 up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
      vec3 toward=vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]);
      q=turn(.2+.06*sin(.6*clock))*q*1.85;
      return toward*(3.+near)+right*q.x+up*(q.y+.1+.05*sin(1.1*clock));
    }
  `;
  // It stands clear of the plate behind it.
  sheet(w, 1, 1, 1, 'p=omen.x<=0.?vec3(0.,0.,99.):hung(position.xy*vec2(2.1,2.6),-.6);', {
    code: dreamGLSL + pose,
    fragmentCode: 'uniform vec4 omen;',
    order: 5,
    material: { transparent: true, depthWrite: false },
    fragment: `
    float r=length(st-.5)*2.;
    gl_FragColor=vec4(.003,.004,.014,.74*omen.x*(1.-smoothstep(.3,1.,r)));
  `,
  });
  scatter(
    w,
    5200,
    /* glsl */ `
    if(omen.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,99.);}
    else{
      float hot=fract(id*.61803), t=fract(id*.7548), n=float(idx%400);
      // Beads are painted in this order, so the bow comes last.
      int part=idx/400;
      float turnover=smoothstep(2.6,4.8,omen.y);
      vec2 flower=dream(0,latent(0,id*.47,.9*clock))*(.92+.07*sin(3.*clock));
      vec2 q; float bright=0., near=0., small=1., wood=0.;
      if(part<5){
        // The belly, filled between the learned edges.
        float y=mix(-.95,.13,t);
        float upper=.3*pow(max(0.,1.-sq((y+.03)/.175)),.35), lower=.385*pow(max(0.,1.-sq((y+.69)/.275)),.4);
        float wide=max(max(upper,lower),y<-.08&&y>-.55?.14:0.);
        float across=2.*hot-1.;
        q=vec2(wide*across,y);
        // Maple: long grain with a flame across it, and darker to the edge.
        wood=.62+.24*sin(46.*q.x+2.*sin(5.*y))*cos(9.*y)-.4*pow(abs(across),3.);
      }else if(part<8){
        // Rib, neck and scroll come from the generator.
        // Few beads, so they are spread over all 2048 learned rows.
        q=dream(1,latent(1,id*2.567,.4*clock));
        bool neck=q.y>.17||abs(q.x)<.07&&q.y>-.24;
        if(part==7){
          // Plain beads make the neck solid.
          neck=true;
          q=vec2((hot-.5)*mix(.095,.07,t),mix(-.2,.7,t));
        }
        wood=neck?.5:1.2;
        near=neck?.12:.07;
      }else if(part<9){
        // Two f holes, which stay dark.
        float side=mod(n,2.)*2.-1.;
        q=vec2(side*(mix(.1,.2,t)+.024*sin(2.*pi*t)),mix(-.32,-.64,t));
        if(hot<.36)q=vec2(side*(hot<.18?.122:.178),hot<.18?-.335:-.625)+.014*vec2(cos(id),sin(id));
        wood=-1.;near=.1;small=.75;
      }else if(part<11){
        // Four strings between the tailpiece and the pegs.
        float k=mod(n,4.);
        float loud=beat(int(k)*3)+.5*beat(int(k)*3+1);
        q=vec2(mix(.062,.028,t)*(k-1.5)/1.5,mix(-.74,.7,t));
        q.x+=(.005+.04*loud)*sin(pi*t*(1.+k))*sin((29.+7.*k)*clock);
        bright=.7+.9*loud;near=.2;small=.44;
      }else{
        // The bow: a stick, a ribbon of hair and the frog.
        float stroke=.36*sin(1.25*clock+.4*sin(.7*clock));
        bool stick=hot<.5;
        q=vec2(mix(-.9,.9,t),stick?.075+.045*sin(pi*t):0.);
        if(hot>.92)q=vec2(-.84+.07*fract(id*.31),.07*fract(id*.569));
        q=turn(-.24)*(q+vec2(stroke,0.))+vec2(0.,-.26);
        bright=stick?.25:.8;near=.32;small=stick?.8:.62;
      }
      float into=smoothstep(.45*hot,.45*hot+.55,turnover);
      q=mix(flower,q,into);
      vec3 shown=hung(q,near*into);
      // Beads jump from the plate in arcs, and rain back on it.
      float a=id*2.39996, r=4.6*sqrt(fract(id*.7548+.17));
      vec3 plate=vec3(r*cos(a),.4+.5*sin(2.*r),r*sin(a));
      float go=smoothstep(.45*hot,.45*hot+.55,omen.x);
      p=mix(plate,shown,go)+vec3(0.,1.3*sin(pi*go)*(.3+hot),0.);
      size=(.033+.009*hot)*mix(1.,small,into)*smoothstep(0.,.12,omen.x);
      size*=1.+.3*punch.y*step(.7,hot);
      vec3 varnish=mix(dye[1]*.5,dye[2]*mix(dye[2],vec3(1.),.35),sat(.4+.55*wood));
      varnish=wood<0.?vec3(.012,.008,.02):varnish*(.62+.6*wood);
      vec3 played=part<9?varnish:mix(dye[2],vec3(1.),.45)*(.6+bright);
      paint=mix(mix(dye[1],dye[2],.4+.5*hot)*1.2,played,into);
      alpha=1.;
    }
  `,
    {
      glow: false,
      order: 6,
      code: dreamGLSL + pose,
      // The same beads as those on the plate, under the same lamp.
      fragment: /* glsl */ `
    float r2=dot(st,st);
    if(r2>=1.||alpha<=0.)discard;
    vec3 n=vec3(st,sqrt(1.-r2));
    float sun=clamp(dot(n,vec3(-.43,.72,.54)),0.,1.);
    float glint=exp(-130.*dot(n.xy-vec2(-.29,.41),n.xy-vec2(-.29,.41)));
    vec3 c=paint*(.12+.95*sun*sun+.2*(1.-n.z))+vec3(1.,.97,.9)*.7*glint*dot(paint,vec3(.33));
    gl_FragColor=vec4(c,smoothstep(1.,.86,r2));
  `,
    }
  );
}

// Twelve tuned resonators form an arc in the gallery. The same electrode
// transforms are shared by the turned metal, plasma and contact sparks.
const circuit = /* glsl */ `
  uniform vec4 resonators;
  vec3 tower(int i){
    if(i<2){
      float side=i==0?-1.:1.;
      return vec3(side*(resonators.x+.14*lens.z),-2.57,.39+side*resonators.y);
    }
    float a=(float(i-2)/11.-.5);
    return vec3(16.73*a,-2.57,-5.1+8.2*a*a+resonators.w*(i%2==0?-1.:1.));
  }
  // A treble stroke follows its branch to the winding at t=1.
  // Sparks continue along that same trajectory after contact.
  float relay(int band,float t){
    float node=(float(band)+.5)/12.;
    return partAt(2.,.33*node+.41*t,node);
  }
  float heightAt(int i){
    return i<2?1.+(i==0?-1.:1.)*resonators.z:(.524+.19*lightBand(i-2)+.23*sq(sin(.713*float(i)+salt)));
  }
  // Stretch only the wound section. The foot stays on the floor
  // and the head, electrodes and fork endpoints rise as one piece.
  // Sample farther down the stroke for a delayed, lighter recoil.
  vec3 onTower(int i,vec3 piece){
    vec3 center=tower(i)+heightAt(i)*piece;
    if(i>=2){
      int k=i-2;
      float spring=.33*(beat(k)-lightBand(k))+1.32*sq(relay(k,1.))-.64*sq(relay(k,1.58));
      center.y+=clamp((piece.y-.41)/1.93,0.,1.)*spring;
    }
    return center;
  }
  vec3 terminal(int i){return onTower(i,vec3(0.,3.32,0.));}
`;
const wire =
  circuit +
  /* glsl */ `
  vec3 discharge(float t,int branch){
    float lane=float(branch), h=beat(branch);
    float speed=swift*(1.14+.21*sin(lane));
    float wave=sin(pi*t);
    // The two terminals pluck the arc from opposite ends. The forks
    // take their roots from this exact curve, including its new bend.
    vec3 arc=chordAt(branch==1?1.-t:t,lane*.38);
    float arch=.653+.52*arc.x+.24*movement.x+.21*mass.x+.25*wash.y+.33*h;
    float ripple=noise(vec2(t*4.5+.71*speed,.72*speed+salt));
    float jitter=0.;
    float weight=.38;
    vec2 q=vec2(7.7*t+.23*speed,1.51*speed+salt+lane*1.62);
    for(int j=0;j<5;j++){
      jitter+=weight*(noise(q)-.5);
      q=q*vec2(2.14,1.21)+vec2(1.,3.24);
      weight*=.68;
    }
    float depth=.44*arc.y*cos(5.*t+lane)+.46*sin(t*7.+.61*speed+lane)+.27*B.w;
    // A downbeat bends the span at its first two harmonics. Pin both ends.
    float phase=tau*t+.47*speed-1.39*lane;
    vec4 bend=punch-lightLevel;
    float bow=dot(bend,vec4(.34*cos(phase),.31*sin(phase),.22*cos(2.*phase),.24*sin(2.*phase)))+
       .25*arc.z*sin(16.*t+lane)+arch*(1.-.58*lane)+.36*A.w+.17*E.y
       +1.28*(ripple-.5)+.27*sin(7.4*t+.71*swift+lane);
    return mix(terminal(0),terminal(1),t)+vec3(.073*jitter*wave,
      bow*wave+(1.29+.34*inflect.y)*jitter*sqrt(max(0.,wave)),wave*depth);
  }
`;

// A single instanced lathe with extra subdivisions around the wound
// secondary. Rings and smooth shafts need far fewer rows than its thread.
function lathe() {
  const points = [],
    uv = [],
    indices = [];
  for (const [part, rows] of [14, 104, 19, 32, 11, 7, 15].entries()) {
    const n = 44,
      offset = points.length / 3;
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= n; i++) {
        points.push(part, 0, 0);
        uv.push(i / n, j / rows);
        if (i === n || j === rows) continue;
        const a = offset + j * (n + 1) + i,
          b = a + n + 1;
        indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  return g;
}

export function tesla(models, seed) {
  const w = studio(models, seed, 'tesla', { bloom: 0.181, exposure: 0.955 });
  figures(w, ['catsit', 'cathead']);
  omens(w, { rest: 38, first: 13, rise: 1.5, hold: 9.5, fall: 1.8 });
  w.palette(
    [0x7c41ff, 0x29a9ff, 0xb8f9ff],
    [0xe82478, 0xff6838, 0xffefad],
    [0x2036cc, 0xa354ff, 0xeaecff],
    [0x1672e8, 0x00f3c2, 0xdaff81]
  );
  const layout = resonators(w.design);
  w.uniforms.resonators = { value: new T.Vector4(layout.span, layout.depth, layout.slope, layout.steps) };
  backdrop(
    w,
    circuit +
      /* glsl */ `
    vec3 sky(vec3 ray,vec2 xy){
      vec2 q=ray.xy/max(.1,-ray.z);
      vec4 room=fieldAt(neuralB,field3,8,vec2(q.x*6.+salt,1.4+.18*swift));
      vec4 current=fieldAt(neuralA,field1,16,vec2(q.x*6.7+.35*swift,2.*q.y+salt));
      float beam=bell(3.*sin(q.x*13.11+.23*room.x));
      float blade=bell(18.*sin(q.x*36.+.38*room.x+.071*wash.z*room.y));
      float mist=fbm(vec2(q.x*.47+.07*swift,q.y)*6.+.58*current.xy+salt+.23*reverb.xz);
      float heat=bell(4.*(q.y-.16-.036*current.z+.078*cos(6.*q.x)));
      vec3 c=vec3(.003,.003,.013)+mix(dye[0],dye[1],.5+.37*room.y)*
        (.012+.034*beam+.081*blade+.029*mist+.032*mass.y)*(.63+.36*room.z);
      c+=dye[0]*heat*(.056+.12*lightLevel.x+.13*mist);
      if(ray.y<-.05){
        vec2 p=cameraPosition.xz-ray.xz*(cameraPosition.y+2.57)/ray.y;
        vec2 base=tower(p.x>0.?1:0).xz;
        vec2 oil=p-base;
        float grid=bell(31.*sin(2.17*p.x))+bell(31.*sin(2.17*p.y));
        float circle=bell(47.*sin(1.11*length(p)));
        float polish=.47+.54*noise(p*vec2(1.36,6.)+salt);
        vec3 wood=vec3(.016,.012,.021)+vec3(.19,.066,.022)*(.48*grid+.64*circle)*polish;
        wood+=dye[1]*(.068+.11*mass.y+.083*current.x)*bell(.33*p.x)*polish;
        wood+=vec3(.49,.22,.056)*bell(1.74*oil.x)*.24*polish;
        float local=length(oil);
        float charge=bell(11.*sin(2.06*local-1.61*swift+.63*current.y));
        wood+=dye[2]*charge*bell(1.13*(local-1.67))*polish*(.056+.136*lightLevel.w);
        float fade=bell(.53*oil.y)*bell(1.41*oil.x);
        wood+=dye[1]*.12*fade*(.52+.48*polish)*smoothstep(.28,2.1,oil.y);
        wood*=1.-.92*bell(length(oil)*1.09);
        c=mix(c,wood,1.-smoothstep(6.7,10.74,-p.y));
      }
      return c;
    }
  `
  );
  // Each profile is a piece of lathe work. The copper secondary uses
  // explicit ribbing in its silhouette as well as specular engraving.
  batch(
    w,
    lathe(),
    14,
    /* glsl */ `
    int i=idx, part=int(position.x);
    float a=tau*st.x,t=st.y;
    float r=.48,y=0.;
    float oxide=.3+.38*B.x;
    if(part==0){
      r=.79-.21*t+.056*sin(5.*pi*t);
      y=t*.44;
    }else if(part==1){
      r=.391+.014*cos(42.*pi*t)+.037*sq(sin(pi*t));
      y=.41+2.*t;
    }else if(part==2){
      r=.51+.079*cos(7.*pi*t);
      y=2.34+.39*t;
    }else if(part==3){
      r=.641+.286*cos(tau*t);
      y=2.83+.238*sin(tau*t);
    }else if(part==4){
      r=.303+.13*cos(tau*t);
      y=2.73+.31*t;
    }else if(part==5){
      r=.108+.031*cos(4.*pi*t); y=2.41+.86*t;
    }else{
      r=.122*sin(pi*t); y=3.23-.12*cos(pi*t);
    }
    vec3 radial=vec3(cos(a),0.,sin(a));
    turnNormal=radial;
    if(part==3)turnNormal=radial*cos(tau*t)+vec3(0.,1.2*sin(tau*t),0.);
    if(part==1)turnNormal.y=.51*sin(42.*pi*t);
    if(part==6)turnNormal=radial*sin(pi*t)-vec3(0.,cos(pi*t),0.);
    p=onTower(i,vec3(r*cos(a),y,r*sin(a)));
    paint=vec3(float(part),oxide,lightBand((i+10)%12));
    alpha=heightAt(i);
  `,
    {
      code: circuit + 'varying vec3 turnNormal;',
      fragmentCode: normals + 'varying vec3 turnNormal;',
      fragment: /* glsl */ `
    // The lathe part is constant across the triangle, but perspective
    // interpolation can move its tag one ulp across an integer.
    int part=int(paint.x+.5);
    vec3 n=normalize(turnNormal),v=normalize(cameraPosition-at);
    if(part!=3&&part!=1&&part!=6) n=viewNormal(at);
    vec3 reflection=reflect(-v,n);
    float top=sat(.53+.45*n.y);
    float metallic=noise(st*vec2(178.,296.)+salt*3.3);
    float light=pow(sat(dot(reflection,normalize(vec3(-.4,1.,.48)))),12.);
    float slot=bell(7.27*(reflection.x+.39))+.72*bell(12.*(reflection.x-.68));
    float band=bell(8.51*(reflection.y-.31));
    float groove=.5+.5*cos(42.*pi*st.y);
    vec3 gold=mix(vec3(.29,.062,.009),vec3(.88,.43,.109),sat(.14+paint.y+.2*metallic));
    vec3 metal=gold*(.081+.14*top+.046*metallic);
    if(part==1){
      metal=vec3(.86,.215,.05)*(.029+.41*groove+.16*n.y)*(.81+.24*paint.z);
      float moving=sin(pi*st.y)*bell(6.8*sin(2.61*st.y-1.37*swift+.41*paint.y+.53*tideIn.w));
      metal+=dye[2]*moving*groove*(.17+.36*paint.z+.29*lightLevel.y);
    }
    if(part==2||part==5)metal=vec3(.031,.019,.024);
    float skyLight=(.18+.17*mass.y+.37*paint.z+.13*lightLevel.y)*top;
    vec3 current=mix(dye[1],dye[2],paint.z*.58);
    if(part==3)metal=gold*(.25+.48*band)*(.14+.92*top)+current*.21*skyLight;
    float edge=pow(1.-sat(dot(n,v)),3.);
    vec3 c=metal*(.52+.48*light+.61*slot)+gold*(.46*light+.18*band);
    c+=mix(dye[0],current,.55)*(slot+.46*(edge+band)+.17*light)*skyLight;
    c+=vec3(1.,.79,.42)*(.19*slot*top+.56*light+.041*edge);
    if(part==6) c+=current*(.83+paint.z+.42*glintHit.w);
    gl_FragColor=vec4(c*(.058+.94*alpha*alpha),1.);
  `,
    }
  );
  // The arc, room, copper, reflection and sparks share the slower
  // envelope. Otherwise several small changes in the same direction
  // can add up to a visible flash at the end of a transition.
  sheet(
    w,
    3 * 2,
    211,
    1,
    /* glsl */ `
    int branch=idx/2;
    bool aura=(idx%2==0);
    float t=st.x;
    decode(91*branch+176);
    float power=lightBand(int(11.91*t));
    float strike=bell(13.*(t+.25-1.5*fract(.49*swift+float(branch)*.375)));
    float activeBand=.34+.38*cos(2.46*t+.87*swift+float(branch));
    float thickness=aura?.27+.13*mass.x:.033+.021*power+.029*strike+.006*glintHit.z;
    p=discharge(t,branch);
    p.y+=(2.*st.y-1.)*thickness;
    paint=ramp(.39+.14*D.x+.19*power+.24*strike+.21*wash.x);
    if(!aura)paint=mix(paint,dye[2],.79+.14*F.z);
    alpha=(aura?.29:1.91)*(.77+strike+.31*power+.26*lightLevel.w)*(branch==0?1.:.26+.21*activeBand+.12*B.w);
  `,
    {
      code: wire,
      material: additive,
      order: 3,
      fragment: `
    gl_FragColor=vec4(paint,alpha*bell(5.12*(st.y-.5)));
  `,
    }
  );
  // A fork grows out of a point on the main arc and terminates at its
  // own resonator. Sub-strands share endpoints and diverge in the air.
  sheet(
    w,
    12 * 8,
    71,
    1,
    /* glsl */ `
    int band=idx/8;
    float t=st.x,node=(float(band)+.5)/12.;
    float power=lightBand(band),note=relay(band,t);
    vec3 bias=A.xyz;
    float side=B.w;
    float charge=.47+.36*sin(swift*1.38+.51*float(band)+salt)+.14*C.z;
    decode(176);
    vec3 source=discharge(node,0);
    vec3 finish=terminal(2+band);
    float h=sin(t*pi);
    float nodeID=float(band);
    float branchNoise=5.43*t+.56*swift;
    vec2 q=vec2(nodeID*3.4+branchNoise,swift*.81);
    float flick=noise(q)-.5+.31*(noise(q*3.57)-.5)+.19*(noise(q*9.3)-.5);
    p=mix(source,finish,t);
    // Let that same bend twist each fork around its own root.
    vec4 bend=punch-lightLevel;
    p.xy+=h*turn(tau*node+.81*swift+1.3*t)*(.39*bend.xz+.36*bend.wy);
    p.x+=h*.82*note*cos(nodeID*2.4);
    p+=h*(vec3(.31*flick+side*.41,.31+1.29*flick+.36*beat(band)+.46*note,.16*bias.z)+.13*bias);
    p.x+=(st.y-.5)*(.021+.014*power+.012*note);
    paint=ramp(.23+.48*power+.16*side+.18*D.w);
    alpha=(.24+.56*power+.22*glintHit.z)*(.31+.73*charge);
  `,
    {
      code: wire,
      material: additive,
      order: 2,
      fragment: 'gl_FragColor=vec4(paint,alpha*bell(3.5*(st.y-.5)));',
    }
  );
  scatter(
    w,
    14,
    /* glsl */ `
    p=terminal(idx);p.z+=.058;
    paint=mix(dye[0],dye[2],.53+.26*D.z);
    size=(idx<2?.83:.38)*(.86+.32*mass.x+.21*C.z);
    alpha=.66+.54*lightBand(idx)+.28*glintHit.w;
  `,
    { code: circuit, order: 4 }
  );
  scatter(
    w,
    1316,
    /* glsl */ `
    int i=idx%14;
    float age=fract(id*.621+swift*(.41+.123*sin(id+salt)));
    float note=i<2?0.:relay(i-2,1.+.23*age);
    p=terminal(i)+age*vec3(A.x*(1.16+note)+.47*D.x,.84+.97*B.z-age*1.64+.73*note,.63*C.z+.16*E.y);
    size=.014+.017*lightBand(i);paint=ramp(.5+.34*F.x);
    alpha=(.59+.42*lightLevel.z)*falloff(age);
  `,
    { points: true, order: 4, code: circuit }
  );
  w.updates.push(() => {
    const v = w.movement.pose,
      t = w.time;
    w.view(
      [
        layout.order * 1.28 * Math.sin(0.14 * t) + 0.46 * v[4],
        layout.height + 0.44 * v[5] + 0.41 * Math.cos(0.27 * t),
        8.96 + 0.24 * v[6] + 0.37 * Math.abs(layout.depth),
      ],
      [0.32 * v[7], -0.09 + 0.11 * v[8], -0.12],
      44 + 2.6 * v[6],
      1.28
    );
  });
  macak(w);
  return w;
}

// As a boy Tesla stroked his cat in the dark, saw its back become a sheet of
// light, and asked whether nature was a giant cat. At a peak the arc gathers
// on top of the nearer coil and sits there: fur on end, tail over the edge,
// eyes on the room. Body and head are generators and carry a fast current.
function macak(w) {
  scatter(
    w,
    12100,
    /* glsl */ `
    if(omen.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,99.);}
    else{
      int seat=resonators.y>0.?1:0;
      float away=seat==1?-1.:1.;
      float hot=fract(id*.61803), n=floor(id/11.);
      int part=idx%11;
      // Lightning is redrawn fourteen times a second.
      float frame=floor(14.*clock);
      vec2 jitter=vec2(hash21(vec2(id,frame)),hash21(vec2(frame,id+7.)))-.5;
      vec2 q; float lit=0., live=1.;
      vec2 heart=vec2(0.,.62);
      if(part<5){
        q=dream(0,latent(0,id*.31,7.*clock))*vec2(.66,.62)+vec2(0.,.585);
        lit=.16;
      }
      else if(part<8){
        q=dream(1,latent(1,id*.33,4.*clock));
        // Eyes: they glow, look about and shut now and then.
        float eye=step(length((vec2(abs(q.x),q.y)-vec2(.32,.14))/vec2(.24,.24)),1.);
        float blink=smoothstep(.93,.97,sin(.83*clock+salt))+smoothstep(.985,.995,sin(2.1*clock));
        q.y=mix(q.y,.14,eye*sat(blink));
        q.x+=.1*sin(.47*clock)*step(length(q),.62);
        lit=eye;
        // One ear turns to a sudden sound.
        q.x+=.12*punch.z*step(.62,q.y)*step(0.,q.x);
        q=turn(.12*sin(.53*clock))*q*.44+vec2(.03*sin(.47*clock),1.42);
        heart=vec2(0.,1.36);
      }else if(part<10){
        // The tail hangs over the rim of the coil and curls at its tip.
        float t=fract(id*.7548), sway=.5*sin(1.05*clock)+.3*sin(.6*clock), bend=0.;
        q=vec2(.36,.06);
        // Follow the bend from the root. Eight steps are smooth enough here.
        for(int i=0;i<9;i++){
          float k=min(1.,(float(i)+.5)/8.)*t;
          bend=-.1-1.75*smoothstep(0.,.42,k)+(2.3+.7*sway)*smoothstep(.5,1.,k);
          if(i<8)q+=vec2(cos(bend),sin(bend))*1.25*t/8.;
        }
        q+=(hot-.5)*.12*(1.-.35*t)*vec2(-sin(bend),cos(bend));
        q.x*=away;
        heart=q;
        lit=.5*bell(9.*(t-fract(.7*clock)));
      }else{
        // It feeds on the terminal: threads of light run up into the paws.
        float t=fract(id*.7548), k=mod(n,5.)-2.;
        q=vec2(k*.16*(.4+.6*t),-.28+.34*t)+vec2(.16*(noise(vec2(5.*t+k,frame))-.5),0.);
        heart=q; live=step(.35,hash21(vec2(k,frame)));
      }
      // A third of the body and the head is a mist of gas inside the outline.
      float gas=part<8&&lit<.5?step(fract(id*.4142),.36):0.;
      q=mix(q,heart+(q-heart)*sqrt(fract(id*.7548)),gas);
      // Every hair stands on end, and further on a beat.
      vec2 out_=(q-heart)/max(.12,length(q-heart));
      float hair=pow(fract(id*.1913),7.)*(1.-lit)*(1.-gas);
      q+=out_*hair*(.1+.3*punch.x+.16*glintHit.w)+jitter*(.012+.03*punch.w);
      vec3 base=onTower(seat,vec3(0.,3.05,0.));
      float s=1.04*heightAt(seat);
      vec3 shown=base+vec3(q*s,.34);
      // The tail falls in front of the metal.
      if(part>7&&part<10)shown.z+=.72*s*smoothstep(0.,.3,fract(id*.7548));
      // It comes down the arc and leaves by it.
      float go=smoothstep(.55*hot,.55*hot+.45,omen.x);
      vec3 arc=discharge(omen.y<5.?(seat==1?hot:1.-hot):fract(hot+omen.y),0);
      p=mix(arc,shown,go)+(1.-go)*vec3(jitter,0.)*.5;
      size=(.0085+.0095*hot*hot)*(1.+1.1*lit)*(1.+glintHit.w)*(1.+2.2*gas);
      paint=mix(mix(dye[1],dye[2],.35+.5*hot),vec3(1.),(.18+.5*lit)*(1.-gas));
      alpha=live*mix(1.,.3+.25*mass.y,gas)*(.42+.58*go)*(.55+.45*hash21(vec2(frame,id)))*(1.-.75*hair);
    }
  `,
    { points: true, order: 6, code: dreamGLSL + wire }
  );
}
