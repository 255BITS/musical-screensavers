import * as T from 'three';
import { birds, gallery, places } from './carving.js';

// How a carved figure takes its place: the rings, the pairs that have left
// them, and the wings.
export const pairs = 3;
export const seating = /* glsl */ `
  uniform vec4 ring;
  uniform vec3 seats[${pairs}];
  uniform mat4 free[${pairs}],nest[${pairs}],pinion[${pairs}];
  uniform vec4 gait[${pairs}];
  uniform float hand;
  attribute vec3 quill;
  float phaseOf(int i){return float((${places * 2}-i)%${places})/${places}.;}
  // A wing is drawn flat, as out from the shoulder and back to the tail, and
  // then raised. The hand follows the arm a little late.
  // Held wings stay up and only tremble.
  float held=0.;
  vec3 raise(vec2 q,float side,float t){
    float a=.3+.55*held+.68*(1.-.72*held)*cos(tau*t-1.5*q.x)-.3*q.x;
    return vec3(-q.y-.12*q.x,sin(a)*q.x,side*cos(a)*q.x);
  }
  vec2 bone(float s){
    return mix(vec2(0.),vec2(.27,-.13),min(1.,s/.5))+vec2(.22,.09)*max(0.,s-.5)*2.+vec2(0.,.03*sin(pi*min(1.,s/.5)));
  }
  void feather(float t,float broad,inout vec3 p,inout vec3 n,out vec4 made){
    float s=mix(.04,1.,quill.x),row=quill.y,side=quill.z;
    float q=p.y+.5,x=p.x*2.;
    float open=smoothstep(.25,1.,s),lay=mix(1.72,.32,pow(open,1.15));
    vec2 lead=vec2(cos(lay),sin(lay)),off=vec2(-lead.y,lead.x);
    float len=mix(.27,.5,smoothstep(0.,.8,s))*(1.-.12*smoothstep(.88,1.,s))*(row>.5?.5:1.);
    float wide=broad*mix(.052,.058,s)*pow(sin(pi*min(.985,.14+.84*q)),.5);
    vec2 e=bone(s)+lead*len*q+off*(x*wide-.07*len*q*q*open);
    p=raise(e,side,t);
    vec3 px=raise(e+off*.004,side,t)-p,pq=raise(e+lead*.004,side,t)-p;
    n=normalize(cross(px,pq));
    p+=n*(.01*row+.008*(1.-x*x));
    n=normalize(n-normalize(px)*x*.45);
    made=vec4(1.,q,x,s);
  }
  // Where the wings of a bird are set on.
  vec3 shoulder(vec3 p,float t){return p*1.12+vec3(.09,.03-.045*cos(tau*(t-.03)),.04*quill.z);}
`;
export const shapes = {
  horse: 'stride(phase,p,n);own=position;made=vec4(0.,coat,0.);',
  bird: 'own=position;made=vec4(0.,coat,1.);p.y-=.045*cos(tau*(phase-.03));',
  wings: 'feather(phase,1.,p,n,made);own=p;p=shoulder(p,phase);',
  pinions: 'held=gait[i].w;feather(phase,1.,p,n,made);own=p;p.z+=.04*quill.z;',
  pole: `own=p;made=vec4(2.,0.,0.,0.);p=vec3(p.x*.018,(p.y+.5)*.5,p.z*.018);`,
  // From the gallery of the lamp up and out to the bird.
  arm: `own=p;made=vec4(2.,0.,0.,0.);float q=p.y+.5;
    p=vec3(p.x*.012,mix(${((gallery.floor - birds.floor) / birds.scale).toFixed(3)},-.02,sin(1.571*q))+p.z*.012,mix(${((gallery.radius - birds.radius) / birds.scale).toFixed(3)},0.,q));`,
};
export function instanced(geometry, count) {
  const g = new T.InstancedBufferGeometry();
  g.index = geometry.index;
  for (const [key, value] of Object.entries(geometry.attributes)) g.setAttribute(key, value);
  g.instanceCount = count;
  return g;
}
