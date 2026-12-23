import { sheet } from './stage.js';
import { landGLSL } from './terrain-land.js';

// It lies at the head of the bed, and nobody is in it.
export function pillow(w) {
  // A bag: flat at the rim, full in the middle, with four ears.
  const form = /* glsl */ `
  vec3 bag(vec2 g,float side_){
    vec2 e=abs(g);
    float full=pow(max(0.,(1.-sq(sq(e.x)))*(1.-sq(sq(e.y)))),.42);
    vec2 q=g*(1.-.13*(1.-e.yx*e.yx));
    vec3 v=vec3(q.x*9.4,side_*full*(2.9+.25*fieldAt(neuralA,field1,16,g*2.3+4.).x),q.y*8.6);
    // Plump, a little tilted.
    vec3 c=v;
    float a=.2;c.xy=mat2(cos(a),sin(a),-sin(a),cos(a))*c.xy;
    c+=vec3(17.6,2.9,-2.2);
    return c;
  }`;
  sheet(
    w,
    2,
    110,
    90,
    /* glsl */ `
    float s=id<.5?1.:-1.;
    vec2 g=2.*st-1.;
    g=g*(1.5-.5*g*g);
    vec3 a=bag(g,s),dx=bag(g+vec2(.015,0.),s)-a,dz=bag(g+vec2(0.,.015),s)-a;
    own=a;facing=normalize(cross(dz,dx))*s;
    if(facing.y*s<0.)facing=-facing;
    where=vec3(g,s);
    p=own;p.x*=hand;
  `,
    {
      code: landGLSL + form + 'varying vec3 own,facing,where;',
      fragmentCode: landGLSL + 'varying vec3 own,facing,where;',
      fragment: /* glsl */ `
    vec3 n=normalize(facing);
    vec2 g=where.xy;
    vec4 fold=fieldAt(neuralA,field1,16,g*4.2),deep=fieldAt(neuralB,field2,8,g*2.1);
    float rim=1.-max(abs(g.x),abs(g.y));
    n=normalize(n+vec3(fold.x,0.,fold.y)*.2+vec3(deep.z,0.,deep.x)*.14);
    float px=fwidth(rim);
    vec3 c=vec3(.72,.73,.9)*(.75+.25*smoothstep(0.,.12,rim));
    c=mix(c,patches[2],smoothstep(px,-px,rim-.006));
    c=mix(c,patches[2],.75*smoothstep(px,-px,abs(rim-.085)-.004)*step(.3,fract((abs(g.x)>abs(g.y)?g.y:g.x)*26.)));
    gl_FragColor=vec4(hazy(lit(c,own,n,.6+.4*sat(n.y+.5),1.),own),1.);
  `,
    },
  );
}
