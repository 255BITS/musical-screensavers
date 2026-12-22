import * as T from 'three';
import { backdrop, stageGLSL } from '../stage.js';
import { noCull, shader, uniform } from '../../world.js';
import { horses, places } from './carving.js';

// The lamp, the round room it lights, and the drum that turns about it.
export const wall = 7.6;
const rim = 2.72;

export const lanternGLSL = /* glsl */ `
vec3 lampTint(){return mix(vec3(1.,.72,.42),dye[1],.45)*(.94+.16*punch.x+.1*mass.x);}
// Unlit plaster, and what a shadow is made of.
vec3 nightTint(){return mix(vec3(.012,.022,.05),dye[0],.16);}
// The wall at an angle and a height. The drum of the lamp is painted with
// hills, and pierced with stars.
vec3 plaster(float a,float y,float soft){
  float high=smoothstep(.2,6.4,y);
  vec4 wash_=fieldAt(neuralA,field1,16,vec2(a*2.2,y*.5)+salt);
  float glow=exp(-sq((y-1.2)/3.3))*(.86+.16*wash_.x)*(.35+.65*bell(a*.62));
  vec3 lamp=lampTint();
  vec3 c=nightTint()*(1.1-.35*high)+lamp*lamp*glow*.62+dye[0]*.14*high*(.8+.3*wash_.y);
  for(int i=0;i<3;i++){
    float k=float(i),x=a*(1.5+.55*k)-swift*(.035+.03*k)+7.3*k+salt;
    float h=1.75-.55*k+(.5-.09*k)*sin(x*1.7+1.3*sin(x*.8))+.12*sin(x*4.3+k);
    float inside=smoothstep(.03+soft,-.03-soft,y-h);
    c=mix(c,c*(.76-.05*k)+nightTint()*.25,inside);
  }
  vec2 g=vec2((a+.012*swift)*9.,y*1.35),cell=floor(g);
  float s=hash21(cell+3.);
  vec2 o=fract(g)-.5-.32*(vec2(hash21(cell+11.),hash21(cell+23.))-.5);
  c+=lamp*step(.55,s)*smoothstep(2.9,4.2,y)*smoothstep(.075+soft,.02,length(o*vec2(.84,.74)))*(.35+.5*lightBand(int(s*97.)));
  return c;
}
// The room as something shiny sees it.
vec3 around(vec3 d){
  vec3 lamp=lampTint();
  return nightTint()+lamp*lamp*.5*bell(1.7*(d.y-.08))*(.55-.45*d.z)*smoothstep(-.5,.1,d.y);
}
`;

export function room(w) {
  backdrop(
    w,
    /* glsl */ `
    ${lanternGLSL}
    vec3 sky(vec3 ray,vec2 xy){
      vec2 o=cameraPosition.xz,d=ray.xz;
      float A=dot(d,d),B=dot(o,d),C=dot(o,o)-${(wall * wall).toFixed(2)};
      float t=(-B+sqrt(max(0.,B*B-A*C)))/A;
      vec3 hit=cameraPosition+ray*t;
      if(hit.y>0.)return plaster(atan(hit.x,-hit.z),hit.y,0.);
      // The floor is dark and polished: the wall hangs in it upside down.
      vec3 at=cameraPosition-ray*cameraPosition.y/ray.y;
      vec3 up=vec3(ray.x,-ray.y,ray.z);
      vec3 far=at+up*(length(hit-cameraPosition)-length(at-cameraPosition));
      float grain=.85+.3*noise(vec2(at.x*2.,at.z*26.));
      vec3 c=nightTint()*.35+plaster(atan(far.x,-far.z),max(0.,far.y),.35)*(.13+.5*pow(1.-abs(ray.y),6.))*grain;
      return c*(.35+.65*smoothstep(2.6,4.4,length(at.xz)));
    }
  `,
  );
  // One line on the lathe for each material.
  const brass = 1,
    lacquer = 0,
    glass = 2;
  const floor = horses.floor;
  const parts = [
    [lacquer, [2.86, 0], [2.9, 0.03], [2.9, 0.16], [2.86, 0.2], [2.6, 0.215]],
    [brass, [rim - 0.02, 0.215], [rim, 0.24], [rim, 0.385], [rim - 0.012, 0.408], [rim - 0.05, floor]],
    [3, [rim - 0.05, floor], [0.4, floor]],
    [brass, [0.5, floor], [0.5, 0.46], [0.46, 0.49], [0.37, 0.51]],
    [glass, [0.3, 0.5], [0.37, 0.6], [0.39, 0.8], [0.36, 1.1], [0.28, 1.36], [0.22, 1.48]],
    [brass, [0.3, 1.46], [0.32, 1.49], [0.3, 1.53], [0.2, 1.6], [0.12, 1.7], [0.07, 1.8], [0.001, 1.84]],
  ];
  for (const [kind, ...line] of parts) {
    const geometry = new T.LatheGeometry(
      line.map(([r, y]) => new T.Vector2(r, y)),
      kind === glass ? 48 : 144,
    );
    w.scene.add(
      noCull(
        geometry,
        shader(
          { ...w.uniforms, kind: uniform(kind) },
          /* glsl */ `
          varying vec3 at,norm;
          void main(){at=position;norm=normal;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}
        `,
          /* glsl */ `
          ${stageGLSL}
          ${lanternGLSL}
          uniform float kind;
          uniform vec4 ring;
          varying vec3 at,norm;
          void main(){
            vec3 v=normalize(cameraPosition-at),n=normalize(norm);
            if(dot(n,v)<0.)n=-n;
            float nv=sat(dot(n,v)),edge=pow(1.-nv,4.),r=length(at.xz);
            vec3 back=reflect(-v,n),lamp=lampTint();
            vec3 c;
            float alpha=1.;
            if(kind==2.){
              // Frosted glass with the flame behind it.
              float rib=abs(fract(atan(at.z,at.x)/tau*16.+.5)-.5)*2.;
              float heart=bell((at.y-.88)*2.6)*pow(nv,2.5);
              c=lamp*lamp*(.5+.5*nv)*(.75+.35*smoothstep(0.,.5,rib))+vec3(1.,.86,.62)*1.9*heart;
            }else if(kind==1.){
              vec3 key=normalize(vec3(-.45,.72,.6));
              c=vec3(1.,.66,.28)*(around(back)*1.5+.05+.5*sat(dot(n,key))+.9*pow(sat(dot(back,key)),24.))*.75;
              if(r<.7)c+=lamp*lamp*.16;
            }else{
              c=vec3(.012,.011,.016)+around(back)*(.07+.7*edge);
              if(kind==3.){
                float a=atan(at.z,at.x)-ring.x,step_=tau/${places}.;
                float slot=fract(a/step_+.5)-.5,w_=fwidth(r)+.002;
                float spin=smoothstep(.02,.5,ring.y);
                // A gold line under each figure, and the figure's own shade.
                float ray=smoothstep(w_*1.4+.008,.004,abs(abs(slot)-.5)*step_*r)*step(1.05,r)*step(r,2.55);
                float gold=mix(ray,.012/step_,spin);
                gold=max(gold,smoothstep(w_+.008,.004,min(abs(r-1.05),abs(r-2.55))));
                float under=exp(-sq((r-${horses.radius})/.13))*mix(bell(slot*3.4),.55,spin);
                c+=lamp*lamp*.5*exp(-1.1*(r-.5));
                c*=1.-.75*under;
                c=mix(c,vec3(1.,.66,.28)*(.1+.9*exp(-.7*(r-.5))+edge*.4),sat(gold)*.75);
                alpha=.8+.2*sat(gold);
              }else c+=lamp*.02;
            }
            gl_FragColor=vec4(c,alpha);
          }
        `,
          { side: T.DoubleSide, forceSinglePass: true, transparent: kind === 3 },
        ),
        kind === 3 ? -40 : -30,
      ),
    );
  }
}
