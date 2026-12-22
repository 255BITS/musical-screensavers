import { strikesGLSL } from './radio/conduction.js';
import * as T from 'three';
import { vec, surface, Parts } from './craft.js';
import { gradual } from './gradual.js';
import { random, mix } from './random.js';
import { shader, uniform, billboards, noCull, color } from './world.js';
import { accents, noiseGLSL } from './shaders.js';
import { fieldsGLSL } from './neural.js';
import { buffer } from './post.js';
import { WinterMusic } from './winter-music.js';

function winter(w) {
  if (w.uniforms.snowWind) return;
  const music = new WinterMusic(w.models.nets, w.seed);
  w.uniforms.snowWind = uniform(music.wind);
  w.uniforms.meteorCourse = uniform(music.course);
  w.uniforms.meteorLight = uniform(music.light);
  w.simulations.push((dt, air, t) => music.step(dt, air, t));
  w.updates.push((_, fraction) => music.read(fraction));
}

const skyVertex = /* glsl */ `
varying vec3 dir;
void main(){
  dir=position;
  gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
  gl_Position.z=gl_Position.w*.999999;
}
`;
const skyFragment = /* glsl */ `
${strikesGLSL}
${noiseGLSL}
${fieldsGLSL}
${accents}
uniform int veilRow;
uniform float clock,aurora;
uniform vec4 snowWind,meteorCourse,meteorLight;
uniform float bands[12];
uniform vec4 sound;
uniform vec2 drift;
uniform vec3 moon,midnight,dawn,twilight;
uniform float moonRadius;
varying vec3 dir;
float stars(vec2 p, float t,float limit){
  vec2 id=floor(p);
  float seed=hash21(id);
  vec2 loc=fract(p)-.12-.76*vec2(hash21(id+1.7),hash21(id-3.47));
  float d=dot(loc,loc);
  float light=smoothstep(limit,1.,seed)*(.68+.32*sin(seed*718.43+t*2.1));
  return (exp(-d*847.)*2.2+exp(-d*55.)*.19)*light;
}
void main(){
  vec3 d=normalize(dir);
  vec2 uv=vec2(atan(d.x,-d.z),asin(clamp(d.y,-1.,1.)));
  float t=clock;
  float h=uv.y;
  vec3 col=mix(dawn,twilight,smoothstep(-.05,.19,h));
  col=mix(col,midnight,smoothstep(.038,.58,h));
  // Slow magnetic folds and narrow ionized rays use different channels
  // and spatial scales of the same generated auroral sheet.
  vec4 fold=fieldAt(neuralA,veilRow,8,vec2(uv.x*6.8+.079*t,1.+.081*t+drift.x*.066));
  vec4 ray=fieldAt(neuralB,veilRow,8,vec2(uv.x*93.-.58*t+fold.x,3.+.158*t));
  float v=sat(.49+.36*fold.x+.11*ray.z+.14*fold.w);
  col+=vec3(.020,.016,.046)*sq(v)*1.72;
  vec2 st=uv*vec2(max(.42,cos(h)),1.);
  float star=(stars(st*89.,t,.84)+stars(st*41.+.13,t,.93)*1.7)*smoothstep(.035,.28,h)*(.92+.32*ray.z);
  col+=vec3(.7,.82,1.)*star;
  // Multiple strands of the northern lights, with independent fine folds
  // and a moving lower edge. Keep them out of the moon's brightest area.
  float x=uv.x;
  float key=clamp((x+.613)*9.4,0.,11.);
  int k=int(key);
  float note=mix(bands[k],bands[min(k+1,11)],smoothstep(0.,1.,fract(key)));
  float bend=.019*snowWind.y+.022*snowWind.x*cos(5.*x+.58*fold.w)+.067*fold.x+.039*fold.y+.018*ray.y+.026*note-.01*sound.x;
  float bottom=.155+bend+.042*grade.y+.059*sin(x*2.1-t*.154+.78*fold.w);
  float altitude=h-bottom-.027*partAt(1.,.5+.47*x,x*.57)*sin(7.*x+fold.w);
  float column=sat(.49+.29*ray.w+.25*ray.x+.14*fold.z);
  float strength=(.24+.76*sq(.5+.5*sin(x*3.8+t*.12+.51*fold.y)))*column;
  float folded=altitude+.013*sin(33.*x+t*.21+1.81*fold.x);
  float veil=smoothstep(-.032,.02,folded)*exp(-abs(folded)*(10.-2.*ray.w))+
    .53*smoothstep(-.06,.04,altitude)*exp(-abs(altitude)*5.1);
  float high=exp(-abs(altitude-.096-.074*fold.w-.027*ray.x)*21.);
  vec3 aur=mix(vec3(.009,.49,.29),vec3(.066,.086,.46),smoothstep(.015,.21,altitude+.054*ray.x));
  aur=mix(aur,vec3(.318,.049,.239),sat(.06+.08*fold.z+.12*note*sound.y));
  aur=mix(aur,vec3(.45,.045,.21),.51*max(0.,grade.x));
  aur=mix(aur,vec3(.024,.282,.596),.59*max(0.,-grade.x));
  float hem=exp(-sq(123.*folded))*(.53+.34*fold.y+.2*ray.w);
  col+=((veil+.129*hem)*aur+high*vec3(.131,.045,.336))*strength*aurora;
  // The train follows the same azimuth and descent as the head. Both
  // are projected onto the sky, including in the lake's mirror pass.
  if(meteorLight.y>0.){
    float s=(x-meteorCourse.x)/meteorCourse.y;
    float altitude=meteorCourse.z-meteorCourse.w*s+meteorLight.w*4.*s*(1.-s);
    float y=h-altitude;
    float behind=meteorLight.x-s;
    float r=length(vec2(behind*meteorCourse.y,y));
    float a=exp(-r*653.);
    float sigma=.00065+.0039*max(0.,behind);
    float line=exp(-sq(y/sigma))*exp(-abs(behind)*8.4);
    line*=smoothstep(-.006,.0,behind)*smoothstep(.0,.11,s);
    float tail=line*(.59+.16*ray.x+.19*fold.z);
    float flare=exp(-r*93.)+.4*exp(-r*35.);
    vec3 tint=mix(vec3(.39,.71,.91),vec3(.82,.43,.21),sat(.45+.34*snowWind.w));
    col+=meteorLight.y*meteorLight.z*(tint*(tail+.115*flare)+vec3(2.73,2.44,1.91)*a);
  }
  // Milky wisps just above the mountain silhouettes.
  float cloud=.53+.29*fieldAt(neuralB,veilRow,8,vec2(uv.x*4.+t*.041,uv.y*33.+v)).x+.16*fold.x;
  col+=smoothstep(.46,.82,cloud)*exp(-abs(h-.085)*11.)*vec3(.18,.08,.108);
  float md=length(d-moon)/moonRadius;
  col+=vec3(.9,.65,.45)*(.33*exp(-md*.96)+.06*exp(-md*.245));
  if(md<1.02){
    vec2 disc=(d.xy-moon.xy)/moonRadius;
    float relief=fbm(disc*4.7);
    vec3 lunar=mix(vec3(1.4,.91,.49),vec3(3.75,3.04,1.75),smoothstep(.23,.72,relief));
    lunar*=.76+.27*sqrt(max(0.,1.-md*md))+.24*disc.y;
    col=mix(col,lunar,1.-smoothstep(.986,1.,md));
  }
  gl_FragColor=vec4(col,1.);
}
`;
export function sky(
  w,
  {
    moon = [-0.32, 0.265, -1],
    radius = 0.042,
    dawn = 0xfb827c,
    twilight = 0x48559d,
    midnight = 0x05112e,
    aurora = 0.48,
  } = {}
) {
  winter(w);
  const mat = shader(
    {
      ...w.uniforms,
      moon: uniform(vec(moon[0] + w.layout[5] * 0.085, moon[1] + w.layout[7] * 0.035, moon[2]).normalize()),
      moonRadius: uniform(radius * (1 + 0.18 * w.layout[3])),
      dawn: uniform(color(dawn)),
      twilight: uniform(color(twilight)),
      midnight: uniform(color(midnight)),
      aurora: uniform(aurora * (1 + 0.21 * w.layout[6])),
    },
    skyVertex,
    skyFragment,
    { depthWrite: false, side: T.BackSide }
  );
  const mesh = noCull(new T.SphereGeometry(1, 48, 32), mat, 8);
  w.scene.add(mesh);
  return mat;
}

export const peaks = gradual(function* (w, { z = -38, y = -2, h = 15, count = 3, seed = 412 } = {}) {
  const rand = random(seed);
  // Faceted ridge lines. Snow caps stop at differently eroded elevations.
  for (let row = 0; row < count; row++) {
    const base = z - row * 11,
      height = h * (1 + row * 0.42);
    const b = new Parts(w, seed + row);
    const res = 190,
      steps = 7;
    const crest = [];
    let last = 0;
    const weather = w.models.nets.village.sample(rand, 0.17);
    for (let i = 0; i <= res; i++) {
      const x = (i - res / 2) * 1.37;
      const slope = w.models.nets.village.sample(rand, 0.23);
      last = last * 0.87 + slope[1] * 0.062;
      const amp =
        0.54 +
        0.056 * w.layout[1] +
        (0.157 + 0.036 * weather[1]) * Math.sin(x * 0.19 + row * 5 + weather[0]) +
        0.113 * Math.cos(x * 0.43 - row * 0.67) +
        0.166 * Math.cos(0.084 * x + row) +
        last;
      crest.push([x, y + height * amp, base + (rand() - 0.5) * 3 + 4 * Math.sin(x * 0.21 + row)]);
    }
    const rows = Array.from({ length: steps + 1 }, (_, j) => {
      const u = j / steps;
      return crest.map(([x, top, z], i) => {
        const cutoff = 0.27 + Math.sin(i * 0.53 + row) * 0.08 + rand() * 0.126;
        const v = j <= 2 ? u * 3.5 * cutoff : cutoff + ((1 - cutoff) * (j - 2)) / 5;
        return [
          x + u * 3.5 * Math.sin(i * 0.15) + rand() * u,
          mix(top, y - 4, v),
          z + u * 12 + Math.sin(i * 0.92) * 1.4 * u,
        ];
      });
    });
    for (const [a, e, paint] of [
      [0, 2, 0xb7c9ef],
      [2, steps, 0x353964],
    ]) {
      const vertices = [],
        indices = [];
      for (let j = a; j <= e; j++)
        for (let i = 0; i <= res; i++) {
          vertices.push(...rows[j][i]);
          if (i === res || j === e) continue;
          const k = (j - a) * (res + 1) + i;
          indices.push(k, k + res + 1, k + 1, k + 1, k + res + 1, k + res + 2);
        }
      const g = surface(vertices, indices).toNonIndexed();
      g.computeVertexNormals();
      b.part(g, paint, 0, 0, 0);
      yield;
    }
    b.bake();
  }
});

const snowVertex = /* glsl */ `
${strikesGLSL}
${fieldsGLSL}
uniform int frostRow;
uniform float clock;
uniform vec3 volume, offset;
uniform float pace, scale;
uniform vec4 snowWind;
uniform vec2 drift;
uniform float follow;
attribute vec4 flake;
attribute vec2 fall;
varying vec2 p;
varying vec3 state;
void main(){
  float id=flake.w;
  float t=clock;
  vec3 v=flake.xyz*volume;
  ivec2 address=fieldCell(frostRow,gl_InstanceID);
  vec4 crystal=texelFetch(neuralA,address,0);
  vec4 facet=texelFetch(neuralB,address,0);
  float turn=t*.62+id*98.+.24*snowWind.w*crystal.z;
  float flutter=clamp(.34+.24*crystal.z,.05,.68);
  v.y+=(-drift.y*fall.x+.156*crystal.y+.072*facet.z*sin(turn))*pace;
  v.x+=(drift.x*fall.y+.119*snowWind.x+.083*snowWind.z*facet.x+sin(turn+facet.x)*flutter+.28*crystal.w+.31*facet.y)*pace;
  v.z+=(cos(turn*.83+facet.w)*flutter+.23*facet.x)*pace;
  vec3 center=offset+cameraPosition*follow;
  v=mod(v,volume)-.5*volume+center;
  // A patch of snow lifts, curls in the crosswind and settles back.
  vec3 swish=chordAt(.5+.48*sin(.37*v.x),v.z*.078+.037*v.x);
  v.x+=.127*swish.y*cos(v.y)+.093*swish.z*crystal.z;
  v.y+=.121*swish.x+.061*swish.z*facet.x;
  vec4 eye=viewMatrix*modelMatrix*vec4(v,1.);
  float depth=-eye.z;
  float defocus=1.-smoothstep(.52,4.38,depth);
  float size=(.008+.022*id*id)*scale*clamp(1.+.41*crystal.x,.60,1.53);
  float a=t*.71+id*25.+2.08*facet.x+facet.w+.53*snowWind.y;
  p=position.xy;
  float diameter=size*(1.6+defocus*2.3)+depth*.0005;
  // The music carries the snow on the wind. Flakes keep their own size
  // and only catch light as the generated facets turn.
  eye.xy+=p*diameter;
  float energy=clamp(.54+.31*facet.z+.13*sin(a),0.,1.);
  energy*=smoothstep(.24,1.92,depth)*(1.-smoothstep(volume.z*.61,volume.z*1.05,depth));
  vec3 edge=abs(v-center)/volume;
  energy*=1.-smoothstep(.42,.50,max(max(edge.x,edge.y),edge.z));
  state=vec3(energy,defocus,a);
  gl_Position=projectionMatrix*eye;
}
`;
const snowFragment = /* glsl */ `
uniform vec3 snowTint;
varying vec2 p;
varying vec3 state;
void main(){
  float r=length(p);
  if(r>1.)discard;
  float fractal=cos(6.*(atan(p.y,p.x)+state.z));
  float softness=mix(1.-smoothstep(.08+.1*fractal,.54+.21*fractal,r),
                     (1.-smoothstep(.55,.96,r))*.34,state.y);
  float a=(softness+.12*(1.-r))*state.x;
  gl_FragColor=vec4(snowTint,a);
}
`;
export function snowfall(
  w,
  {
    count = 3800,
    volume = [36, 24, 31],
    offset = [0, 0, -9],
    speed = 1,
    size = 1,
    follow = true,
    tint = 0xe0eeff,
    seed = w.seed ^ 72,
    parent = w.scene,
  } = {}
) {
  winter(w);
  const rand = random(seed);
  // Give each flake its own terminal velocity. A changing velocity times
  // an ever-growing clock would teleport flakes after a long session.
  const falls = new Float32Array(count * 2);
  const net = w.models.nets.frost;
  for (let j = 0; j < count; j++) {
    const k = ((j * 89 + 17) % net.count) * net.outputs;
    falls[j * 2] = 0.81 + 0.32 * w.models.frost[k + 1];
    falls[j * 2 + 1] = 0.95 + 0.26 * w.models.frost[k + 3];
  }
  const g = billboards(count, {
    flake: [Array.from({ length: count * 4 }, () => rand()), 4],
    fall: [falls, 2],
  });
  const mat = shader(
    {
      ...w.uniforms,
      volume: uniform(vec(...volume)),
      offset: uniform(vec(...offset)),
      scale: uniform(size),
      pace: uniform(speed),
      snowTint: uniform(color(tint, 1.31)),
      follow: uniform(+follow),
    },
    snowVertex,
    snowFragment,
    { transparent: true, depthWrite: false }
  );
  const mesh = noCull(g, mat, 11);
  parent.add(mesh);
  return mesh;
}

const waterVertex = /* glsl */ `
uniform mat4 mirrorVP;
varying vec4 mirrored;
varying vec3 pos;
void main(){
  vec4 w=modelMatrix*vec4(position,1.);
  pos=w.xyz;
  mirrored=mirrorVP*w;
  gl_Position=projectionMatrix*viewMatrix*w;
}
`;
const waterFragment = /* glsl */ `
${strikesGLSL}
${fieldsGLSL}
uniform int swellRow;
uniform float clarity,gleam,still;
uniform float clock,waves;
uniform vec4 sound;
uniform vec2 ripple;
uniform vec3 pool;
uniform sampler2D mirror;
varying vec4 mirrored;
varying vec3 pos;
${noiseGLSL}
void main(){
  vec2 uv=mirrored.xy/mirrored.w*.5+.5;
  float t=clock*.49;
  vec2 p=pos.xz;
  // Long slopes, capillary wavelets and crests come from two learned
  // output heads. World coordinates keep them attached to the surface.
  vec4 wave=fieldAt(neuralA,swellRow,16,p*vec2(.45,3.51)+vec2(t*.07,t*.53));
  vec4 crossWave=fieldAt(neuralA,swellRow,16,p*vec2(1.52,17.)+vec2(.21*t,t)+wave.wy*.21);
  vec4 capillary=fieldAt(neuralB,swellRow,16,p*vec2(2.95,26.)+vec2(-.5*t,-1.26*t)+crossWave.zx*.31);
  float n=sat(.5+.5*crossWave.x), h=sat(.5+.47*capillary.y),v=sat(.5+.42*wave.x);
  vec2 delta=vec2(.013*crossWave.w+.008*wave.w,
    (n+h+v-1.5)*.06+.021*capillary.w)*waves*(.96+.22*sound.x);
  float age=max(0.,clock-ripple.x);
  float radial=length(p-vec2(ripple.y,-1.17))-age*6.51;
  float ring=exp(-abs(radial)*1.562-age*.828)*sin(radial*10.6+wave.y*.7);
  delta.y+=ring*.018*waves*(.83+.32*wave.x);
  vec3 bow=chordAt(.072*abs(p.y),.067*p.x);
  delta+=waves*vec2(.009*bow.y*wave.z,.017*bow.x*sin(4.6*p.y+wave.x)+.008*bow.z*capillary.x);
  // Stretch the reflected lights down the changing slopes. Reuse the
  // same three taps at every resolution, even in the 60 fps train shot.
  float grazing=1.-abs(normalize(cameraPosition-pos).y);
  float rough=waves*(1.-.59*clarity);
  delta*=1.-.33*clarity;
  vec2 streak=vec2(.004+.005*wave.z,.012+.032*h)*rough;
  vec3 col=.42*texture2D(mirror,uv+delta).rgb+
    .29*(texture2D(mirror,uv+delta*.52+streak).rgb+texture2D(mirror,uv+delta*1.31-streak).rgb);
  vec2 edge=min(uv,1.-uv);
  if(gleam<=1.)col*=smoothstep(.0,.033,min(edge.x,edge.y));
  // Roll off very bright sources before bloom. A moon, a lit window or
  // a line of gold lettering should leave a glimmer on the surface.
  float peak=max(col.r,max(col.g,col.b));
  col/=1.+.59*peak;
  float fres=.205+.68*sq(sq(grazing));
  col*=vec3(.64,.77,.92)*fres*(.63+.63*n+.17*clarity)*gleam;
  // Black ice and no wind: one clean picture of everything above.
  if(still>0.){
    vec3 glass=texture2D(mirror,clamp(uv+delta*.3,.002,.998)).rgb;
    glass/=1.+.22*max(glass.r,max(glass.g,glass.b));
    col=mix(col,glass*vec3(.62,.7,.8)*(1.+.12*wave.x),still);
  }
  col+=pool*(.79+.57*v+.38*n);
  col+=vec3(.041,.087,.118)*max(0.,ring)*waves;
  col+=vec3(.049,.08,.114)*smoothstep(2.,2.74,n+h+v+.14*capillary.w)*waves;
  gl_FragColor=vec4(col,1.);
}
`;
// Planar reflection from a camera physically mirrored across the water.
export function lake(
  w,
  { level = 0, width = 130, depth = 32, z = 6, waves = 1, tint = 0x101e34, gleam = 1, samples = 0 } = {}
) {
  const reflection = buffer(1, 1, true, true),
    other = new T.PerspectiveCamera();
  const vp = new T.Matrix4();
  const ripple = uniform(new T.Vector2(-100, 0));
  const clarity = uniform(0);
  const still = uniform(0);
  w.clarity = clarity;
  w.still = still;
  reflection.samples = samples;
  w.simulations.push((dt, air, t) => {
    if (air.accent.fresh && t - ripple.value.x > 0.61)
      ripple.value.set(t, 2.69 * air.wind + 3.5 * air.accent.code[9]);
  });
  const material = shader(
    {
      ...w.uniforms,
      ripple,
      clarity,
      still,
      mirror: uniform(reflection.texture),
      mirrorVP: uniform(vp),
      pool: uniform(color(tint)),
      waves: uniform(waves),
      gleam: uniform(gleam),
    },
    waterVertex,
    waterFragment
  );
  const plane = new T.Mesh(new T.PlaneGeometry(width, depth), material);
  plane.rotation.x = -Math.PI / 2;
  plane.position.set(0, level, z);
  w.scene.add(plane);
  const d = vec();
  w.reflect = (renderer, width, height) => {
    // Keep the reflection target stable throughout a take.
    const scale = w.mirrorScale || 0.4;
    reflection.setSize(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)));
    other.copy(w.camera);
    other.layers.disable(1);
    // The reflected camera reverses vertical framing as well as pitch.
    // Otherwise a portrait lens shift clamps the lake to a single texel row.
    if (other.view?.enabled) {
      other.view.offsetY = -other.view.offsetY;
      other.updateProjectionMatrix();
    }
    other.position.y = 2 * level - w.camera.position.y;
    w.camera.getWorldDirection(d);
    d.y = -d.y;
    other.lookAt(d.add(other.position));
    other.updateMatrixWorld();
    vp.multiplyMatrices(other.projectionMatrix, other.matrixWorldInverse);
    plane.visible = false;
    renderer.setRenderTarget(reflection);
    renderer.render(w.scene, other);
    plane.visible = true;
  };
  w.reflection = reflection;
  return material;
}
