import * as T from 'three';
import { batch } from './stage.js';
import { R } from './rings-disc.js';
import { pivot } from './rings-record.js';

const place = 'flat varying int who;varying vec3 loc;';
const vertex = (body) => /* glsl */ `
  who=gl_InstanceID;
  ${body}
  p=(stand[gl_InstanceID]*vec4(loc,1.)).xyz;
`;

// The planet is the spindle. Its belts of cloud turn with the record.
export function planets(w, count, code) {
  batch(w, new T.SphereGeometry(1, 128, 80), count, vertex(`loc=p*${R};`), {
    order: 1,
    code: code + place,
    fragmentCode: code + place + 'uniform vec4 cyclone;',
    fragment: /* glsl */ `
    vec3 sun=facing(who,star),v=normalize(home(who,cameraPosition)-loc);
    vec3 n=normalize(loc);
    float side=who==0?disc.x:mod(float(who),2.),own=who==0?1.:0.;
    float h=n.y,spun=.55*tau*needle.w+1.7*float(who);
    float turned=atan(n.z,n.x)-spun;
    float longitude=mod(turned-cyclone.z+pi,tau)-pi;
    vec2 storm=vec2(.552*longitude,h-cyclone.x)/cyclone.y;
    vec2 rim=storm/vec2(1.32,1.02);
    // The belts part round the storm, and run in six straight stretches about
    // the pole.
    h=cyclone.x+(h-cyclone.x)*(1.-.5/max(1.,dot(rim,rim)));
    h+=.017*smoothstep(.72,.88,abs(h))*(1.-smoothstep(.93,.985,abs(h)))*cos(6.*turned);
    vec2 around=vec2(cos(turned),sin(turned));
    vec2 k=vec2(4.1*turned+sin(14.*h),h*34.)+salt+3.7*float(who);
    vec4 eddy=fieldAt(neuralA,field2,8,vec2(3.*around.x,h*13.)+2.*around.y);
    float cloud=fbm(vec2(6.*around.x+2.*h,h*30.)+eddy.xz*.4)*.5+fbm(vec2(6.*around.y-2.*h,h*30.)+7.)*.5;
    // Over the pole they are drawn out into rings.
    cloud=mix(cloud,.5+.6*(noise(vec2(h*160.,salt))-.5),smoothstep(.9,.985,abs(h)));
    // Notes wrinkle the belts from pole to pole.
    float curl=h+.042*(cloud-.5)+.008*eddy.y+.012*own*partAt(1.,.5+.5*h,turned/tau)*(1.-h*h)*cos(4.*turned);
    float pigment=.62*noise(vec2(salt+5.3*float(who),curl*23.+.8*cloud))+.22*cloud+.18*noise(vec2(curl*71.,salt))+.14*(1.-h*h);
    pigment+=.07*own*mass.x*sin(19.*h);
    vec3 c0=dyeOf(who,side,0),c1=dyeOf(who,side,1),c2=dyeOf(who,side,2);
    // As the record goes over, its rim sweeps the globe and repaints what it has passed.
    float met=0.;
    if(who==0&&disc.y>0.){
      float past=dot(n,vec3(0.,cos(disc.y),sin(disc.y)));
      float over=smoothstep(-.012,.012,n.y>0.?-past:past);
      c0=mix(c0,dyeOf(0,1.-side,0),over);c1=mix(c1,dyeOf(0,1.-side,1),over);c2=mix(c2,dyeOf(0,1.-side,2),over);
      met=exp(-past*past*3000.)*smoothstep(0.,.25,disc.y)*smoothstep(3.14159,2.89,disc.y);
    }
    vec3 color=mix(mix(c0*.8,c1*vec3(.95,.86,.84),smoothstep(.12,.6,pigment)),c2,smoothstep(.5,.96,pigment));
    float far=length(storm);
    if(far<1.8){
      vec2 q=turn(5.6*bell(far*1.12))*storm;
      float lace=fbm(vec2(3.7*q.x,13.*q.y)+salt);
      float d=far+.12*(lace-.5);
      vec3 eye_=mix(mix(c0,vec3(.62,.12,.03),.5),c2,.25+.6*lace);
      eye_+=c2*.35*bell(12.*(d-.72));
      color=mix(color,eye_,.86*(1.-smoothstep(1.02,1.7,far)));
    }
    float day=dot(n,sun);
    // The record throws its shadow on the clouds, as rings do.
    float f=tipped(who);
    vec3 up=vec3(0.,cos(f),sin(f));
    float s=-dot(loc,up)/(abs(dot(sun,up))<1e-4?1e-4:dot(sun,up));
    float shade=s>0.?solidNow(who,length(loc+sun*s)):0.;
    float light=smoothstep(-.06,.95,day)*(1.-.86*shade);
    // Pale clouds would burn out in full sun. The limb is always a little darker.
    color=mix(vec3(dot(color,vec3(.3,.59,.11))),color,.82);
    color*=color*.5+.48;
    color*=.02+(.3+.75*sat(dot(n,v)))*light;
    float edge=pow(1.-sat(dot(n,v)),3.2);
    color+=mix(c2,vec3(1.),.2)*edge*(.03+.42*smoothstep(-.35,.6,day));
    color+=mix(c2,vec3(1.),.5)*met*(.18+.5*sat(day+.2));
    // The curtains light the clouds that face them.
    if(own>.5){
      vec3 glow=vec3(0.);
      float a=atan(n.z,n.x);
      // A broad glow: from so far off no single note throws a stripe.
      float ago=fract((a-needle.x)/tau),loud=0.;
      for(int i=0;i<7;i++)loud+=played(ago+.045*(float(i)-3.)).x/7.;
      float seam=smoothstep(0.,.16,ago)*(1.-smoothstep(.84,1.,ago));
      glow+=mix(aurora[0],aurora[1],.5+.5*n.y)*max(.6*loud*exp(-1.1*ago)*seam,disc.w);
      color+=glow*disc.z*(color*1.5+.018)*bell(1.7*(n.y-.22));
    }
    gl_FragColor=vec4(color,1.);
  `,
  });
}

// The arm stands on a moon.
export function moons(w, count, code) {
  const [x, z] = pivot;
  batch(
    w,
    new T.SphereGeometry(1, 72, 48),
    count,
    vertex(`loc=p*1.42;`).replace('vec4(loc,1.)', `vec4(loc+vec3(${x},-1.3,${z}),1.)`),
    {
      order: 1,
      code: code + place,
      fragmentCode:
        code +
        place +
        /* glsl */ `
        // Two scales of impact basin: the rim is bright on one side and dark
        // on the other.
        vec3 basin(vec3 n,vec3 axis,float scale,vec3 sun){
          vec3 u=normalize(cross(axis,vec3(.31,.2,.9))),w_=cross(axis,u);
          vec2 q=vec2(dot(n,u),dot(n,w_))*scale;
          vec2 tile=floor(q),d=fract(q)-.5+.3*(vec2(hash21(tile),hash21(tile+6.2))-.5);
          float size=.1+.24*pow(hash21(tile-7.1),2.),r=length(d)/size;
          float ring=bell(5.*(r-1.));
          vec2 way=vec2(dot(sun,u),dot(sun,w_));
          return vec3(ring,1.-smoothstep(.6,1.,r),dot(d/max(.001,length(d)),way)*(ring-.8*(1.-smoothstep(.75,1.,r))*smoothstep(.3,.9,r)))
            *smoothstep(.25,.7,dot(n,axis));
        }`,
      fragment: /* glsl */ `
      vec3 sun=facing(who,star),n=normalize(loc),v=normalize(home(who,cameraPosition)-loc-vec3(${x},-1.3,${z}));
      vec3 top=normalize(vec3(.3,.8,.5)),front=normalize(vec3(-.2,-.1,1.));
      vec3 a=basin(n,top,4.2,sun)+basin(n,front,3.4,sun);
      vec3 b=basin(n,top,11.,sun)+basin(n,front,10.,sun);
      float dust=fbm(n.xy*5.+n.z*3.+salt);
      // Old lava plains lie dark in the pale highland, and all of it is dusty.
      float plain=smoothstep(.44,.62,fbm(n.yz*2.3+n.x*1.7+salt*1.3)),fine=fbm(n.xz*23.+n.y*19.);
      vec3 rock=mix(vec3(.105,.095,.1),vec3(.45,.415,.38),sat(.1+.75*dust+.4*(fine-.4)+.2*a.x+.15*b.x-.25*a.y));
      // It is a dark one: the arm must stand out against it.
      rock*=mix(1.,.42,plain)*.5;
      float day=dot(n,sun)+.35*a.z+.25*b.z+.3*(dust-.45)+.35*(fine-.45);
      vec3 color=rock*(.02+.95*sat(day));
      float edge=pow(1.-sat(dot(n,v)),3.);
      color+=mix(dyeOf(who,0.,1),dyeOf(who,1.,1),who==0?faced():0.)*edge*(.02+.2*sat(day+.3));
      gl_FragColor=vec4(color,1.);
    `,
    },
  );
}
