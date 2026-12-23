// What follows him from film to film: the moon of the silent one, on its thread and still
// without color, and a few fish out of the sea, which swim just as well through air.
import * as T from 'three';
import { batch, sheet } from './stage.js';
import { worldGLSL } from './redshift-worlds.js';

export function loot(w) {
  const thread = sheet(
    w,
    1,
    40,
    1,
    /* glsl */ `
    vec3 a=mouth,b=moon.xyz-vec3(0.,moon.w*.97,0.);
    float k=st.x,slack=.25+.12*distance(a,b);
    p=mix(a,b,k);
    p.y-=slack*k*(1.-k)*2.2;
    p.z+=.05*sin(7.*k-5.*clock)*k*(1.-k)*4.;
    vec3 v=normalize(cameraPosition-p),d=normalize(b-a+vec3(0.,-slack*2.2*(1.-2.*k),0.));
    p+=normalize(cross(d,v))*(st.y-.5)*max(.022,.0022*distance(cameraPosition,p));
  `,
    {
      code: 'uniform vec4 moon;uniform vec3 mouth;',
      order: 4,
      fragment: 'gl_FragColor=vec4(vec3(.85,.82,.75),1.);',
    },
  );
  const moon = sheet(
    w,
    1,
    1,
    1,
    /* glsl */ `
    // It always turns its face to us.
    vec3 v=normalize(cameraPosition-moon.xyz),r=normalize(cross(vec3(0.,1.,0.),v)),t=cross(v,r);
    p=moon.xyz+(r*(st.x-.5)+t*(st.y-.5))*moon.w*3.4;
  `,
    {
      code: 'uniform vec4 moon;',
      fragmentCode: worldGLSL + 'uniform vec4 moon;uniform float tip;',
      order: 5,
      material: { transparent: true, depthWrite: false, side: T.DoubleSide },
      fragment: /* glsl */ `
      vec2 q=(st-.5)*3.4;
      float r=length(q),e=fwidth(q.y)*.8+.003,on=smoothstep(e,-e,r-1.);
      vec3 c=plasterMoon(turn(tip)*q,loot.z,e);
      float halo=.34*exp(-3.6*max(0.,r-1.))*smoothstep(1.7,1.3,r);
      float a=max(on,halo);
      gl_FragColor=vec4(mix(vec3(.95,.92,.85),c*1.08,on)*mix(1.,reel.w,.4),a);`,
    },
  );
  const fish = batch(
    w,
    new T.PlaneGeometry(1, 1, 26, 12),
    7,
    /* glsl */ `
    float own=hash21(vec2(id,salt)),x=st.x,a=st.y*tau,big=school.w*(.75+.5*own);
    // From the nose to the tail, which is flat and wide.
    float body=.3*pow(sin(pi*pow(min(1.,x*1.16),.62)),.8)+.035,tail=smoothstep(.76,1.,x);
    vec3 o=vec3(.5-x*1.45,cos(a)*(body+.42*tail)+.04,sin(a)*mix(.42*body,.012,tail));
    o.x-=.2*tail*cos(a)*cos(a);
    // Fins on its back and below.
    o.y+=.15*pow(max(0.,cos(a)),6.)*smoothstep(.2,.36,x)*smoothstep(.72,.5,x);
    float swim=7.*clock+id*2.;
    o.z+=.17*sin(swim-4.2*x)*(.15+x*x);
    n_=vec3(0.,cos(a)*.6,sin(a));
    form=vec3(x,cos(a),own);
    side_=sin(a);
    vec3 place=vec3(-1.4-.86*id-.5*own,1.+.75*sin(id*2.4+1.)+.16*sin(1.7*clock+id),1.15*sin(id*1.9+.6*clock)*free);
    o=o*.62*big+place*mix(.6,1.,free)*mix(.5,1.,big);
    p=school.xyz+vec3(ahead_.x*o.x-ahead_.y*o.z,o.y,ahead_.y*o.x+ahead_.x*o.z);
    n_=vec3(-ahead_.y*n_.z,n_.y,ahead_.x*n_.z);
  `,
    {
      code: 'uniform vec4 school;uniform vec2 ahead_;uniform float free;varying vec3 n_,form;varying float side_;',
      fragmentCode: 'varying vec3 n_,form;varying float side_;',
      order: 1,
      fragment: /* glsl */ `
      vec3 n=normalize(n_),v=normalize(cameraPosition-at);
      if(dot(n,v)<0.)n=-n;
      float day=sat(dot(n,normalize(vec3(.35,.75,.8)))*.6+.4),x=form.x;
      vec3 hue=form.z<.4?vec3(1.05,.4,.06):form.z<.75?vec3(.95,.62,.1):vec3(.1,.5,.72);
      vec3 c=mix(hue*.55,hue,sat(form.y+.7));
      // White bands with dark edges, and rays in the tail.
      float band=min(abs(x-.24),abs(x-.52));
      c=mix(c,vec3(.03,.02,.03),smoothstep(.062,.052,band));
      c=mix(c,vec3(.95,.93,.88),smoothstep(.042,.034,band));
      c*=1.-.35*smoothstep(.74,.9,x)*step(.5,fract(form.y*5.));
      vec2 e=vec2((x-.115)*1.45,form.y*.2-.05);
      float r=length(e);
      c=mix(c,vec3(.95),smoothstep(.052,.045,r));
      c=mix(c,vec3(.01),smoothstep(.034,.027,r));
      c*=.25+1.1*day;
      c+=vec3(.3,.6,.7)*pow(1.-abs(dot(n,v)),3.)*.5+.5*pow(sat(dot(n,normalize(v+vec3(.3,.9,.5)))),30.);
      gl_FragColor=vec4(c,1.);`,
    },
  );
  return { thread, moon, fish };
}
