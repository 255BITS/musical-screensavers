import * as T from 'three';
import { uniform } from '../world.js';
import { clamp, mix, smooth } from '../random.js';
import { sheet } from './stage.js';
import { normals } from './ocean.js';

// hunt: along the picture, up, the way it looks (0 is away, pi is at the
// school), and 0 while it is here. tailBeat: which side it comes from, its stroke.
// The scene supplies acrossView, upView and towardView.
export const hunterGLSL = /* glsl */ `
uniform vec4 hunt;
uniform vec2 tailBeat;
vec3 hunterSeat(){return acrossView()*tailBeat.x*hunt.x+upView()*hunt.y+towardView()*1.3;}
`;

// The shark that comes for the school, sees something bigger, and leaves.
export function hunter(w, hand, facing) {
  const u = w.uniforms;
  const hunt = (u.hunt = uniform(new T.Vector4(99, 0, 0, 1))).value;
  const tailBeat = (u.tailBeat = uniform(new T.Vector2(hand, 0))).value;
  w.updates.push(() => {
    const { x: rare, y: age } = u.omen.value;
    if (rare <= 0 || age > 7.5) return hunt.set(99, 0, 0, 1);
    const come = 1 - (1 - clamp(age / 3.1)) ** 2,
      flee = clamp((age - 3.9) / 2.6);
    hunt.set(
      mix(10, 4.4, come) + 9 * flee * flee,
      0.1 + 0.12 * Math.sin(1.3 * age) - 0.7 * flee,
      Math.PI * (1 - smooth(3.2, 4.4, age)),
      0
    );
    // It beats faster when it runs.
    tailBeat.y = 4.6 * age + 9 * Math.max(0, age - 3.6);
  });
  const code = `
    ${facing}
    ${hunterGLSL}
    // x: towards the nose, y: up, z: to its side.
    vec3 prowl(vec3 q){
      float back=1.4-q.x;
      q.z+=.075*back*back*sin(1.5*back-tailBeat.y)*.62;
      // It bends round when it turns.
      q.z+=.16*back*back*sin(hunt.z)*.7;
      float c=cos(hunt.z),s=sin(hunt.z);
      vec3 v=vec3(c*q.x-s*q.z,q.y,s*q.x+c*q.z);
      return hunterSeat()+1.32*(acrossView()*tailBeat.x*v.x+upView()*v.y+towardView()*v.z);
    }
    float girth(float t){return .47*pow(sin(pi*pow(t,.62)),.85)*(1.-.35*t)*(.62+.38*smoothstep(0.,.16,t))+.03*smoothstep(0.,.1,t);}
  `;
  const fragmentCode = `
    ${normals}
    vec3 coat(vec3 n,float belly,float mark){
      float net=pow(1.-abs(sin(2.6*at.x+1.7*sin(1.9*at.z+.6*swift)+.5*swift)),5.);
      vec3 c=mix(vec3(.03,.07,.11),vec3(.5,.66,.7),belly);
      c*=mark*(.3+.8*sat(.35+.75*n.y)+.5*net*sat(n.y));
      return c+vec3(.02,.09,.13)*(.4+pow(1.-abs(dot(n,normalize(cameraPosition-at))),3.)*2.4);
    }
  `;
  sheet(
    w,
    1,
    90,
    36,
    `
    float t=st.x,a=tau*st.y,r=girth(t);
    p=vec3(1.75-4.1*t,r*sin(a)*.92-.1*bell((t-.1)*7.)*step(sin(a),0.),.8*r*cos(a));
    paint=vec3(t,sin(a),cos(a));
    p=prowl(p);
    if(hunt.w>.5)p=vec3(0.,0.,99.);
  `,
    {
      code,
      fragmentCode,
      fragment: `
      float t=paint.x,y=paint.y;
      float belly=smoothstep(.02,-.22,y+.12*sin(9.*t)*.4);
      float mark=1.;
      // Five gills, a mouth turned down at the corners, a small black eye.
      if(abs(y)<.5)mark-=.75*bell((fract((t-.205-.02*y)*56.)-.5)*5.)*step(.205,t)*step(t,.294)*smoothstep(.5,.35,abs(y));
      float mouth=y+.3+3.2*(t-.05);
      mark-=.85*bell(mouth*15.)*step(.02,t)*step(t,.135)*step(abs(y+.42),.3);
      vec3 c=coat(viewNormal(at),belly,mark);
      float eye=length(vec2((t-.095)*5.2,(y-.18)*.62));
      c=mix(vec3(.002),c,smoothstep(.07,.085,eye));
      c+=.8*bell(40.*length(vec2((t-.091)*5.2,(y-.23)*.62)));
      gl_FragColor=vec4(c,1.);
    `,
    }
  );
  // Back fin, two at the breast, two at the tail, and the small one behind.
  sheet(
    w,
    6,
    8,
    10,
    `
    float k=st.y,c=st.x-.35;
    vec3 root=idx==0?vec3(.35,.36,0.):idx<3?vec3(.62,-.2,idx==1?.24:-.24):idx<5?vec3(-2.22,0.,0.):vec3(-1.35,.14,0.);
    vec3 reach=idx==0?vec3(-.62,.78,0.):idx<3?vec3(-.75,-.42,idx==1?.95:-.95):idx==3?vec3(-.72,.98,0.):idx==4?vec3(-.45,-.62,0.):vec3(-.22,.2,0.);
    float chord=idx==0?.8:idx<3?.52:idx<5?.42:.26;
    p=root+reach*k-vec3(chord*c*(1.-.86*pow(k,.8)),0.,0.);
    p.x-=.22*k*k*length(reach)*.5;
    paint=vec3(k,c,idx>0&&idx<3?1.:0.);
    p=prowl(p);
    if(hunt.w>.5)p=vec3(0.,0.,99.);
  `,
    { code, fragmentCode, fragment: 'gl_FragColor=vec4(coat(viewNormal(at),.12*paint.z,1.-.4*paint.x),1.);' }
  );
}
