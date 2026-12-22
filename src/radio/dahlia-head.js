import * as T from 'three';
import { assemble, cut, egg, join, rod, sculpt } from './sculpt.js';

// The head of a peacock: small and fine, a hooked beak of horn, bare white skin above
// and below the eye, and small feathers like scales everywhere else.
const { abs } = Math;
export const socket = [0.118, 0.045, 0.125];

function form(x, y, side) {
  const z = abs(side);
  // Here z is across; the beak points along x.
  let d = egg(x, y, z, 0.0, 0.015, 0, 0.205, 0.178, 0.15);
  d = join(d, egg(x, y, z, 0.15, -0.02, 0, 0.125, 0.1, 0.088), 0.07);
  d = join(d, egg(x, y, z, 0.06, -0.055, 0.07, 0.1, 0.075, 0.055), 0.05);
  // The neck goes on below.
  d = join(d, rod(x, y, z, [-0.05, -0.08, 0], [-0.1, -0.2, 0], 0.118, 0.1), 0.08);
  d = join(d, egg(x, y, z, 0.11, 0.085, 0.082, 0.075, 0.022, 0.03), 0.03);
  d = cut(d, egg(x, y, z, socket[2] + 0.005, socket[1], 0.142, 0.05, 0.036, 0.03), 0.02);
  // Two halves of the beak, the upper one hooked.
  let upper = rod(x, y, z, [0.2, -0.018, 0], [0.4, -0.05, 0], 0.049, 0.025);
  upper = join(upper, rod(x, y, z, [0.4, -0.052, 0], [0.452, -0.098, 0], 0.026, 0.008), 0.02);
  upper = cut(upper, egg(x, y, z, 0.29, -0.012, 0.047, 0.026, 0.009, 0.014), 0.008);
  const lower = rod(x, y, z, [0.18, -0.078, 0], [0.385, -0.1, 0], 0.036, 0.012);
  return join(d, join(upper, lower, 0.006), 0.022);
}

export function* headShape() {
  const solid = yield* sculpt(form, [-0.3, -0.33, -0.2], [0.48, 0.23, 0.2], 0.0155);
  yield;
  const { position, normal } = solid;
  // From the pen's side view to a bird that looks at us.
  for (const list of [position, normal])
    for (let i = 0; i < list.length; i += 3) [list[i], list[i + 2]] = [-list[i + 2], list[i]];
  return assemble([solid], () => [0, 0, 0, 0]);
}
export const bead = () => new T.SphereGeometry(1, 20, 14);

export const headFragment = /* glsl */ `
  vec3 p=vec3(abs(paint.x),paint.yz),n=normalize(skin_),eye=normalize(cameraPosition-at);
  if(dot(n,eye)<0.)n=-n;
  vec3 key=normalize(vec3(.61,.62,.47));
  float light=.24+.8*sat(dot(n,key))+.2*sat(-n.y),thin=1.-sat(dot(n,eye));
  float horn=smoothstep(.2,.235,p.z+.25*(p.y+.05))*smoothstep(.075,.06,p.x);
  // Feathers small as scales: they grow toward the neck.
  vec2 g=vec2(atan(p.x,p.y+.02)*mix(13.,8.,sat(-p.y*3.)),(p.z-.9*p.y)*42.);
  g.x+=.5*mod(floor(g.y),2.);
  vec2 f=fract(g)-.5;
  float fine=1.-smoothstep(.35,.9,fwidth(g.y)+fwidth(g.x)*.3);
  float scale=smoothstep(.62,.12,length(f*vec2(1.,.85)+vec2(0.,.14)));
  scale=mix(.62,scale,fine);
  vec3 crown=mix(vec3(0.,.33,.4),vec3(.012,.16,.66),smoothstep(.1,-.12,p.y+.3*p.z));
  vec3 c=crown*(.45+.95*scale)*light;
  c+=mix(vec3(0.,.55,.42),vec3(.35,.1,.85),sat(1.5*thin+.2*sin(20.*p.y)))*(.1*scale+.75*thin*thin)*light;
  c=mix(c,vec3(1.,.94,.86)*light*(.75+.5*scale),pale);
  // White skin: a brow that sweeps back, and a crescent below the eye.
  vec2 q=vec2(p.z-${socket[2]},p.y-${socket[1]});
  float side_=smoothstep(.072,.098,p.x+.25*step(.17,p.z)*(p.z-.17));
  float brow=smoothstep(.012,.0,abs(q.y-.052+1.9*q.x*q.x+.12*q.x)-.0135*smoothstep(-.19,-.02,q.x)*smoothstep(.1,.05,q.x));
  float under=smoothstep(.02,.0,length((q-vec2(-.012,-.062))*vec2(.55,1.))-.03)*smoothstep(-.03,-.042,q.y);
  float white=max(brow,under)*side_*(1.-horn);
  c=mix(c,vec3(.93,.88,.8)*(light*.95+.1)*(.9+.1*noise(p.zy*90.)),white);
  // A dark line through the eye, from the beak to the back of the head.
  float line=smoothstep(.014,.004,abs(q.y+.004-.1*max(0.,-q.x))-.009)*smoothstep(.12,.07,q.x)*smoothstep(-.17,-.05,q.x)*side_;
  c=mix(c,vec3(.006,.008,.02),line*(1.-horn));
  float lid=smoothstep(.052,.042,length(q*vec2(1.,1.25)));
  c=mix(c,vec3(.01,.012,.025),lid*side_);
  vec3 bone=mix(vec3(.13,.11,.11),vec3(.5,.45,.38),smoothstep(-.12,.02,p.y+.12*p.z))*light;
  bone*=1.-.75*smoothstep(.007,.002,abs(p.y+.068+.1*(p.z-.2)))*step(p.z,.41);
  bone*=1.-.8*smoothstep(1.1,.6,length((vec2(p.z,p.y)-vec2(.29,-.014))/vec2(.024,.008)));
  bone+=.4*pow(sat(dot(reflect(-eye,n),normalize(vec3(.6,.7,.4)))),24.)+vec3(1.,.6,.3)*.2*thin*thin;
  c=mix(c,bone,horn);
  c+=vec3(1.,.55,.28)*.3*pow(thin,3.)*(1.-horn);
  gl_FragColor=vec4(c*near_,1.);`;
