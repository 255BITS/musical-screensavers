// What the stag of light leaves on its way up. The dark above the valley takes
// its weight as the pond did: where it lands, rings go out through the air and
// sparks are thrown up and fall back. Its coat sheds a few more as it flies.
import * as T from 'three';
import { billboards, noCull, shader, uniform } from '../../world.js';
import { additive, scatter, stageGLSL } from '../stage.js';
import { flight, rowAt } from './lampyris-course.js';

const posts = 24, // of the way it goes
  most = 9; // blows of its hoofs: leaving the water, and two for each landing
const code = `uniform vec4 track[${posts}],blow[${most}];uniform float blown[${most}],leapt;`;

export class Wake {
  constructor(w) {
    this.track = uniform(Array.from({ length: posts }, () => new T.Vector4(0, -99, 0, 1)));
    this.blow = uniform(Array.from({ length: most }, () => new T.Vector4(0, -99, 0, 1)));
    this.blown = uniform(new Array(most).fill(99));
    this.leapt = uniform(-1);
    Object.assign(w.uniforms, { track: this.track, blow: this.blow, blown: this.blown, leapt: this.leapt });
    this.meshes = [
      scatter(
        w,
        1500,
        /* glsl */ `
        float r=hash21(vec2(id,4.4)),s=hash21(vec2(id,8.8)),age,big;
        vec3 loose=vec3(r-.5,s-.3,fract(r*17.)-.5);
        if(gl_InstanceID%5<2){
          // Shed on the way.
          float k=u*${(posts - 1).toFixed(1)};
          int i=min(${posts - 2},int(k));
          vec4 at=mix(track[i],track[i+1],k-float(i));
          big=.55*at.w;age=leapt-${flight.toFixed(1)}*u;
          p=at.xyz+loose*big*(1.6+.9*age)+vec3(.15*sin(2.*clock+id),.5*age-.3*age*age,0.)*big;
          alpha=.8*sq(max(0.,1.-age/(1.6+1.6*s)));
        }else{
          // Thrown up by a hoof, in a ring, and back down.
          int i=gl_InstanceID%${most};
          vec4 at=blow[i];
          big=at.w;age=leapt-blown[i]-.08*s;
          float a=6.2832*r,out_=big*(.25+(.9+1.3*s)*(1.-exp(-2.4*age)));
          p=at.xyz+vec3(cos(a)*out_,big*(2.1*(.35+.65*fract(s*7.))*age-1.9*age*age),sin(a)*out_);
          alpha=1.3*sq(max(0.,1.-age/(.9+.7*fract(s*13.))));
        }
        paint=mix(mix(dye[0],dye[1],s),dye[2],exp(-2.*max(0.,age)));
        size=(.028+.03*r)*big;
        alpha*=smoothstep(0.,.12,age)*(.7+.3*sin(5.*clock+40.*r));
        if(leapt<0.||age<0.||alpha<=0.)p=vec3(0.,-99.,0.);
      `,
        {
          order: 13,
          code,
          fragment:
            'float r2=dot(st,st);gl_FragColor=vec4(paint,(1.5*exp(-r2*26.)+.12*exp(-r2*5.)*smoothstep(1.,.6,r2))*alpha);',
        },
      ),
    ];
    const rings = billboards(most, { own: [Array.from({ length: most }, (_, i) => i), 1] });
    this.meshes.push(
      noCull(
        rings,
        shader(
          w.uniforms,
          /* glsl */ `
          ${stageGLSL}
          ${code}
          attribute float own;
          varying vec2 st;
          varying vec2 told;
          void main(){
            int i=int(own+.5);
            vec4 at=blow[i];
            st=position.xy;
            told=vec2(leapt<0.?-1.:leapt-blown[i],at.y);
            gl_Position=projectionMatrix*viewMatrix*vec4(at.xyz+vec3(st.x,0.,st.y)*3.6*at.w,1.);
          }
        `,
          /* glsl */ `
          ${stageGLSL}
          varying vec2 st;
          varying vec2 told;
          void main(){
            float age=told.x,r=length(st)*3.6;
            if(age<0.||r>3.6||told.y<.05)discard;
            // A few waves behind one front, as on the pond.
            float front=.35+1.9*age*exp(-.22*age),back=front-r;
            float wave=exp(-back*back*3.)*sq(.5+.5*cos(9.*back));
            float edge=max(fwidth(r)*2.,.0);
            wave=mix(wave,.35*exp(-back*back*3.),smoothstep(.1,.5,edge));
            float k=smoothstep(0.,.16,age)*exp(-1.9*age)*smoothstep(3.6,2.6,r);
            float floor_=.16*exp(-r*r*1.4)*exp(-2.*age);
            gl_FragColor=vec4(mix(dye[1],dye[2],.35)*(.66*wave+floor_)*k,1.);
          }
        `,
          { ...additive, side: T.DoubleSide },
        ),
        12,
      ),
    );
    this.meshes[1].visible = false;
    w.scene.add(this.meshes[1]);
    this.age = -1;
  }
  set age(seconds) {
    this.leapt.value = seconds;
    for (const m of this.meshes) m.visible = seconds >= 0;
  }
  // The way of the stag is known when its act begins.
  lay(act, stag) {
    this.track.value.forEach((v, i) => {
      const r = rowAt(act.run, (flight * i) / (posts - 1));
      v.set(act.hand * r.x, r.y + 0.75 * r.size, r.z, r.size);
    });
    const blows = [[...stag.middle(act.leaps), 0], ...stag.strikes()];
    blows[0][1] = 0;
    blows[0][3] = 1.95;
    blows[0][4] = 0;
    blows.slice(0, most).forEach(([x, y, z, size, t], i) => {
      this.blow.value[i].set(x, y + 0.03, z, size);
      this.blown.value[i] = t;
    });
  }
}
