import * as T from 'three';
import { foam } from './encounters.js';
import { studio, backdrop, scatter, batch, lightLayers } from './stage.js';
import { dreamGLSL, figures, omens } from './dream.js';
import { rowsOf } from './subject.js';

// Thin-film interference on curved, drifting membranes. The front of the
// sphere refracts the smaller bubbles and carries a pair of curved softbox
// reflections. Thick bands travel down from the cap, curling into vortices.
const film = /* glsl */ `
  vec3 tint(float t){
    vec3 v=.5+.5*cos(tau*(vec3(1.,1.197,1.422)*t+vec3(0.,.16,.27)));
    return v*v;
  }
  vec3 whiteLight(vec3 dir){
    float lift=bell((dir.y-.61)*5.62);
    return vec3(.004,.003,.019)+.031*lift*dye[0]+
      .018*dye[1]*bell(2.1*length(dir.xy-vec2(-.26,-.21)));
  }
`;
// A ship in a bottle, except that the bottle is a soap bubble. It is drawn
// with everything else behind the film, so the bubble bends it like glass.
function voyage(w, design) {
  figures(w, ['galleon']);
  const omen = omens(w, { rest: 34, first: 14, rise: 2.4, hold: 8.5, fall: 2.4 });
  // Twins turn round each other. The ship boards the one that will be in front
  // halfway through the voyage, and stays with it.
  const berth = (w.uniforms.berth = { value: 1 });
  const board = () => {
    if (omen.value.x <= 0) berth.value = Math.sin(design.pitch + 0.24 * Math.cos(0.18 * (w.time + 6.5))) < 0 ? -1 : 1;
  };
  board();
  w.updates.push(board);
  return scatter(
    w,
    7800,
    /* glsl */ `
    if(omen.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,99.);}
    else{
      float key=fract(id*.61803), lag=.45*fract(id*.7548);
      float here=smoothstep(lag,lag+.52,omen.x);
      bool sea=id>=5400.;
      vec4 own=A;
      readFields(43);
      ${
        design.twin
          ? `
      float theta=FilmTilt.x+FilmTilt.y*sin(.119*swift+.26*movement.y)+.26*tideOut.x;
      float pitch=FilmTilt.z+.24*cos(.18*swift)+.163*tideIn.w;
      float r=1.69+FilmTilt.w+.067*mass.x+.087*movement.w;
      vec3 middle=vec3(.49*cos(.174*swift+salt)+.31*movement.x,.14*sin(.27*swift),.072*wash.z)
        +.56*r*berth*vec3(cos(theta)*cos(pitch),sin(theta)*cos(pitch),sin(pitch));
      `
          : `
      float r=2.24+FilmTilt.w+.17*A.z+.057*mass.x+.095*movement.w;
      vec3 middle=vec3(.76*cos(.21*swift+salt)+.61*movement.x,.37*sin(.27*swift)+.27*B.w,.162*C.y);
      `
      }
      float swell=1.7*clock;
      vec2 q;
      float line=0., canvas=0.;
      if(sea){
        // Five rows of waves, as wide as the bubble is at that height.
        line=floor(fract(id*.38197)*5.);
        float y=-.26-.09*line;
        // Not key: it runs with the row number and would leave a diagonal.
        float x=(2.*fract(id*.7548)-1.)*sqrt(max(0.,.58-y*y));
        q=vec2(x,y+.034*sin(9.*x+swell*(1.+.12*line)+1.9*line)+.02*sin(17.*x-swell));
      }else{
        q=dream(0,latent(0,id,.3*clock));
        if(id<420.){
          // Few points of the learned ship are left for its masts.
          float mast=mod(id,3.);
          q=vec2(mast<.5?-.55:mast<1.5?-.02:.48,mix(-.44,mast==1.?.98:.5,fract(id*.7548)));
        }
        canvas=smoothstep(.03,.1,q.y+.42-.28*q.x*q.x);
        // The hull rides the swell and the sails breathe with the bass.
        q.x+=canvas*(.03+.05*mass.x)*sin(2.6*q.y+.8*swell);
        q=turn(.1*sin(.8*swell)+.03*punch.x)*q*${design.twin ? '.41' : '.45'};
        q.y+=.045*sin(.8*swell+1.)+.02;
        q.x+=.1*sin(.31*clock);
      }
      vec3 seat=middle+vec3(q*r*.94,-.1*r);
      // It comes together out of the drift of small lights, and goes there.
      float turn_=2.39996*id+.5*clock;
      vec3 loose=middle+r*vec3(.72*sqrt(key)*vec2(cos(turn_),sin(turn_)),-.3);
      p=mix(loose,seat,here);
      float glint=bell(2.8*sin(4.*q.x+2.*q.y-2.2*clock+line));
      size=(sea?.019:.016+.014*key*key)*(r/2.2)*(1.+.7*glint);
      paint=sea?mix(ramp(.25+.12*line),vec3(.25,.75,1.),.6)*(.9+1.6*glint)
        :mix(mix(vec3(1.,.46,.16),ramp(.2),.25),mix(vec3(1.,.95,.88),ramp(.8),.2),canvas)*(.62+.8*glint+.6*step(.93,key));
      alpha=min(1.,2.*omen.x)*(sea?.75*here:.8);
    }
  `,
    { points: true, order: 2, code: dreamGLSL + 'uniform vec4 FilmTilt; uniform float berth;' }
  );
}
export function opal(models, seed) {
  const w = studio(models, seed, 'opal', { bloom: 0.117, exposure: 0.962 });
  w.palette(
    [0x174ab1, 0xfb367a, 0x82ffdb],
    [0x9741df, 0x1871ff, 0xffaa69],
    [0x5e1d9f, 0x12cef1, 0xff6078],
    [0x06665d, 0xfa7935, 0xae58fa]
  );
  const sky = backdrop(
    w,
    film +
      /* glsl */ `
    vec3 sky(vec3 ray,vec2 xy){
      vec4 flow=fieldAt(neuralA,field3,8,xy*1.36+.066*swift+salt);
      float hue=.47+.43*sin(xy.y*2.09-.23*swift+.61*flow.w);
      float ribbon=bell(1.86*(xy.y+.63*flow.x+.49*sin(1.76*xy.x-.42*swift)));
      return whiteLight(ray)+ramp(hue)*(.018+.032*ribbon+.031*sq(flow.z))*(.61+.29*mass.y);
    }
  `
  );
  const motes = scatter(
    w,
    1517,
    /* glsl */ `
    float age=fract(id*.19871+swift*(.029+.012*cos(id)));
    p=vec3(18.*A.x+7.3*C.y,age*19.-9.5,-6.2+5.76*D.w+.51*E.z);
    size=.019+.068*pow(fract(.776*id),5.);
    alpha=(.25+.13*B.w+.44*lightBand(idx))*falloff(age);
    paint=ramp(.57+.24*F.z);
  `,
    { order: 0, points: true }
  );
  // Instancing order is back to front. Smaller droplets may pass the
  // larger ones while a stable central bubble carries the full movement.
  const design = foam(w.design);
  w.uniforms.FilmTilt = { value: new T.Vector4(design.roll, design.turn, design.pitch, design.size) };
  const common = 'varying vec3 normalAt; varying vec3 glass; uniform vec4 FilmTilt; varying float junction;';
  const n = 44;
  const membranes = (front) =>
    batch(
      w,
      new T.SphereGeometry(1, front ? 100 : 48, front ? 60 : 30),
      front ? (design.twin ? 2 : 1) : n - 1,
      /* glsl */ `
    int i=${front ? '0' : n - 1 + '-idx'};
    float side=idx==0?-1.:1.;
    if(i==0)decode(${n - 1}-idx);
    float k=float(i);
    float age=fract(k*.6311+swift*(.041+.015*sin(k)));
    vec3 center=vec3(11.4*A.x+5.37*C.y+1.34*sin(k+swift*.21),17.*age-8.5,-3.-.16*k+1.28*E.x);
    float r=.14+.94*pow(fract(k*.381),2.)+.088*D.y;
    float fade=falloff(age);
    if(i<8){
      float phase=swift*.113+.81*salt+1.97*k+.43*B.z;
      float spread=3.93+.78*sin(.69*phase)+.51*B.w;
      float layer=mod(k,2.);
      center=vec3((spread+layer)*cos(phase),2.76*sin(phase)+.81*A.w,-1.21-.43*k+.54*C.z);
      r=.92+.57*layer+.19*C.x+.085*beat(i);
      fade=1.;
    }
    if(i==0){
      r=2.24+FilmTilt.w+.17*A.z+.057*mass.x+.095*movement.w;
      center=vec3(.76*cos(.21*swift+salt)+.61*movement.x,.37*sin(.27*swift)+.27*B.w,.162*C.y);
    }
    float vibration=.021*sin(7.*position.y+.47*k+swift+.97*B.x)
        +.018*cos(5.*position.x+.37*id-.81*swift+.57*E.z);
    // A quadrupole squash and two smaller capillary modes. Damp all
    // three at a shared film so twin bubbles never separate.
    vec3 wobble=chordAt(.5+.5*position.y,k*.381+.17*position.x);
    vibration+=.068*wobble.x*(1.-3.*sq(position.y))+.079*wobble.y*position.x*position.z
                 +.024*wobble.z*cos(13.*position.y+.93*k);
    vec3 q=position;
    q.xy*=vec2(1.+.052*wash.y,1.-.046*wash.y);
    p=center+q*r*(1.+vibration*(.51+.37*mass.z));
    junction=1.;
    ${
      front && design.twin
        ? `
    // Two equal-pressure bubbles meet at 120 degrees, with their centers
    // one radius apart. Damp the capillary wave at the common film.
    float theta=FilmTilt.x+FilmTilt.y*sin(.119*swift+.26*movement.y)+.26*tideOut.x;
    float pitch=FilmTilt.z+.24*cos(.18*swift)+.163*tideIn.w;
    vec3 axis=side*vec3(cos(theta)*cos(pitch),sin(theta)*cos(pitch),sin(pitch));
    junction=.5+dot(position,axis);
    k=side;
    r=1.69+FilmTilt.w+.067*mass.x+.087*movement.w;
    vec3 pivot=vec3(.49*cos(.174*swift+salt)+.31*movement.x,.14*sin(.27*swift),.072*wash.z);
    p=pivot+r*(.5*axis+position*(1.+vibration*.71*smoothstep(.0,.23,junction)));
    `
        : ''
    }
    normalAt=position;
    glass=vec3(k,beat(idx),A.w);
    paint=vec3(B.y,D.y,F.w);
    alpha=fade;
  `,
      {
        code: common,
        fragmentCode: film + common + (front ? 'uniform sampler2D reservoir;uniform vec2 pixelStep;uniform vec4 omen;uniform float berth;' : ''),
        order: 1,
        material: { side: T.FrontSide, transparent: !front, depthWrite: front },
        fragment: /* glsl */ `
      vec3 n=normalize(normalAt);
      vec3 v=normalize(cameraPosition-at);
      vec3 reflected=reflect(-v,n);
      float incidence=sat(dot(n,v));
      float k=glass.x,f=1.-incidence;
      float time=swift*(.13+.024*sin(k));
      vec2 q=n.xy+.26*n.z*n.yx;
      q=turn(.64*paint.y+.17*time+.09*movement.y)*q;
      vec4 film=fieldAt(neuralA,field1,16,2.89*q+vec2(.81*time,.27*time+k)+salt);
      vec4 neck=fieldAt(neuralB,field2,8,1.91*q+.31*film.xy-vec2(.21*time,time));
      vec4 caustic=fieldAt(neuralB,field3,8,3.72*turn(.29*time)*q+.43*neck.zw+salt);
      vec2 cap=turn(.27*k+.19*wash.y)*q;
      vec2 a=1.42*cap+.23*film.yw+.19*neck.xy+salt;
      vec2 b=vec2(fbm(a+vec2(time,-.28*time)),fbm(a.yx-.58*time+1.86));
      vec2 curl=vec2(fbm(a+1.63*b+.73*time),fbm(a.yx+1.57*b-.29*time));
      float whirl=fbm(1.43*a+2.69*curl+.48*caustic.xy+time);
      float height=.49+.32*cap.y+.25*whirl-.16*film.z+.18*neck.y;
      float thickness=3.32+.53*paint.x+.23*k+.21*movement.z+.36*wash.x;
      thickness+=(1.36+.128*mass.y)*height+.84*whirl+.36*b.x+.32*curl.y+.29*time;
      // The first transient creases the film. A slower wave of thickness
      // follows it backwards across the existing spiral. The normal and
      // the silhouette remain governed by the slower pressure.
      float front=sin(11.*height+3.81*whirl-2.71*swift+.46*inflect.w+k);
      thickness+=.135*front*strain().x+.052*inflect.y*(1.-incidence);
      float phase=thickness*sqrt(max(.01,1.-.553*(1.-incidence*incidence)));
      vec3 color=tint(phase);
      float ridge=bell(7.21*(whirl-.52+.18*neck.w));
      float core=bell(11.*(height-.46+.22*film.w));
      float iridescence=.5+.41*film.x+.23*caustic.y;
      vec3 ink=ramp(iridescence);
      color=mix(color,tint(phase+.56*whirl+.19*reverb.y),.44);
      color=mix(color,ink,.16+.17*sq(film.z));
      float exposure=.052+.48*sq(f)+.28*ridge+.39*core+.146*glass.y+.116*mass.x;
      vec3 rainbow=color*exposure*(.71+.52*whirl)+.13*ink*ridge*(.31+punch.y);
      // Thin contour lines remain legible as the liquid winds up.
      float thread=bell((phase-.01-floor(phase+.49))/max(.026,1.19*fwidth(phase)));
      rainbow+=color*thread*(.13+.26*lightLevel.z)*smoothstep(.29,.52,incidence);
      float edge=bell(6.47*incidence);
      float thin=bell(25.*(incidence-.241));
      float corona=bell(10.*(incidence-.51-.061*caustic.x));
      rainbow+=(.64*edge+.31*thin+.13*corona)*(.55+.28*lightLevel.w)*(ink+vec3(.16));
      // Curved reflections move with the view vector instead of sticking
      // to screen coordinates. A narrow second reflection catches treble.
      vec3 h=reflected;
      h.xy=turn(.31)*h.xy;
      float strip=bell(16.*(h.y-.69-.016*inflect.z))*smoothstep(-.71,-.59,h.x)*(1.-smoothstep(.13,.24,h.x));
      float spot=bell(9.1*length(h-vec3(.72,.56,.41)));
      float windowLight=bell(48.*(h.y-.81))*smoothstep(-.61,-.53,h.x)*(1.-smoothstep(-.24,-.14,h.x));
      float blue=bell(16.*(h.y+.74))*bell(2.31*(h.x-.17));
      rainbow+=mix(vec3(1.),dye[2],.28)*(.83*strip+.86*spot+.92*windowLight)*(.79+.31*glintHit.z);
      rainbow+=dye[1]*.43*blue;
      vec3 environment=whiteLight(h)+.051*ink*sq(n.y);
      float opacity=.57+.39*f+.21*ridge+.19*strip+.091*core;
      ${
        front
          ? `
      // Around a voyage the film drains and the bubble clears like a lens.
      float clear=omen.x${design.twin ? '*step(0.,k*berth)' : ''}*smoothstep(.34,.72,incidence);
      rainbow*=1.-.74*clear;
      environment*=1.-.7*clear;
      opacity*=1.-.86*clear;
      float fringe=bell(103.*junction)+.31*bell(84.*(junction-.033));
      rainbow+=fringe*(.65+.18*mass.x+.25*lightLevel.y)*mix(vec3(1.),ink,.56);
      vec2 screen=gl_FragCoord.xy*pixelStep;
      vec3 bend=refract(-v,n,1./1.328)+v;
      vec2 v2=(mat3(viewMatrix)*bend).xy;
      vec2 shift=v2*vec2(pixelStep.x/pixelStep.y,1.)*(.42+.063*mass.z+.052*film.z);
      vec3 through=texture2D(reservoir,screen+shift).rgb;
      through.r=texture2D(reservoir,screen+shift*1.035).r;
      through.b=texture2D(reservoir,screen+shift*.951).b;
      gl_FragColor=vec4(rainbow+environment+through*(1.-sat(opacity)*.89),1.);
      `
          : `
      float distanceFade=.82-.41*smoothstep(5.,29.,k);
      gl_FragColor=vec4(rainbow*.74+environment,alpha*sat(opacity)*distanceFade);
      `
      }

    `,
      }
    );
  const rear = membranes(false);
  const ship = voyage(w, design);
  lightLayers(w, [['reservoir', 0.76, sky, motes, rear, ship]]);
  backdrop(
    w,
    `
    uniform sampler2D reservoir;
    uniform vec2 pixelStep;
    vec3 sky(vec3 ray,vec2 xy){return texture2D(reservoir,gl_FragCoord.xy*pixelStep).rgb;}
  `
  );
  membranes(true);
  w.updates.push(() => {
    const v = w.movement.pose,
      t = w.time;
    w.view(
      [0.72 * Math.cos(0.13 * t), 0.47 * Math.sin(0.174 * t) + 0.32 * v[5], 8.15 + 0.43 * v[6]],
      [0.29 * v[4], 0.16 * v[5], 0],
      44 + 2.6 * v[6],
      design.twin ? 1.26 : 1.05
    );
  });
  w.hero = () => {
    const { movement, mass, wash, tideOut, tideIn, salt } = w.uniforms,
      { x, y, w: roll } = movement.value,
      s = w.time;
    if (design.twin) {
      // The one of the two that floats in front.
      const theta = design.roll + design.turn * Math.sin(0.119 * s + 0.26 * y) + 0.26 * tideOut.value[0],
        pitch = design.pitch + 0.24 * Math.cos(0.18 * s) + 0.163 * tideIn.value[3];
      const radius = 1.69 + design.size + 0.067 * mass.value[0] + 0.087 * roll,
        half = 0.5 * radius * (pitch < 0 ? -1 : 1);
      return {
        at: [
          0.49 * Math.cos(0.174 * s + salt.value) + 0.31 * x + half * Math.cos(theta) * Math.cos(pitch),
          0.14 * Math.sin(0.27 * s) + half * Math.sin(theta) * Math.cos(pitch),
          0.072 * wash.value[2] + half * Math.sin(pitch),
        ],
        radius,
      };
    }
    const row = rowsOf(w, n - 1);
    return {
      at: [
        0.76 * Math.cos(0.21 * s + salt.value) + 0.61 * x,
        0.37 * Math.sin(0.27 * s) + 0.27 * row[7],
        0.162 * row[9],
      ],
      radius: 2.24 + design.size + 0.17 * row[2] + 0.057 * mass.value[0] + 0.095 * roll,
    };
  };
  return w;
}
