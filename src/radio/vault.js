import { studio, backdrop, scatter } from './stage.js';
import { rosette } from './encounters.js';

// Logarithmic perspective. Entering the next octave replaces exactly
// one arch outside the frame. Each arch carries its own mirrored tracery,
// inset rose, tiny subsidiary arches and an illuminated moulding.
export function vault(models, seed) {
  const w = studio(models, seed, 'vault', { bloom: 0.134, exposure: 0.94 });
  w.palette(
    [0x552dc6, 0x09cbc9, 0xffb659],
    [0x3a38d6, 0xef3596, 0xffd461],
    [0x252ebb, 0x8b38f7, 0x4affea],
    [0x971959, 0xfc602f, 0x47c6ff]
  );
  const { sectors, hand, winding, aperture } = rosette(w.design);
  w.uniforms.tracery = { value: new Float32Array([sectors, hand, winding, aperture]) };
  const passage = (w.uniforms.passage = { value: 0 });
  const common = /* glsl */ `
    uniform float passage;
    uniform vec4 tracery;
    float symmetry(){return tracery.x;}
    float scroll(){return tracery.y*(.088*swift+.27*movement.w+.193*wash.y);}
  `;
  backdrop(
    w,
    common +
      /* glsl */ `
    float border(float d,float width,float footprint){
      float f=footprint+.0002;
      return sat((width-abs(d))/f+.5)*min(1.,2.*width/f);
    }
    float pointed(vec2 p){
      // Intersection of the two offset circles forms the pointed head.
      vec2 q=vec2(abs(p.x)+tracery.w,max(0.,p.y));
      return max(length(q)-(1.+tracery.w),-p.y-1.);
    }
    float stone(vec2 q){
      float depth=1.;
      float rib=abs(pointed(q));
      for(int i=0;i<3;i++){
        q.x=2.21*abs(q.x)-1.18;
        q.y=(q.y+.35)*2.21+.04;
        depth*=.45249;
        rib=min(rib,depth*abs(pointed(q)));
      }
      return rib;
    }
    vec3 glass(float hue){
      vec3 pigment=.5+.5*cos(tau*(hue+vec3(.0,.663,.32)));
      // A saturated violet to lime sweep covers the entire nave.
      // Temper that value shift while keeping the difference in hue.
      vec3 glassColor=mix(pigment*pigment,ramp(.5+.5*sin(hue*tau)),.57);
      float y=dot(glassColor,vec3(.21,.72,.07));
      glassColor*=.72/(.39+y);
      return glassColor+max(0.,.31-y)*.26;
    }
    vec3 sky(vec3 ray, vec2 xy){
      vec2 p=xy-vec2(.16*lens.x+.11*sin(.271*swift),.16*lens.y+.12*cos(.197*swift));
      p=turn(scroll())*p;
      p.x*=.96+.071*lens.z;
      float r=max(.0001,length(p));
      float theta=atan(p.y,p.x);
      // Opposite arches reach the window at slightly different times.
      // Keep the octave and the angular seam periodic as the vault opens.
      float wave=sin(3.*theta-.22*swift+.54*wash.y);
      float scale=log2(r),z=scale+passage+.106*wave;
      float slices=symmetry();
      vec2 unit=p/r;
      vec2 path=vec2(cos(tau*z),sin(tau*z));
      vec4 crystal=fieldAt(neuralA,field1,16,2.61*unit+path*.64+salt+.091*swift);
      vec4 metal=fieldAt(neuralB,field2,8,unit*4.32+path*.74-.051*swift);
      vec4 light=fieldAt(neuralB,field3,8,unit*3.19+path*.87+.082*swift);
      float twist=tracery.y*(tracery.z+.077*movement.x+.026*lightLevel.y);
      // Fold each tier along its own arch, periodic across the log
      // radius seam. The engraving stays on the moving voussoirs.
      vec3 fold=chordAt(.5-.5*path.x,theta/tau);
      // Turn successive pairs of arches against one another while the
      // tracery follows the same logarithmic spiral through the join.
      float turnOfKey=.022*fold.y+.016*strain().y*wave;
      float spiral=turnOfKey*path.y+theta+twist*scale+.087*sin(3.*theta+.34*swift)+.039*crystal.x+.027*lean.y;
      float sector=spiral*slices/tau;
      float a=tau*(fract(sector+.5)-.5)/slices;
      float glint=.5+.5*cos(11.*theta+2.41*swift+.81*crystal.z);
      float freq=5.47+5.41*sin(spiral+.21*swift);
      int i=int(freq);
      float amp=mix(lightBand(i),lightBand(i+1),fract(freq));
      float stonework=.51+.096*movement.z+.17*metal.z+.091*light.w;
      float tint=.027*lightLevel.z+.041*inflect.z*sin(4.*theta+2.1*scale);
      float hue=.084*swift+.18*sin(3.*theta+.78*scale)+.13*light.z+.129*wash.x+tint;
      vec3 paint=glass(hue*.76+.21*stonework);
      vec3 edge=mix(dye[2],paint,.37+.29*metal.w);
      vec3 c=mix(vec3(.002,.003,.017),dye[0]*.081,.71+.19*metal.x);
      float blur=max(.00041,length(fwidth(p))/r);
      float radial=exp2(fract(z));
      float focus=bell(.86*(scale+.79));
      for(int j=0;j<2;j++){
        float radius=radial*(j==0?.5:1.);
        float height=(radius-.958)*2.121+.081*fold.x*path.y*wave;
        float gate=smoothstep(.52,.694,radius)*(1.-smoothstep(1.507,1.881,radius));
        float azimuth=a*slices/pi*(1.+.077*fold.z);
        vec2 q=vec2(azimuth*(1.079+.13*height),height);
        q.y+=.14*cos(azimuth*3.14)+.073*crystal.x+.067*lightLevel.x;
        float door=pointed(q);
        float truss=stone(q);
        vec2 wheel=q-vec2(0.,.528);
        float k=length(wheel);
        float petals=6.+mod(slices,4.);
        float b=atan(wheel.y,wheel.x)+.21*swift+.61*movement.y+.43*metal.y+.076*inflect.y+.134*fold.z;
        vec2 v=turn(tau*(fract(b*petals/tau+.5)-.5)/petals)*vec2(k,0.);
        float rose=length((v-vec2(.206,0.))*vec2(.74,1.32))-(.081+.018*lightLevel.w);
        float lace=min(min(abs(k-.359),abs(k-.108)),abs(rose));
        float ornament=min(truss,lace);
        float rib=min(abs(door),abs(door-.123));
        float footprint=blur*2.65;
        float bevel=border(ornament-.031,.012,footprint)+border(rib-.058,.024,footprint);
        float rail=border(ornament,.011,footprint)+border(rib-.061,.006,footprint);
        float seam=border(ornament-.098,.004,footprint);
        float wire=border(k-.414,.009,footprint);
        float window=1.-smoothstep(-.02,.02,door);
        float bevelLight=.54+.29*cos(49.*ornament+.86*metal.w+.76*inflect.x*wave)+.21*light.y;
        float facet=.32+.68*sq(sin(15.43*q.x+3.2*abs(q.y)+.41*crystal.z));
        float shadow=1.-.81*bell(7.4*ornament);
        float trace=bell(7.14*(height+.76*cos(3.*theta-2.2*swift)+.51*metal.z));
        float beam=.134+.39*amp+.29*glint+.34*lightLevel.y+.17*lightLevel.x;
        vec3 stoneColor=mix(dye[0]*.041,paint*.39,window*facet*(.54+.27*light.x))*shadow;
        stoneColor+=paint*bevel*bevelLight*(.28+.68*stonework);
        vec3 illumination=edge*rail*(.34+.51*beam+.57*trace)+paint*seam*.54+dye[2]*wire*beam;
        illumination+=paint*(.126+.32*trace+.26*amp)*exp(-13.*ornament);
        illumination+=glass(hue+.39)*(.21+.39*beam+.38*glint)*(1.-smoothstep(-.01,.02,rose));
        illumination+=dye[2]*(.66+.41*glintHit.w)*bell(32.*k);
        // Sweep the individual facets as if a moving shaft of light
        // were crossing the glass. Leave the stone tracery at rest.
        float shaft=.5+.5*sin(5.73*q.x+3.12*q.y-1.93*swift+.74*inflect.w);
        illumination+=window*paint*shadow*facet*shaft*(.065+.153*lightLevel.x);
        illumination*=1.-smoothstep(.014,.14,blur);
        c+=gate*(stoneColor+illumination);
      }
      float runner=bell(13.*sin(spiral*slices*.5));
      c+=dye[1]*runner*(.13+.42*glint+.29*amp+.22*lightLevel.z);
      c*=.71+.32*focus+.18*lightLevel.y;
      c=mix(mix(paint,dye[2],.5)*(.91+.17*lightLevel.w),c,smoothstep(.0,.087,r));
      return c;
    }
  `
  );
  scatter(
    w,
    1819,
    /* glsl */ `
    float age=fract(passage+.7192*id);
    float r=exp2(3.78*age-2.1);
    float t=tau*id*.611113+salt-tracery.y*.42*age+.13*A.y;
    p=vec3(3.51*r*vec2(cos(t),sin(t))+.168*C.xy,-.81+1.67*age);
    size=(.018+.027*age+.014*B.w)*(.71+.37*lightBand(idx));
    paint=ramp(.67+.31*D.z+.13*E.x);
    alpha=falloff(age)*(.31+.36*F.y+.23*glintHit.z);
  `,
    { points: true, code: common }
  );
  w.updates.push(() => {
    const z = 0.208 * w.time + 0.048 * w.movement.travel + w.uniforms.salt.value;
    passage.value =
      MIDWINTER_QA && Number.isFinite(window.testPassage) ? window.testPassage : z - Math.floor(z);
    w.view([0, 0, 7.7], [0, 0, 0], 42, 1.14);
  });
  return w;
}
