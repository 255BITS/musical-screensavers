import * as T from 'three';
import { shader, noCull, uniform } from '../world.js';
import { clamp } from '../random.js';
import { studio, stageGLSL, backdrop } from './stage.js';
import { omens } from './dream.js';
import { Wax, pieces, glassRadius } from './wax-troupe.js';

const top = 1.9,
  foot = -1.75,
  wall = -3.6;

const lampGLSL = /* glsl */ `
uniform vec4 ends[${pieces}],tails[${pieces}];
uniform float dyes[${pieces}];
uniform vec4 knead;
uniform vec4 omen;
const float TOP=${top.toFixed(3)},FOOT=${foot.toFixed(3)},WALL=${wall.toFixed(3)};
float glassAt(float y){return 1.62-.14*sq(y+.3)-.06*(y+.3);}
// Three colors of wax: the two dyes, and what both become where it is hot.
vec3 waxDye(float k){return mix(dye[0],mix(dye[2],vec3(1.,.8,.5),.16),k);}
// The room, as the metal and the glass see it.
vec3 room(vec3 r){
  vec3 c=mix(vec3(.012,.008,.02),dye[1]*.06+.012,smoothstep(-.4,.9,r.y));
  float soft=bell((r.x+.62)*5.)*smoothstep(-.1,.1,r.y)*smoothstep(.95,.7,r.y)*smoothstep(-.2,.3,r.z);
  c+=vec3(1.,.86,.7)*soft*1.1;
  c+=vec3(.6,.75,1.)*.5*bell((r.x-.8)*12.)*smoothstep(-.2,.2,r.y);
  return c;
}
// Rounded arches of the seventies, five to a stack, every second one upside down.
vec2 paper(vec2 p){
  p/=1.9;
  float col=floor(p.x+.5);
  p.x-=col;
  p.y+=.5*mod(col,2.);
  float row=floor(p.y);
  p.y-=row;
  float r=p.y>.5?length(p-vec2(0.,.5)):abs(p.x);
  float k=r*13.;
  float band=floor(k);
  float w=fwidth(k)*1.2+.02;
  float line=smoothstep(.47-w,.47,abs(fract(k)-.5));
  return vec2(r>.5?6.+mod(row,2.):band,line);
}
// What the lamp throws on a flat thing at p, whose normal is n.
vec3 thrown(vec3 p,vec3 n){
  vec3 c=vec3(0.);
  for(int i=0;i<${pieces};i++){
    vec4 a=ends[i];
    vec3 d=a.xyz-p;
    float q=dot(d,d);
    c+=waxDye(dyes[i])*a.w*a.w*max(0.,dot(d,n))*inversesqrt(q)/(q*.6+.6);
  }
  vec3 d=vec3(0.,FOOT+.3,0.)-p;
  float q=dot(d,d);
  return c*1.1+mix(dye[0],dye[2],.35)*(1.1+.5*lightLevel.x)*max(0.,-p.z-1.)*.12*exp(-.16*dot(p.xy,p.xy))+mix(dye[2],vec3(1.,.6,.3),.5)*(1.5+.7*lightLevel.x)*max(0.,dot(d,n))*inversesqrt(q)/(q*.5+.5);
}
// The bottle is a lens, and it is never still. Bright lines wander over the wall.
float caustic(vec2 p){
  vec4 f=fieldAt(neuralB,field2,8,p*.9+vec2(.05,-.11)*swift);
  p+=.34*f.xy+.12*sin(p.yx*3.1+.5*swift);
  float a=1.-abs(sin(p.x*2.3+1.4*sin(p.y*1.7+.31*swift)));
  float b=1.-abs(sin(p.y*2.1+1.6*sin(p.x*1.4-.27*swift)+1.));
  return pow(a,7.)+pow(b,7.)+3.*pow(a*b,3.);
}
vec3 wallAt(vec2 p){
  vec2 q=p-vec2(.3,.4);
  vec2 tile=paper(p);
  float k=tile.x;
  vec3 ink=k<1.?vec3(.95,.56,.2):k<2.?vec3(.55,.13,.06):k<3.?vec3(.9,.7,.42):k<4.?vec3(.32,.09,.07):k<5.?vec3(.75,.3,.1):vec3(.16,.07,.07);
  ink=mix(ink,.45*ink+.3*dye[1]+.2*dye[0],.5);
  ink=mix(ink,vec3(.9,.62,.3),.35*tile.y);
  // Flock paper: the raised arches have a nap.
  float nap=.84+.3*noise(p*vec2(90.,60.))*(.4+.6*mod(k,2.));
  vec3 light=thrown(vec3(p,WALL),vec3(0.,0.,1.));
  float r=length(q*vec2(.8,1.));
  float net=caustic(p*1.15)*smoothstep(4.6,1.2,r);
  // The tall soft shadow of the cap and the foot.
  light*=1.+net*(.7+.7*lightLevel.y);
  // A beat runs outward along the arches.
  float ring=bell((k-6.*fract(.5*travel))*.9)*step(k,5.5);
  return ink*nap*light*(1.3+.8*ring*mass.x);
}
`;

const waxGLSL = /* glsl */ `
int near_[22];
int many;
// The exact distance to a round cone, after Inigo Quilez.
float cone(vec3 p,int i){
  vec4 a=ends[i],b=tails[i];
  vec3 d=b.xyz-a.xyz,q=p-a.xyz;
  float l2=dot(d,d),rr=a.w-b.w,a2=l2-rr*rr;
  if(a2<1e-5)return rr>0.?length(q)-a.w:length(p-b.xyz)-b.w;
  float il2=1./l2,y=dot(q,d),z=y-l2;
  vec3 e=q*l2-d*y;
  float x2=dot(e,e),y2=y*y*l2,z2=z*z*l2,k=sign(rr)*rr*rr*x2;
  if(sign(z)*a2*z2>k)return sqrt(x2+z2)*il2-b.w;
  if(sign(y)*a2*y2<k)return sqrt(x2+y2)*il2-a.w;
  return (sqrt(x2*a2*il2)+y*rr)*il2-a.w;
}
float soft(float a,float b,float k){
  float h=max(k-abs(a-b),0.)/k;
  return min(a,b)-h*h*k*.25;
}
float pools(vec3 p){
  // Kicks run out over the molten pool as rings.
  float r=length(p.xz);
  float ring=.022*knead.y*sin(9.*r-7.*clock)*exp(-1.2*r);
  float low=length(p-vec3(0.,-4.12,0.))-2.62-ring;
  float high=length(p-vec3(0.,4.36,0.))-2.62;
  return min(low,high);
}
float wax(vec3 p){
  float d=pools(p);
  for(int n=0;n<22;n++){
    if(n>=many)break;
    d=soft(d,cone(p,near_[n]),knead.x);
  }
  return d;
}
// The same with the dye, which runs together where two pieces do.
float waxInk(vec3 p,out float ink){
  float d=pools(p);
  float sum=.0001,all=.12*.0001;
  float w=exp(-9.*d/.3);
  sum+=w;all+=w*.3;
  for(int n=0;n<22;n++){
    if(n>=many)break;
    float e=cone(p,near_[n]);
    d=soft(d,e,knead.x);
    w=exp(-9.*e/.3);
    sum+=w;all+=w*dyes[near_[n]];
  }
  ink=all/sum;
  return d;
}
`;

function vessel(w) {
  const rows = 40,
    profile = Array.from({ length: rows + 1 }, (_, i) => {
      const y = foot + ((top - foot) * i) / rows;
      return new T.Vector2(glassRadius(y), y);
    });
  const mesh = noCull(
    new T.LatheGeometry(profile, 96),
    shader(
      w.uniforms,
      /* glsl */ `
      varying vec3 at,nor;
      void main(){
        at=position;
        nor=normal;
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }
    `,
      /* glsl */ `
      ${stageGLSL}
      ${lampGLSL}
      ${waxGLSL}
      varying vec3 at,nor;
      void main(){
        vec3 rd=normalize(at-cameraPosition),n=normalize(nor);
        n=normalize(vec3(at.x,length(at.xz)*(.28*(at.y+.3)+.06),at.z));
        float facing=sat(-dot(rd,n));
        // Real glass and oil would bend it more. This much keeps a dancer slim.
        vec3 ray=refract(rd,n,1./1.13);
        vec3 o=at;
        // Where the ray leaves the bottle.
        float a=dot(ray.xz,ray.xz),b=dot(o.xz,ray.xz),far=-2.*b/max(a,.001);
        for(int i=0;i<3;i++){
          vec3 q=o+ray*far;
          float r=length(q.xz);
          far-=(r-glassAt(clamp(q.y,FOOT,TOP)))/max(.2,dot(q.xz,ray.xz)/max(r,.01)+ray.y*(.28*(q.y+.3)+.06));
        }
        if(ray.y<0.)far=min(far,(FOOT-o.y)/ray.y);
        else if(ray.y>0.)far=min(far,(TOP-o.y)/ray.y);
        far=max(far,0.);
        // Keep only the pieces this ray can touch, and add up their glow.
        many=0;
        float start=far;
        vec3 halo=vec3(0.);
        for(int j=0;j<${pieces};j++){
          // One from each half in turn, so neither of two dancers is left out.
          int i=(j&1)*${pieces / 2}+j/2;
          vec4 u=ends[i],v=tails[i];
          vec3 mid=.5*(u.xyz+v.xyz)-o;
          float size=.5*length(u.xyz-v.xyz)+max(u.w,v.w);
          float s=dot(mid,ray);
          float off=length(mid-s*ray);
          float girth=max(u.w,v.w);
          halo+=waxDye(dyes[i])*girth*exp(-max(0.,off-.6*size)*3.4);
          if(off<size+1.25*knead.x+.02&&many<22&&s>-size){
            near_[many++]=i;
            start=min(start,s-sqrt(max(0.,sq(size+1.25*knead.x+.02)-off*off)));
          }
        }
        // The two pools are always there.
        for(int i=0;i<2;i++){
          vec3 mid=vec3(0.,i==0?-4.12:4.36,0.)-o;
          float s=dot(mid,ray),off2=dot(mid,mid)-s*s;
          if(off2<sq(2.62+knead.x))start=min(start,s-sqrt(sq(2.62+knead.x)-off2));
        }
        float t=max(0.,start);
        bool hit=false;
        for(int i=0;i<44;i++){
          if(t>=far)break;
          float d=wax(o+ray*t);
          if(d<.003){hit=true;break;}
          t+=max(.006,d*.94);
        }
        // The oil: hot below, deep above.
        float y=o.y+ray.y*min(t,far)*.6;
        vec3 deep=mix(dye[1],dye[1]*dye[1],.35);
        vec3 oil=deep*(.05+.4*exp(-(y-FOOT)*.8)*(1.+.5*lightLevel.x));
        oil+=mix(dye[2],dye[1],.45)*.46*exp(-(y-FOOT)*2.1);
        vec3 c;
        if(hit){
          vec3 p=o+ray*t;
          const vec2 e=vec2(1.,-1.);
          float h=.006,ink;
          waxInk(p,ink);
          vec3 m=normalize(e.xyy*wax(p+h*e.xyy)+e.yyx*wax(p+h*e.yyx)+e.yxy*wax(p+h*e.yxy)+e.xxx*wax(p+h*e.xxx));
          float nv=sat(-dot(m,ray));
          // The bulb is under the pool. Light comes up through the wax itself,
          // so thin parts and undersides glow and thick ones keep their color.
          vec3 bulb=normalize(vec3(0.,FOOT-.4,0.)-p);
          float through=sat(wax(p+bulb*.34)/.34);
          float thin=sat(1.+wax(p+ray*.24)/.24);
          float height=sat((p.y-FOOT)/(TOP-FOOT));
          vec4 grain=fieldAt(neuralA,field1,16,p.xy*1.9+p.zx*.8+vec2(0.,-.13)*swift);
          vec4 warm=fieldAt(neuralA,field3,8,p.xz*1.3+p.y+.07*swift);
          float heat=sat(1.08-.95*height+.12*warm.x+.24*knead.y);
          vec3 base=waxDye(sat(ink+.13*grain.x));
          vec3 hot=mix(base,mix(dye[2],vec3(1.,.72,.3),.55),.6);
          float under=.5+.5*dot(m,bulb);
          vec3 lit=base*(.2+.32*under*under)+hot*heat*(.24+.85*under*under)*(.5+.6*through);
          lit+=mix(base,hot,.5)*(.55*thin*(.45+.55*heat)+.34*pow(1.-nv,2.4));
          // Slow veins, as if the dye had never quite mixed.
          float vein=bell((fract(1.5*grain.y+.8*p.y+.35*warm.z)-.5)*4.6);
          lit*=.86+.3*vein;
          lit=mix(lit,lit*lit*1.25,.25);
          // Oil and wax hardly differ, so the shine is a soft one.
          vec3 r=reflect(ray,m);
          lit+=vec3(1.,.9,.82)*(.34*bell((r.x+.55)*3.2)*smoothstep(.0,.5,r.y)*smoothstep(-.1,.4,r.z)+.5*pow(sat(dot(r,normalize(vec3(-.45,.62,.64)))),46.));
          c=mix(lit,oil*1.6,1.-exp(-.17*max(0.,t-.4)));
        }else{
          vec3 q=o+ray*far;
          // Through the back of the bottle the wall is the wrong way round.
          vec3 nb=-normalize(vec3(q.x,0.,q.z)),away=refract(ray,nb,1.5);
          if(dot(away,away)<.1)away=ray;
          away.z=min(away.z,-.25);
          vec3 seen=wallAt((q+away*(WALL-q.z)/away.z).xy);
          c=oil+seen*mix(vec3(.3),dye[1]*1.6,.8)*.8;
        }
        c+=halo*mix(vec3(1.),dye[1]*1.4,.45)*(hit?.05:.19)*(.8+.5*lightLevel.y);
        // The glass itself: a dark edge, a bright one, and the window.
        float edge=pow(1.-facing,3.6);
        c*=1.-.62*smoothstep(.62,.95,1.-facing);
        vec3 r=reflect(rd,n);
        c+=room(r)*(.035+.75*edge)+dye[2]*.16*bell((facing-.2)*13.);
        c+=vec3(1.,.93,.86)*.3*bell((n.x+.7)*19.)*smoothstep(-1.5,-.9,at.y)*smoothstep(1.6,1.,at.y)*(.75+.25*step(.05,abs(at.y-.35)));
        c+=vec3(1.,.93,.86)*.1*bell((n.x-.8)*24.)*smoothstep(-1.4,-.6,at.y)*smoothstep(1.4,.6,at.y);
        gl_FragColor=vec4(max(c,vec3(0.)),1.);
      }
    `,
    ),
    1,
  );
  w.scene.add(mesh);
}

// Spun copper under the glass and over it.
function metalwork(w) {
  const turned = (points) =>
    new T.LatheGeometry(
      points.map(([r, y]) => new T.Vector2(r, y)),
      96,
    );
  const rim = glassRadius(foot),
    neck = glassRadius(top);
  const base = turned([
    [2.1, -3.4],
    [2.02, -3.3],
    [1.76, -2.9],
    [1.55, -2.42],
    [1.47, -2.05],
    [rim + 0.12, -1.86],
    [rim + 0.13, -1.74],
    [rim + 0.1, -1.68],
    [rim + 0.005, -1.67],
  ]);
  const cap = turned([
    [neck + 0.005, 1.83],
    [neck + 0.07, 1.84],
    [neck + 0.09, 1.9],
    [neck + 0.05, 1.98],
    [neck - 0.03, 2.3],
    [neck - 0.14, 2.7],
    [neck - 0.2, 2.76],
    [0, 2.79],
  ]);
  for (const g of [base, cap]) {
    w.scene.add(
      noCull(
        g,
        shader(
          w.uniforms,
          /* glsl */ `
          varying vec3 at,nor;
          void main(){
            at=position;nor=normal;
            gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
          }
        `,
          /* glsl */ `
          ${stageGLSL}
          ${lampGLSL}
          varying vec3 at,nor;
          void main(){
            vec3 v=normalize(cameraPosition-at),n=normalize(nor);
            if(dot(n,v)<0.)n=-n;
            // Lathe marks, too fine to count.
            n=normalize(n+vec3(0.,.035*(noise(vec2(at.y*150.,3.))-.5),0.));
            vec3 r=reflect(-v,n);
            vec3 copper=mix(vec3(.98,.55,.32),dye[2],.12);
            vec3 c=copper*room(r)*1.5;
            // The wall behind the viewer is warm with the light of the lamp.
            vec3 glow=waxDye(.4);
            c+=copper*glow*(.05+.16*smoothstep(-.2,.9,-r.z)+.1*smoothstep(-.6,.6,r.y)*step(at.y,0.));
            float lip=at.y<0.?exp(-abs(at.y+1.68)*7.):exp(-abs(at.y-1.84)*9.);
            c+=copper*mix(dye[2],vec3(1.,.55,.2),.5)*lip*(at.y<0.?1.3:.35)*(.8+.5*lightLevel.x)*(.35+.65*sat(at.y<0.?n.y:-n.y+.5));
            c*=.45+.55*smoothstep(0.,.3,abs(n.z)+.2);
            gl_FragColor=vec4(c,1.);
          }
        `,
          { side: T.DoubleSide, forceSinglePass: true },
        ),
        0,
      ),
    );
  }
}

// A lava lamp that keeps company. Its wax is thirty soft pieces, which are
// blobs most of the time, and once in a while a dancer, a hand or two lovers.
export function lava(models, seed) {
  const w = studio(models, seed, 'lava', { bloom: 0.13, exposure: 0.95 });
  w.palette(
    [0xff2456, 0x5a22e0, 0xffa03c],
    [0xff4312, 0x7a1fd0, 0xffb23c],
    [0xff3f9a, 0x1767d8, 0xffb765],
    [0xff5630, 0x1546e6, 0xffc23e],
  );
  const u = w.uniforms,
    vectors = () => uniform(Array.from({ length: pieces }, () => new T.Vector4()));
  u.ends = vectors();
  u.tails = vectors();
  u.dyes = uniform(new Float32Array(pieces));
  u.knead = uniform(new T.Vector4(0.34, 0, 0, 0));
  const omen = omens(w, { rest: 36, first: 15, rise: 1.6, hold: 13.6, fall: 1.2 });
  const wax = new Wax(
    w.design,
    Array.from({ length: pieces }, (_, i) => w.sample(i % 3)),
  );
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const tick = (dt) =>
    wax.step(dt, {
      punch: w.meter.response.punch,
      bands: w.meter.resonance,
      view: w.movement.action.pose,
      response: w.meter.response,
      stroke: w.stroke,
      rare: omen.value.y,
      calm: still.matches,
    });
  tick(1 / 30);
  tick(1 / 30);
  let near = 0;
  w.simulations.push((dt) => {
    tick(dt);
    // Come closer when there is somebody to look at.
    near += (Number(wax.act !== 'lamp') - near) * -Math.expm1(-dt * 0.7);
  });
  backdrop(
    w,
    /* glsl */ `
    ${lampGLSL}
    vec3 sky(vec3 ray,vec2 xy){
      vec3 at=cameraPosition+ray*(WALL-cameraPosition.z)/min(ray.z,-.05);
      return wallAt(at.xy);
    }
  `,
  );
  metalwork(w);
  vessel(w);
  w.updates.push((_, fraction) => {
    wax.read(u.ends.value, u.tails.value, u.dyes.value, fraction);
    u.knead.value.set(wax.knead, wax.kick, 0, 0);
    const v = w.movement.pose,
      t = w.time;
    const angle = (0.17 * Math.sin(0.11 * t) + 0.12 * v[4]) * (still.matches ? 0.4 : 1),
      r = 6.25 - 0.85 * near + 0.2 * v[6];
    w.view(
      [r * Math.sin(angle), 0.35 + 0.3 * v[5] - 0.2 * near, r * Math.cos(angle)],
      [0.1 * v[7], 0.04 + 0.03 * clamp(v[8], -1, 1), 0],
      37,
      0.9,
    );
    w.aperture = 7;
  });
  return w;
}
