import * as T from 'three';
import { noCull, shader, uniform } from '../../world.js';
import { fall } from './domino-fall.js';

// The dust the great tower drives out from under itself: a low skirt that runs
// out from the edges of the slab along the wood, thins and settles. It starts
// under the slab and is drawn only for the second and a half after the blow. All of
// this is staging; no recording of dust is behind it.
const around = 192,
  up = 6,
  skirts = 5;

export function dustUp(w, stage, tower) {
  const u = w.uniforms;
  const half = (fall.wide * tower.size * 1.8) / 2,
    front = tower.z + (fall.deep / 2) * tower.size,
    long = fall.tall * tower.size;
  const position = [],
    index = [];
  // A carpet on the wood and four low skirts, one inside the other: (share of the way round, height, skirt).
  for (let s = 0; s < skirts; s++)
    for (let j = 0; j <= up; j++) for (let i = 0; i <= around; i++) position.push(i / around, j / up, s);
  for (let s = 0; s < skirts; s++)
    for (let j = 0; j < up; j++)
      for (let i = 0; i < around; i++) {
        const o = s * (up + 1) * (around + 1) + j * (around + 1) + i;
        index.push(o, o + 1, o + around + 1, o + 1, o + around + 2, o + around + 1);
      }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  const own = {
    ...u,
    slab: uniform(new T.Vector4(tower.x, front + long / 2, half, long / 2)),
  };
  const dust = noCull(
    g,
    shader(
      own,
      /* glsl */ `
      uniform vec4 jolt,slab;
      varying vec3 cloud;
      varying vec3 fade;
      void main(){
        float age=jolt.w-.02*position.z;
        if(age<=0.||age>1.4){gl_Position=vec4(2.,2.,2.,1.);return;}
        // A rounded rectangle round the slab.
        float a=position.x*6.2831853,k=position.z,v=position.y;
        vec2 d=vec2(cos(a),sin(a));
        vec2 edge=d/pow(pow(abs(d.x)/slab.z,6.)+pow(abs(d.y)/slab.w,6.),1./6.);
        vec2 way=normalize(sign(d)*pow(abs(edge)/slab.zw,vec2(5.))/slab.zw);
        float lump=.62+.22*sin(a*11.+k*2.1)+.18*sin(a*23.-k*4.)+.1*sin(a*47.+k);
        float run=1.-exp(-7.*age);
        float reach=(10.-1.3*k)*run*(.6+.45*lump);
        // The first is the carpet; the others stand a little off the wood.
        float high=k<.5?0.:(3.6-.5*k)*(.45+.55*lump)*(1.-exp(-14.*age))*exp(-1.5*age);
        float away=k<.5?v*reach*1.35-.4:reach+.8*v*run-.4;
        vec2 p=slab.xy+edge+way*away;
        cloud=vec3(p.x,.09+v*high,p.y);
        fade=vec3(v,smoothstep(0.,.05,age)*exp(-2.2*age)*(1.-smoothstep(.95,1.4,age)),step(k,.5));
        gl_Position=projectionMatrix*viewMatrix*vec4(cloud,1.);
      }`,
      /* glsl */ `
      uniform vec4 jolt;
      varying vec3 cloud;
      varying vec3 fade;
      float grit(vec2 p){
        vec2 i=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        vec4 h=fract(sin(vec4(dot(i,vec2(127.1,311.7)),dot(i+vec2(1,0),vec2(127.1,311.7)),
          dot(i+vec2(0,1),vec2(127.1,311.7)),dot(i+vec2(1,1),vec2(127.1,311.7))))*43758.5453);
        return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);
      }
      void main(){
        float n=grit(cloud.xz*.55+vec2(jolt.w*.5,cloud.y*.6-jolt.w*1.2));
        n=.65*n+.35*grit(cloud.xz*1.5-cloud.y);
        float v=fade.x;
        // Thick in the middle and nothing at any edge of the sheet.
        float shape=fade.z>.5
          ?smoothstep(0.,.3,v)*(1.-smoothstep(.35,1.,v+.5*(.5-n)))
          :smoothstep(0.,.25,v)*(1.-smoothstep(.1,1.,v+.7*(.5-n)));
        float a=fade.y*shape*(.45+.55*smoothstep(.15,.85,n));
        vec3 c=mix(vec3(.42,.27,.17),vec3(.8,.6,.42),v);
        gl_FragColor=vec4(c,(fade.z>.5?.62:.36)*a);
      }`,
      {
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        forceSinglePass: true,
      },
    ),
    4,
  );
  stage.add(dust);
}
