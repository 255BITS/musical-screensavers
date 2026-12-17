import * as T from 'three';
import { clamp, random, smooth } from './random.js';
import { additive, billboards, noCull, shader, uniform } from './world.js';
import { fieldsGLSL } from './neural.js';
import { accents } from './shaders.js';

// Three independently sampled silhouettes share the flight, wind and
// musical accents. They travel in world space so the lake sees the same
// wing strokes and the same phases of the gallop as the main camera.
const travel = /* glsl */ `
${fieldsGLSL}
${accents}
uniform int kindleRow;
uniform vec4 route,flight;
uniform float clock;
attribute vec4 figure;
varying vec2 disk;
varying vec3 tint;
void main() {
  vec4 mote=texelFetch(neuralA,fieldCell(kindleRow,gl_InstanceID%2048),0);
  float slot=float(gl_InstanceID/1024)-1.;
  bool birds=flight.w>0.;
  float speed=clock*(3.27+.67*route.z)+slot*1.47;
  float gallop=sin(speed);
  vec3 p=figure.xyz;
  float y=0.;
  vec3 ink;
  if(birds){
    float wing=smoothstep(.14,.88,p.y)*(1.-smoothstep(.04,.39,p.x));
    p.y+=wing*(.171*gallop-.079);
    p.z+=wing*(.33+.31*cos(speed));
    p*=1.08+.226*slot;
    y=.47*sin(speed*.51)+.911*slot+.48*route.x*abs(slot);
    ink=mix(vec3(.124,.566,1.),vec3(1.,.774,.37),.5+.44*slot);
  }else if(slot<-.5){
    p*=1.44;
    y=-.38+.129*gallop;
    ink=mix(vec3(1.,.035,.022),vec3(1.,.58,.058),1.-smoothstep(-.66,-.46,p.y));
  }else{
    float leg=1.-smoothstep(-.66,-.144,p.y);
    p.x+=.17*leg*gallop*sign(p.x);
    p.y+=leg*.123*cos(speed);
    p*=1.157;
    y=.169*gallop+.331*slot;
    ink=vec3(1.,.532,.091);
  }
  float u=flight.x;
  float amp=sin(3.141593*u);
  p.x+=slot*(2.947+route.y*.21);
  p.y+=y+p.x*(.141+route.x*.066)*cos(3.141593*u);
  p.z+=.189*slot;
  p*=flight.z;
  p.x=flight.y*(p.x+mix(-11.2,11.2,u));
  p.y+=(birds?4.49:4.92)+(.919+route.x*.51)*amp;
  p.z+=-3.56+1.24*amp*route.y;
  p+=.026*mote.xyz;
  vec4 eye=viewMatrix*vec4(p,1.);
  disk=position.xy;
  float signal=crest(.5+p.x*.061);
  float sparkle=pow(max(0.,sin(clock*(1.31+mote.y)+171.*figure.w)),17.);
  float size=(.056+.056*figure.w+.029*sparkle)*shimmerSize(.45*strike.x+.83*signal);
  eye.xy+=disk*size;
  tint=mix(ink,vec3(1.,.936,.677),.163+.636*sparkle);
  tint*=route.w*(.75+.29*mote.z)*shimmer(.43*strike.y+.94*signal);
  gl_Position=projectionMatrix*eye;
}
`;
const light = /* glsl */ `
varying vec2 disk;
varying vec3 tint;
void main(){
  float d=dot(disk,disk);
  float ray=exp(-min(abs(disk.x),abs(disk.y))*46.-d*4.);
  gl_FragColor=vec4(tint*(3.79*exp(-d*53.)+.342*exp(-d*6.)+.4*ray),1.);
}
`;

// Leave the entire inscription unobstructed, including the approach of
// the first motes. Use the longer of the two gaps around it.
export function passage(title, duration) {
  const before = title.opensAt - 0.8;
  const after = duration - 1.7 - title.endsAt;
  const length = Math.min(12.4, Math.max(before, after));
  const at = before > after ? title.opensAt - length : title.endsAt;
  return { at, length };
}

export function procession(w) {
  const rng = random(w.seed ^ 0xd96ea3);
  const route = new T.Vector4(),
    flight = new T.Vector4();
  const g = billboards(3072, { figure: [3072 * 4, 4] });
  const mat = shader(
    { ...w.uniforms, route: uniform(route), flight: uniform(flight) },
    travel,
    light,
    additive
  );
  const mesh = noCull(g, mat, 4);
  mesh.visible = false;
  w.scene.add(mesh);
  let last, mode, at, length, size;
  return (age, title, duration, narrow) => {
    const v = w.take.verse;
    if (last !== v) {
      last = v;
      const options = ['lights', 'sleigh', 'doves'].filter((name) => name !== mode);
      mode = options[Math.floor(clamp(0.5 + 0.54 * v[8], 0, 0.999) * options.length)];
      ({ at, length } = passage(title, duration));
      if (length < 7.4) mode = 'lights';
      w.passage = { mode, at, length };
      if (mode !== 'lights') {
        const a = w.models.nets.flight.sample(rng, 0.23);
        route.set(a[3], a[4], a[7], 0);
        size = 1.124 + 0.129 * v[10];
        flight.set(0, v[7] < 0 ? -1 : 1, size, mode === 'doves' ? 1 : -1);
        const { figure } = g.attributes;
        const pt = new Float32Array(2);
        for (let i = 0; i < 3072; i++) {
          const net = w.models.nets[mode === 'doves' ? 'dove' : i < 1024 ? 'sleigh' : 'stag'];
          net.between((2 * i + Math.floor(rng() * 2)) % 2048, Math.floor(rng() * 2048), 0.014 * rng(), pt);
          figure.setXYZW(i, pt[0], pt[1], (rng() - 0.5) * 0.125, rng());
        }
        figure.needsUpdate = true;
      }
    }
    const f = (age - at) / Math.max(length, 1);
    const cover = mode === 'lights' ? 0 : smooth(0, 0.16, f) * (1 - smooth(0.84, 1, f));
    mesh.visible = cover > 0;
    if (mesh.visible) {
      flight.x = f;
      flight.z = size * narrow;
      route.w = cover;
    }
    return cover;
  };
}
