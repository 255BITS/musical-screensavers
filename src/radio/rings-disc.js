import * as T from 'three';
import { TAU } from '../random.js';
import { additive, batch, scatter, sheet } from './stage.js';
import { pitch, recordGLSL, turns } from './rings-record.js';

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
vec3 dyeOf(int i,float side,int k){
  vec3 a=side<.5?side0[k]:side1[k];
  if(i==0)return a;
  float h=float(i)*2.4;
  vec3 b=.5+.5*cos(h+vec3(0.,2.1,4.2));
  b=mix(b,vec3(.75,.55,.45),.3);
  return mix(a,k==0?b*b*.3:k==1?b*b*1.1:mix(b,vec3(1.,.95,.85),.7),.85);
}
// How much of the light the record holds back at a distance from the middle.
float solid(float r){
  float v=smoothstep(${hole - 0.02},${hole},r)*(1.-smoothstep(${rim - 0.01},${rim + 0.01},r));
  return v*(1.-.7*(bell((r-3.78)*17.)+bell((r-4.42)*21.)));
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
      float at_=length(face),held=gathered(at_);
      // The ringlet that now lies here came from farther out or in.
      float r=cue.y+(at_-cue.y)/(1.-.97*held),wide=held>0.?min(fwidth(r),.03):fwidth(r);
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
      vec3 cut=who==0&&top>.5?cutAt(r,pol,wide):vec3(0.,0.,9.);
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
      float day=toSun>0.?smoothstep(0.,.16,toSun):.34*smoothstep(0.,.3,-toSun);
      float light=day*(1.-.94*shade);

      // Ringlets of ice in black vinyl.
      vec4 grain=fieldAt(neuralB,field1,16,vec2(rr*21.,mat_*1.24));
      float broad=noise(vec2(rr*9.,salt+7.*side+float(who))),lines=noise(vec2(rr*47.+.3*grain.x,salt));
      float hair=noise(vec2(rr*171.,salt))*smoothstep(.012,.003,wide);
      float ice_=smoothstep(.3,.95,broad*.75+.45*lines)*(.45+.55*lines)+.16*hair;
      ice_*=1.+.3*lightBand(int(11.99*sat((r-2.9)/2.6)));
      vec3 ice=mix(c1,c2,sat(.15+.75*broad+.2*grain.w));
      vec3 color=vec3(.011,.0095,.013)*(1.+.8*lines);
      float grooves=smoothstep(3.08,3.13,r)*(1.-smoothstep(5.36,5.4,r));
      float gap=bell((r-3.78)*17.)+bell((r-4.42)*21.);
      grooves*=1.-gap;
      color+=ice*ice_*ice_*grooves*light*.66;
      // From behind the sun shines through the ice.
      color+=c1*mix(ice,vec3(1.),.2)*(.12+ice_)*grooves*smoothstep(0.,.4,-toSun)*(1.-shade)*.9;

      // The sheen of a record: two wedges of light that stand still while the
      // disc turns under them.
      vec3 tangent=normalize(cross(n,loc)),halfway=normalize(sun+v);
      float across=dot(tangent,halfway)+.05*(lines-.5);
      float sheen=.42*bell(6.*across)+.75*bell(21.*across);
      sheen*=light*(.5+.8*lines)*(.35+.65*grooves);
      color+=mix(c2,vec3(1.),.45)*sheen*.8;

      // Close by, every groove has two walls, and they are bent by the song.
      float near=smoothstep(.011,.004,wide)*grooves*own;
      if(near>0.){
        vec3 loud=played(fract((pol-needle.x)/tau));
        float bend=.21*sin(151.*mat_+3.*floor(rr/.03))*(.3+noise(vec2(9.*mat_,floor(rr/.03))))
          +.12*sin(397.*mat_)*noise(vec2(floor(rr/.03)*3.1,23.*mat_));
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
      gl_FragColor=vec4(color,mix(1.,open,step(3.,r))*smoothstep(${hole - 0.01},${hole},r));
      if(held>0.||cue.z>=0.){
        // The line all of it becomes, and the wave that tears out of it.
        float on=bell((at_-cue.y)*17.)*cue.x*cue.x*smoothstep(1.2,0.,cue.z);
        float wave_=wavecrest(at_)*smoothstep(${hole},${hole + 0.1},at_)*(1.-smoothstep(${rim + 0.4},${rim + 1},at_));
        vec3 glow=mix(aurora[1],vec3(1.,.9,.68),.6);
        // Warm on the line, and the colour of the song on the wave.
        gl_FragColor.rgb+=glow*1.05*on+mix(aurora[0],glow,.45)*.52*wave_;
        gl_FragColor.a=max(gl_FragColor.a,sat(1.3*on+.6*wave_));
      }
      if(gl_FragColor.a<.02)discard;
    `,
    },
  );
}

// The song stands up out of the groove behind the needle: a curtain for the
// lows, one for the middles, one for the highs, turn after turn.
export function curtains(w, code) {
  const columns = 112;
  sheet(
    w,
    3 * turns,
    columns,
    9,
    /* glsl */ `
    int layer=idx%3;
    float ago=float(idx/3)+st.x;
    float a=needle.x+tau*ago,mat_=a-tau*needle.w;
    vec3 v=.25*played(ago-.006)+.5*played(ago)+.25*played(ago+.006);
    if(ago<.01)v=played(ago);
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
    h*=(1.-.85*max(pause.x,pause.y))*(1.-cue.x*smoothstep(3.,0.,cue.z));
    float fold=st.y*h*(.1*sin(19.*mat_+1.7*float(layer)+.5*swift)+.06*sin(47.*mat_-.8*swift)+.1);
    // Then the turns move in from the edge and fill the whole disc.
    float r=mix(needle.y+${pitch.toFixed(4)}*ago,5.12-.47*ago,disc.w)+.035*(float(layer)-1.)+fold;
    r=cue.y+(r-cue.y)*(1.-.97*gathered(r));
    // Where the wave runs, the ice stands up as a wall.
    float wall=wavecrest(r)*(layer==0?.85:layer==1?.6:.38)*(.75+.25*sin(23.*a+float(idx)));
    h+=wall;
    p=vec3(r*cos(a),.012+h*st.y,r*sin(a));
    paint=mix(aurora[0],aurora[1],sat(.5*float(layer)+.12*float(idx/3)+.25*disc.w*(ago-1.5)));
    paint=mix(paint,aurora[2],st.y*(.5+.25*float(layer)));
    alpha=smoothstep(0.,.12,h)*(layer==0?.8:1.)*mix(exp(-.5*ago),.5,disc.w)*(.75+.5*level);
    if(r>${(rim - 0.06).toFixed(2)})alpha=0.;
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
      float rays=noise(on*30.+salt)*.65+noise(on*70.+salt+.3*swift)*.35;
      float up=st.y;
      float veil=(.24+.8*smoothstep(.2,.9,rays))*pow(1.-up,1.25)*smoothstep(0.,.05,up);
      float lower=bell((up-.07)*13.);
      // Right before the lens a curtain would hide everything else.
      float off=.15+.85*smoothstep(1.2,4.5,distance(at,cameraPosition));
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
    // Drawn into the line with the grooves, and thrown out again by the returning wave.
    float held=gathered(r),lie=cue.y+(r-cue.y)*(1.-.97*held);
    lift_*=1.-held;
    vec2 flat_=lie*vec2(cos(a),sin(a));
    p=vec3(flat_.x,lift_*cos(f)-flat_.y*sin(f),flat_.y*cos(f)+lift_*sin(f));
    float dark=step(dot(p,star),0.)*(1.-smoothstep(${R - 0.1},${R + 0.1},length(cross(p,star))));
    size=(.02+.011*B.x+.01*F.x)*(.5+.8*hash21(vec2(salt,id)));
    // Each grain turns its other color to us as its part of the disc comes over.
    float tone=sat(.42+.58*D.x+.31*E.y),mine=smoothstep(0.,.18,disc.y/pi-.41*(1.+sin(a)));
    paint=mix(mix(dyeOf(0,disc.x,1),dyeOf(0,disc.x,2),tone),mix(dyeOf(0,1.-disc.x,1),dyeOf(0,1.-disc.x,2),tone),mine);
    alpha=(.3+.14*lightBand(idx)+.1*B.y)*(1.-.85*dark);
    // On the line its light becomes the line's own.
    alpha*=1.-.85*held*held;
    size*=1.-.4*held;
  `,
    { code },
  );
}
