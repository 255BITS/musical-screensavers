import * as T from 'three';
import { TAU } from '../random.js';
import { additive, batch, scatter, sheet } from './stage.js';
import { label as paper, pitch, recordGLSL, turns } from './rings-record.js';

export const R = 1.68;
const hole = 1.86,
  rim = 5.5;

// Several players stand about in space, ours is number 0. All shading happens
// in the space of one player: its planet at the middle, its record level.
export const playerGLSL = /* glsl */ `
uniform mat4 stand[PLAYERS];
uniform vec3 star,side0[3],side1[3],aurora[3];
uniform vec4 bar[3];
${recordGLSL}
vec3 home(int i,vec3 v){return (transpose(mat3(stand[i]))*(v-stand[i][3].xyz))/dot(stand[i][0].xyz,stand[i][0].xyz);}
vec3 facing(int i,vec3 v){return normalize(transpose(mat3(stand[i]))*v);}
float tipped(int i){return i==0?disc.y:0.;}
// The others are old and weathered worlds: shadow, belts and pale clouds of each.
const vec3 worlds[27]=vec3[27](
  vec3(.045,.05,.07),vec3(.24,.27,.33),vec3(.66,.58,.46),
  vec3(.07,.015,.012),vec3(.36,.095,.05),vec3(.62,.43,.28),
  vec3(.02,.05,.055),vec3(.1,.24,.22),vec3(.55,.4,.24),
  vec3(.06,.04,.02),vec3(.38,.25,.1),vec3(.7,.6,.42),
  vec3(.035,.025,.07),vec3(.19,.12,.27),vec3(.55,.36,.28),
  vec3(.05,.04,.035),vec3(.25,.19,.15),vec3(.6,.55,.5),
  vec3(.015,.03,.07),vec3(.08,.17,.32),vec3(.55,.57,.58),
  vec3(.08,.03,.01),vec3(.42,.17,.05),vec3(.5,.42,.36),
  vec3(.04,.045,.02),vec3(.2,.21,.1),vec3(.58,.5,.36));
vec3 dyeOf(int i,float side,int k){
  vec3 a=side<.5?side0[k]:side1[k];
  if(i==0)return a;
  return worlds[3*((i-1)%9)+k];
}
// How much of the light the record holds back at a distance from the middle.
float solid(float r){
  float v=smoothstep(${hole - 0.02},${hole},r)*(1.-smoothstep(${rim - 0.01},${rim + 0.01},r));
  return v*(1.-.7*(bell((r-3.78)*17.)+bell((r-4.42)*21.)));
}
// The same while the ice of ours is drawn together.
float solidNow(int i,float r){
  if(i>0||cue.x<=0.||r<${paper})return solid(r);
  float r0=cameFrom(r);
  // Where it left, a thin sheet of it stays.
  return r0<${paper}?solid(r)*mix(1.,.4,cue.x):solid(r0);
}
`;

export const players = (n) => playerGLSL.replace('PLAYERS', String(n));

// The label is printed on a straight strip that is bent round the hole.
function label() {
  const wide = 2048,
    tall = 256;
  const canvas = globalThis.document?.createElement('canvas');
  if (!canvas) return new T.DataTexture(new Uint8Array([90, 0, 0, 255]), 1, 1);
  canvas.width = wide;
  canvas.height = 2 * tall;
  const c = canvas.getContext('2d');
  c.fillStyle = '#000';
  c.fillRect(0, 0, wide, 2 * tall);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = '#f00';
  c.strokeStyle = '#f00';
  for (const s of [0, 1]) {
    const y = s * tall;
    for (const [at, thick] of [
      [10, 5],
      [22, 2],
      [226, 2],
      [240, 6],
    ])
      c.fillRect(0, y + at, wide, thick);
    for (const half of [0, 1]) {
      const x = half * (wide / 2) + wide / 4;
      c.font = '700 74px Georgia, "Times New Roman", serif';
      c.fillText('MUSIC OF THE SPHERES', x, y + 82, 930);
      c.font = '700 54px Georgia, "Times New Roman", serif';
      c.fillText('33⅓', x - 330, y + 172);
      c.fillText('STEREO', x + 310, y + 172);
      // A ringed planet as the mark of the house, with the letter of the side.
      c.beginPath();
      c.ellipse(x, y + 172, 118, 22, -0.12, 0, TAU);
      c.lineWidth = 7;
      c.stroke();
      c.beginPath();
      c.arc(x, y + 172, 46, 0, TAU);
      c.fill();
      c.fillStyle = '#000';
      c.font = '700 66px Georgia, "Times New Roman", serif';
      c.fillText('AB'[s], x, y + 175);
      c.fillStyle = '#f00';
      for (const d of [-1, 1])
        for (let i = 0; i < 5; i++) {
          c.beginPath();
          c.arc(x + d * 494 + (i - 2) * 9, y + 82 + 26 * Math.abs(i - 2) - 26, i === 2 ? 9 : 4, 0, TAU);
          c.fill();
        }
    }
  }
  const map = new T.CanvasTexture(canvas);
  map.wrapS = T.RepeatWrapping;
  map.anisotropy = 8;
  return map;
}

export function record(w, count, code) {
  const map = label();
  w.uniforms.print = { value: map };
  const { dispose } = w;
  w.dispose = () => {
    map.dispose();
    dispose?.call(w);
  };
  batch(
    w,
    new T.PlaneGeometry(1, 1, 288, 1),
    count,
    /* glsl */ `
    float r=mix(${hole - 0.03},${rim + 0.03},st.y),a=tau*st.x;
    face=r*vec2(cos(a),sin(a));
    float f=tipped(gl_InstanceID);
    loc=vec3(face.x,-face.y*sin(f),face.y*cos(f));
    who=gl_InstanceID;
    p=(stand[gl_InstanceID]*vec4(loc,1.)).xyz;
  `,
    {
      order: 2,
      material: { transparent: true },
      code: code + 'flat varying int who;varying vec3 loc;varying vec2 face;',
      fragmentCode:
        code +
        /* glsl */ `
        flat varying int who;varying vec3 loc;varying vec2 face;
        uniform sampler2D print;
        float segment(vec2 p,vec4 s){
          vec2 d=s.zw-s.xy;
          return length(p-s.xy-d*sat(dot(p-s.xy,d)/dot(d,d)));
        }`,
      fragment: /* glsl */ `
      vec3 eye=home(who,cameraPosition),sun=facing(who,star);
      vec3 v=normalize(eye-loc);
      float f=tipped(who),own=who==0?1.:0.;
      vec3 n=vec3(0.,cos(f),sin(f));
      float top=step(0.,dot(n,v)),toSun=dot(n,sun)*(2.*top-1.);
      if(top<.5)n=-n;
      float side=who==0?abs(disc.x-1.+top):mod(float(who),2.);
      float at_=length(face);
      // Steps from pixel to pixel across the grooves and along them, on the disc
      // as it lies, before anything on it has moved.
      float step_=length(vec2(dFdx(at_),dFdy(at_)));
      vec2 round2=vec2(dot(dFdx(face),vec2(-face.y,face.x)),dot(dFdy(face),vec2(-face.y,face.x)))/(at_*at_);
      float round_=length(round2);
      // The ringlet that now lies here came from farther out or in.
      float packed=who==0&&at_>${paper}?cue.x:0.;
      // Between the label and the drawn ice a thin sheet stays where it was.
      float bare=packed>0.&&cameFrom(at_)<${paper}?1.:0.;
      if(bare>0.)packed=0.;
      float r=packed>0.?cameFrom(at_):at_,wide=step_*(packed>0.?1./(1.-grip*cue.x):1.);
      float pol=atan(top>.5?face.y:-face.y,face.x);
      float spun=tau*needle.w*(who==0?1.:.7+.1*float(who))+float(who);
      float mat_=pol-spun;
      vec3 c0=dyeOf(who,side,0),c1=dyeOf(who,side,1),c2=dyeOf(who,side,2);

      // Rings of light from the needle push the grooves aside as they pass.
      float ripple=0.,swell=0.;
      if(who==0)for(int i=0;i<4;i++){
        float far=length(loc.xz-waves[i].xy)-4.6*waves[i].z;
        float k=waves[i].w*smoothstep(0.,.35,waves[i].z)*exp(-1.5*waves[i].z);
        ripple+=k*bell(5.*far)*sin(26.*far);
        swell+=k*bell(3.6*far);
      }
      vec3 cut=who==0&&top>.5?cutAt(r,pol,wide,round_):vec3(0.,0.,9.);
      float rr=r+.012*ripple+${(0.4 * pitch).toFixed(3)}*cut.x*disc.z;

      // Sunlight, the shadow of the planet and that of the arm.
      float along=dot(loc,sun),edge=.03+.02*max(0.,-along);
      float shade=step(along,0.)*(1.-smoothstep(${R}-edge,${R}+edge,length(cross(loc,sun))));
      if(own>.5&&f<.01){
        vec2 thrown=loc.xz+sun.xz*(.52+needle.z)/max(.12,sun.y);
        float d=min(segment(thrown,bar[0]),segment(thrown,bar[1]))-.03;
        d=min(d,segment(loc.xz+sun.xz*(.3+needle.z)/max(.12,sun.y),bar[2])-.17);
        shade=max(shade,.9*(1.-smoothstep(.0,.1,d)));
      }
      // On edge to the sun the ice still glimmers; it never goes out at once.
      float day=toSun>0.?mix(.1,1.,smoothstep(0.,.34,toSun)):mix(.1,.34,smoothstep(0.,.3,-toSun));
      float light=day*(1.-.94*shade);

      // Ringlets of ice in black vinyl.
      vec4 grain=fieldAt(neuralB,field1,16,vec2(rr*21.,mat_*1.24));
      // Four looks across the pixel, so that ringlets finer than it are seen as
      // their mean and do not beat against the picture's own grid.
      float broad=noise(vec2(rr*9.,salt+7.*side+float(who))),lines=0.,ice_=0.,ice2=0.;
      float known=1.-smoothstep(.55,1.5,wide*47.);
      for(int i=0;i<4;i++){
        float one=mix(.5,noise(vec2((rr+wide*(float(i)*.3-.45))*47.+.3*grain.x,salt)),known);
        float j=smoothstep(.3,.95,broad*.75+.45*one)*(.45+.55*one);
        lines+=.25*one;ice_+=.25*j;ice2+=.25*j*j;
      }
      float hair=(noise(vec2(rr*171.,salt))-.5)*smoothstep(.006,.002,wide)+.5*smoothstep(.02,.006,wide);
      ice_+=.16*hair;
      float loud_=1.+.3*mix(lightBand(int(11.99*sat((r-2.9)/2.6))),lightBand(min(11,int(11.99*sat((r-2.9)/2.6))+1)),smoothstep(0.,1.,fract(11.99*sat((r-2.9)/2.6))));
      ice_*=loud_;ice2=(ice2+.05*hair*ice_)*loud_*loud_+.02*(1.-known);
      // Drawn together the ice lies closer.
      float dense=1.+1.5*packed*packed;
      vec3 ice=mix(c1,c2,sat(.15+.75*broad+.2*grain.w));
      vec3 color=vec3(.011,.0095,.013)*(1.+.8*lines);
      float grooves=smoothstep(3.08,3.13,r)*(1.-smoothstep(5.36,5.4,r));
      float gap=bell((r-3.78)*17.)+bell((r-4.42)*21.);
      grooves*=1.-gap;
      color+=ice*ice2*grooves*light*.66*dense;
      // From behind the sun shines through the ice.
      color+=c1*mix(ice,vec3(1.),.2)*(.12+ice_)*grooves*smoothstep(0.,.4,-toSun)*(1.-shade)*.9;

      // The sheen of a record: two wedges of light that stand still while the
      // disc turns under them.
      vec3 tangent=normalize(cross(n,loc)),halfway=normalize(sun+v);
      // With the sun behind our back the wedges would open and flood the disc:
      // they keep their angle there, and the light goes out of them.
      float slant=length(halfway-n*dot(n,halfway));
      float across=dot(tangent,halfway)*max(1.,.42/max(slant,.02))+.05*(lines-.5);
      float sheen=(.42*bell(6.*across)+.75*bell(21.*across))*mix(.12,1.,smoothstep(.06,.42,slant));
      sheen*=light*(.5+.8*lines)*(.35+.65*grooves);
      color+=mix(c2,vec3(1.),.45)*sheen*.8;

      // Close by, every groove has two walls, and they are bent by the song.
      float near=smoothstep(.009,.0035,wide)*grooves*own;
      if(near>0.){
        vec3 loud=played(fract((pol-needle.x)/tau));
        float bend=.21*sin(151.*mat_+3.*floor(rr/.03))*(.3+noise(vec2(9.*mat_,floor(rr/.03))))
          +.12*sin(397.*mat_)*noise(vec2(floor(rr/.03)*3.1,23.*mat_))*(1.-smoothstep(.7,2.,397.*round_));
        bend*=1.-smoothstep(.8,2.2,151.*round_);
        float g=fract(rr/.03+bend)-.5;
        float wall=g>0.?1.:-1.;
        vec3 slope=normalize(n+wall*.8*normalize(loc)*(1.-smoothstep(.36,.5,abs(g))));
        float lit_=sat(dot(slope,sun))*light;
        float spec=pow(sat(dot(slope,halfway)),30.)*light;
        float floor_=smoothstep(.02,.11,abs(g));
        vec3 close=mix(vec3(.01),ice*.32,ice_)*(.15+1.2*lit_)*floor_+mix(c2,vec3(1.),.6)*spec*.55*floor_;
        color=mix(color,close,near*.85);
      }

      // The label, and the run-out between it and the song.
      float paper=smoothstep(${hole},${hole + 0.012},r)*(1.-smoothstep(2.86,2.872,r));
      if(paper>0.){
        vec2 uv=vec2(mat_/tau,(r-1.88)/.97);
        float seam=fract(uv.x+.5);
        vec2 dx=vec2(dFdx(uv.x),dFdx(uv.y)),dy=vec2(dFdy(uv.x),dFdy(uv.y));
        dx.x-=floor(dx.x+.5);dy.x-=floor(dy.x+.5);
        uv.y=(1.-side+sat(uv.y))*.5;
        float ink=textureGrad(print,uv,dx*vec2(1.,.5),dy*vec2(1.,.5)).r;
        vec3 stock=mix(c1,c0,.32)*(.86+.2*noise(vec2(r*60.,mat_*40.)));
        vec3 page=mix(stock,mix(c2,vec3(1.),.35),ink);
        page*=.05+.8*light+.1*swell;
        color=mix(color,page+vec3(.5)*light*bell(13.*across)*.06,paper);
      }
      color+=mix(c2,vec3(1.),.4)*light*(.5*bell((r-2.9)*60.)+.55*bell((r-5.44)*50.)+.12*bell((r-3.02)*90.));

      if(own>.5&&top>.5){
        // The needle leaves the groove hot. It cools within a turn.
        float hot=exp(-7.*cut.z);
        vec3 song=mix(mix(aurora[1],c2,.5),vec3(1.,.95,.85),.25+.75*hot)*cut.y*(.9+3.*hot);
        color+=song*mix(1.,.35,shade)*(.4+.6*light);
        // What stands on black vinyl shines in it.
        float x=(r-needle.y)/${pitch.toFixed(4)},behind=fract((pol-needle.x)/tau);
        for(int i=0;i<3;i++){
          float ago=float(i)+behind,d=(x-ago)*${pitch.toFixed(4)};
          vec3 loud=played(ago);
          float h=loud.x*exp(-1.15*ago)*(1.-disc.w)*disc.z;
          vec3 tone_=mix(aurora[0],aurora[1],sat(.3*float(i)+loud.y*.5));
          color+=tone_*h*(.16*exp(-abs(d)*7.)+.05*exp(-abs(d)*2.2))*(.55+.8*lines);
        }
        color+=mix(aurora[0],aurora[1],sat((5.1-r)*.6))*disc.w*disc.z*grooves*(.05+.1*lines);
        vec3 tip=vec3(needle.y*cos(needle.x),needle.z,needle.y*sin(needle.x));
        float far=dot(loc-tip,loc-tip);
        color+=vec3(1.,.78,.5)*(.012/(far+.012))*(.6+1.2*mass.x+punch.x)*(1.-smoothstep(.02,.3,needle.z));
        color+=mix(aurora[0],vec3(1.),.5)*swell*(.1+.55*grooves*(.3+lines));
      }
      else if(who>0){
        float song=bell((r-4.9)*9.)+.5*bell((r-4.6)*4.);
        color+=mix(c1,vec3(1.),.25)*song*(.25+1.1*beat(int(11.99*fract(mat_/tau+.1*float(who)))));
      }
      float open=solid(r)*(1.-smoothstep(5.47,5.5,r));
      if(bare>0.){
        // What stays is ice without the black: seen through where there is little.
        // It thins out in long arms that wind towards the band.
        float bent=pol-spun+2.2*log(at_)-.3*swift;
        float arm_=smoothstep(.3,.72,noise(vec2(cos(bent),sin(bent))*2.6+salt)*.7+noise(vec2(cos(bent),sin(bent))*7.+vec2(at_*1.5,salt))*.3);
        float thin=(.06+.95*smoothstep(.05,.5,ice_*grooves))*mix(1.,.22+.95*arm_,cue.x);
        color=mix(color,color*1.15+ice*.05*light,cue.x);
        open*=mix(1.,.8*thin,smoothstep(0.,.85,cue.x));
      }
      gl_FragColor=vec4(color,mix(1.,open,cue.x>0.&&who==0?1.:step(3.,r))*smoothstep(${hole - 0.01},${hole},at_));
      if(who==0&&(cue.x>0.||cue.z>=0.)){
        vec3 glow=mix(aurora[1],vec3(1.,.9,.68),.6);
        float flow=0.;
        if(bare>0.||at_>5.){
          // Ice on its way: long wisps that wind towards the band.
          float way=at_<cue.y?1.:-1.,turned=pol-spun+way*2.6*log(at_)-.35*swift;
          vec2 q=vec2(cos(turned),sin(turned))*(11.+3.*way)+vec2(0.,at_*3.);
          float wisp=smoothstep(.36,1.,noise(q+salt)*.45+noise(q*3.7+salt)*.35+noise(q*9.+salt)*.2)*cue.x*(1.-cue.x*.3);
          flow=wisp;
          wisp*=smoothstep(${paper},${paper + 0.25},at_)*(1.-smoothstep(4.9,5.5,at_))*max(bare,smoothstep(5.44,5.6,r));
          float under=gl_FragColor.a,cover=.55*wisp,both=under+cover*(1.-under);
          gl_FragColor=vec4((gl_FragColor.rgb*under*(1.-cover)+mix(c1,c2,.45)*light*.46*cover)/max(both,.001),both);
        }
        // It smoulders under the needle, and a wave of light runs out of it.
        float on=bell((at_-cue.y)*5.)*cue.x*cue.x*smoothstep(1.6,0.,cue.z);
        float wave_=wavecrest(at_)*smoothstep(${hole},${hole + 0.1},at_)*(1.-smoothstep(${rim + 0.1},${rim + 0.6},at_));
        // The wave is light on ice: it follows the ringlets and what streams.
        wave_*=mix(.5+.9*ice_,.16+.9*ice_*grooves+1.1*flow,bare);
        gl_FragColor.rgb+=glow*on*(.1+.5*ice_*grooves)+mix(aurora[0],glow,.35)*.6*wave_;
        gl_FragColor.a=max(gl_FragColor.a,.6*sat(wave_));
      }
      if(gl_FragColor.a<.02)discard;
    `,
    },
  );
}

// The song stands up out of the groove behind the needle: a curtain for the
// lows, one for the middles, one for the highs, turn after turn.
export function curtains(w, code) {
  const columns = 128;
  sheet(
    w,
    3 * turns,
    columns,
    9,
    /* glsl */ `
    int layer=idx%3;
    float ago=float(idx/3)+st.x;
    float a=needle.x+tau*ago,mat_=a-tau*needle.w;
    // A note that starts at once must still rise as a slope, not as a thorn.
    vec3 v=vec3(0.);
    for(int i=-3;i<=3;i++)v+=(4.-abs(float(i)))/16.*played(max(.001,ago+.0075*float(i)));
    float level=layer==0?v.x:layer==1?v.y:v.z;
    // At the peak every groove sounds at once, each part of the circle with a
    // register of its own.
    float lane=mod(mat_/tau*24.,12.);
    float now=mix(beat(int(lane)),beat(int(lane)+1),smoothstep(0.,1.,fract(lane)));
    float all=disc.w*(.32+1.15*now+.16*sin(3.*a+swift))*(.62+.16*ago);
    float h=(layer==0?2.3:layer==1?1.7:1.1)*pow(level,1.3)*exp(-.95*ago);
    h=max(h+.05*exp(-ago),all*(layer==0?1.7:layer==1?1.15:.7));
    h*=disc.z*smoothstep(0.,.03,ago)*(1.-smoothstep(${turns - 1}.,${turns}.,ago));
    // It sinks as the sound leaves, and is drawn in with the rest.
    h*=(1.-.85*max(pause.x,pause.y))*(1.-cue.x);
    float fold=st.y*h*(.1*sin(19.*mat_+1.7*float(layer)+.5*swift)+.05*sin(31.*mat_-.8*swift)+.1);
    // Then the turns move in from the edge and fill the whole disc.
    float r=mix(needle.y+${pitch.toFixed(4)}*ago,5.12-.47*ago,disc.w)+.035*(float(layer)-1.)+fold;
    r=drawnTo(r);
    // Where the wave runs, the ice stands up as a wall.
    float wall=wavecrest(r)*(layer==0?1.3:layer==1?.9:.5)*(.75+.25*sin(23.*a+float(idx)));
    h+=wall;
    p=vec3(r*cos(a),.012+h*st.y,r*sin(a));
    paint=mix(aurora[0],aurora[1],sat(.5*float(layer)+.12*float(idx/3)+.25*disc.w*(ago-1.5)));
    paint=mix(paint,aurora[2],st.y*(.5+.25*float(layer)));
    alpha=smoothstep(0.,.12,h)*(layer==0?.8:1.)*mix(exp(-.5*ago),.5,disc.w)*(.75+.5*level);
    if(r>${(rim - 0.06).toFixed(2)})alpha=0.;
    // Seen from close by, the sheet must not begin with an edge.
    alpha*=smoothstep(.002,.04,ago);
    alpha=max(alpha,sat(wall*2.)*.8);
  `,
    {
      code,
      order: 4,
      fragmentCode: code,
      material: { ...additive, side: T.DoubleSide },
      fragment: /* glsl */ `
      float m=atan(at.z,at.x)-tau*needle.w;
      vec2 on=vec2(cos(m),sin(m));
      float rays=noise(on*30.+salt)*.3+noise(on.yx*19.+3.*salt)*.4+noise(on*70.+salt+.3*swift)*.3;
      float up=st.y;
      float veil=(.27+.95*smoothstep(.22,.86,rays))*pow(1.-up,1.25)*smoothstep(0.,.05,up);
      float lower=bell((up-.07)*13.);
      // Right before the lens a curtain would hide everything else.
      float off=.15+.85*smoothstep(1.2,4.5,distance(at,cameraPosition));
      // Its light is lost before the bright face of the planet.
      vec3 ray=normalize(at-cameraPosition);
      // Close by, a sheet that turns away from us must not end in a line.
      float aslant=abs(dot(normalize(vec3(at.x,0.,at.z)),ray));
      off*=mix(smoothstep(.08,.42,aslant),1.,smoothstep(3.,7.,distance(at,cameraPosition)));
      float to=-dot(cameraPosition,ray);
      if(distance(at,cameraPosition)<to){
        // Only the part of the planet that stands above the record is seen.
        float down=-cameraPosition.y/ray.y;
        float under=down>0.&&down<to?smoothstep(${hole},${paper},length(cameraPosition.xz+ray.xz*down)):0.;
        off*=mix(.1,1.,max(under,smoothstep(${R - 0.3},${R + 0.12},length(cameraPosition+ray*to))));
      }
      gl_FragColor=vec4(paint,off*alpha*(.62*veil+.5*lower*(.4+rays)*(1.-.65*disc.w)));
    `,
    },
  );
  // Sparks from the needle, along the groove and up, harder on a beat.
  scatter(
    w,
    520,
    /* glsl */ `
    float hot=fract(id*.61803),lag=fract(id*.7548777),t=fract(lag+clock*(.35+.4*hot));
    vec3 out_=vec3(cos(needle.x),0.,sin(needle.x)),along=vec3(-out_.z,0.,out_.x);
    float kick=.25+1.1*punch.x+.5*mass.x;
    p=out_*needle.y+along*(.04+t*(.3+1.1*hot)*kick)+out_*(hot-.5)*.5*t*kick;
    p.y=.02+sin(pi*t)*.4*kick*fract(id*.4142);
    paint=mix(vec3(1.,.9,.7),aurora[1],t);
    alpha=(1.-t)*(.1+.8*kick)*(1.-smoothstep(.01,.06,needle.z));
    size=.006+.011*hot*hot;
  `,
    { points: true, order: 6, code },
  );
  // Crumbs of ice beyond the rim. They jump when a ring of light arrives.
  scatter(
    w,
    9000,
    /* glsl */ `
    float a=tau*fract(id*.980143)+swift*.021+.25*A.x+.12*C.y;
    float far=pow(hash21(vec2(id,salt)),5.);
    float r=5.6+.05*abs(A.z)+.05*E.x+far*1.5;
    float f=disc.y,lift_=.03*C.w+.05*E.z*(.4+3.*far);
    for(int i=0;i<4;i++){
      float d=length(r*vec2(cos(a),sin(a))-waves[i].xy)-4.6*waves[i].z;
      lift_+=.2*waves[i].w*exp(-1.5*waves[i].z)*bell(3.*d)*hash21(vec2(salt,id));
    }
    // It follows the ice in, every grain a little later than the last, and out again.
    float held=cue.x*(.55+.45*hash21(vec2(salt,id+9.))),lie=cue.y+(r-cue.y)*(1.-grip*held);
    lift_*=1.-held;
    vec2 flat_=lie*vec2(cos(a),sin(a));
    p=vec3(flat_.x,lift_*cos(f)-flat_.y*sin(f),flat_.y*cos(f)+lift_*sin(f));
    float dark=step(dot(p,star),0.)*(1.-smoothstep(${R - 0.1},${R + 0.1},length(cross(p,star))));
    size=(.02+.011*B.x+.01*F.x)*(.5+.8*hash21(vec2(salt,id)));
    // Each grain turns its other color to us as its part of the disc comes over.
    float tone=sat(.42+.58*D.x+.31*E.y),mine=smoothstep(0.,.18,disc.y/pi-.41*(1.+sin(a)));
    paint=mix(mix(dyeOf(0,disc.x,1),dyeOf(0,disc.x,2),tone),mix(dyeOf(0,1.-disc.x,1),dyeOf(0,1.-disc.x,2),tone),mine);
    alpha=(.3+.14*lightBand(idx)+.1*B.y)*(1.-.85*dark);
  `,
    { code },
  );
  // Ice on its way to the band, and the thread of it that the raised needle
  // draws up. Both are there only while the ice is drawn together.
  const stream = scatter(
    w,
    3200,
    /* glsl */ `
    float lag=hash21(vec2(id,salt+1.7)),some=hash21(vec2(salt+5.3,id)),t=fract(lag+swift*(.13+.09*some));
    float life=smoothstep(0.,.12,t)*smoothstep(1.,.82,t);
    paint=mix(dyeOf(0,disc.x,1),dyeOf(0,disc.x,2),some);
    if(idx<2600){
      float from=mod(id,2.)<1.?mix(${paper + 0.05},3.4,some):mix(5.1,6.3,some);
      float s=t*t*(3.-2.*t),r=mix(from,drawnTo(mix(from,cue.y,.35)),s);
      float a=tau*hash21(vec2(id,salt+11.9))+swift*.05+1.1*s;
      p=vec3(r*cos(a),(.05+.12*(some-.5))*sin(pi*t),r*sin(a));
      size=.012+.014*hash21(vec2(id,salt+23.1));
      float dark=step(dot(p,star),0.)*(1.-smoothstep(${R - 0.1},${R + 0.1},length(cross(p,star))));
      alpha=.75*life*cue.x*(1.-.85*dark);
    }else{
      float a=needle.x+(1.-t)*(some-.5)*1.5,s=t*t;
      float r=mix(cue.y+(hash21(vec2(id,salt+23.1))-.5)*.5,needle.y,s);
      float twist=6.*t+tau*some,off_=.1*(1.-s);
      p=vec3(r*cos(a),needle.z*s+.02,r*sin(a))+off_*vec3(cos(twist),0.,sin(twist));
      paint=mix(paint,vec3(1.,.66,.34),s)*1.4;
      size=.011+.009*hash21(vec2(id,salt+23.1));
      alpha=life*cue.x*smoothstep(.1,.5,needle.z);
    }
  `,
    { code, order: 6 },
  );
  w.updates.push(() => {
    stream.visible = w.uniforms.cue.value.x > 0.004;
  });
}
