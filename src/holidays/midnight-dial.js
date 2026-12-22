import { Vector4 } from 'three';
import { scatter } from '../radio/stage.js';
import { uniform } from '../world.js';

// Where the clock of fire hangs, over the place of the town.
export const apex = [0, 12.25, 1];
export const radius = 4.35;
const middle = apex.map((v) => v.toFixed(3)).join(',');

// The face of a clock as wide as the town, in the fire of the shells: a rim
// that closes from hour to hour, and two hands that meet at the top.
export function skyClock(w) {
  // How many hours have struck, the two hands, and seconds since the fall.
  const state = (w.uniforms.face = uniform(new Vector4(0, 0, 0, 0)));
  scatter(
    w,
    3000,
    /* glsl */ `
    if(face.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,999.);}
    else{
      vec3 dice=fract((id+1.)*vec3(.61803,.75488,.56984));
      vec2 q;
      float on=1.;
      vec3 tint;
      if(id<1100.){
        // The rim runs a little ahead of the last hour.
        float k=dice.x;
        on=smoothstep(0.,.02,face.x/12.-k);
        float a=tau*k,r=${radius}*(1.+.012*(dice.y-.5)+step(.6,dice.z)*.075);
        q=r*vec2(sin(a),cos(a));
        tint=mix(vec3(1.,.55,.16),vec3(1.,.86,.55),dice.y);
        tint+=1.6*exp(-90.*abs(face.x/12.-k))*step(face.x,11.99);
      }else{
        bool longer=id<2300.;
        float a=longer?face.y:face.z,len=longer?.84:.56,wide=longer?.034:.055;
        float k=sqrt(dice.x);
        float taper=wide*(1.25-k)*smoothstep(-.02,.12,k);
        q=${radius}*(vec2(sin(a),cos(a))*len*(k*1.12-.12)+vec2(cos(a),-sin(a))*taper*(dice.y-.5)*2.);
        on=smoothstep(11.6,12.,face.x);
        tint=mix(vec3(1.,.50,.12),vec3(1.,.82,.45),dice.z)*.8;
      }
      float h=max(0.,face.w-.7*dice.z);
      p=vec3(${middle})+vec3(q,.3*(dice.z-.5));
      p.y-=1.1*h*h+.3*h;
      p.x+=.6*(dice.y-.5)*h;
      float spark=pow(.5+.5*sin(clock*(3.+5.*dice.y)+id),4.);
      paint=tint*(.45+1.1*spark+.8*strike.x);
      size=.055+.035*dice.z;
      alpha=on*(1.-smoothstep(1.2,2.8,h));
    }`,
    { points: true, order: 21, code: 'uniform vec4 face;' },
  );
  return state.value;
}
