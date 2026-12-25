import * as T from 'three';
import { assemble, cut, egg, join, rod, sculpt } from './sculpt.js';

// The head of the bird: small, long and flat, a heavy brow over a deep eye, a long
// hooked beak of black horn, bare scarred skin round the eye, and small feathers like
// scales everywhere else.
const { abs } = Math;
export const socket = [0.112, 0.04, 0.125];

function form(x, y, side) {
  const z = abs(side);
  // Here z is across; the beak points along x.
  let d = egg(x, y, z, -0.02, 0.01, 0, 0.225, 0.158, 0.138);
  d = join(d, egg(x, y, z, 0.15, -0.015, 0, 0.14, 0.09, 0.08), 0.06);
  d = join(d, egg(x, y, z, 0.05, -0.06, 0.066, 0.1, 0.062, 0.045), 0.04);
  // The neck goes on below.
  d = join(d, rod(x, y, z, [-0.03, -0.05, 0], [-0.12, -0.23, 0], 0.112, 0.07), 0.07);
  // The brow comes down over the eye to the root of the beak.
  d = join(d, rod(x, y, z, [0.02, 0.105, 0.098], [0.215, 0.045, 0.052], 0.03, 0.02), 0.018);
  d = cut(d, egg(x, y, z, socket[2] + 0.005, socket[1], 0.138, 0.056, 0.034, 0.036), 0.018);
  // Two halves of the beak, the upper one hooked.
  let upper = rod(x, y, z, [0.2, -0.012, 0], [0.44, -0.04, 0], 0.052, 0.027);
  upper = join(upper, rod(x, y, z, [0.44, -0.044, 0], [0.505, -0.135, 0], 0.028, 0.005), 0.025);
  upper = cut(upper, egg(x, y, z, 0.29, -0.002, 0.05, 0.03, 0.01, 0.014), 0.008);
  const lower = rod(x, y, z, [0.18, -0.076, 0], [0.42, -0.098, 0], 0.034, 0.01);
  return join(d, join(upper, lower, 0.005), 0.02);
}

export function* headShape() {
  const solid = yield* sculpt(form, [-0.3, -0.33, -0.2], [0.54, 0.23, 0.2], 0.0155);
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
  vec3 moon=normalize(vec3(.75*evening.x,.62,-.05)),key=normalize(vec3(-.45*evening.x,.45,.7));
  float light=.10+.55*sat(dot(n,key)),thin=1.-sat(dot(n,eye)),rimmed=sat(dot(n,moon));
  float horn=smoothstep(.2,.235,p.z+.25*(p.y+.05))*smoothstep(.075,.06,p.x);
  // Feathers small as scales: they grow toward the neck.
  vec2 g=vec2(atan(p.x,p.y+.02)*mix(13.,8.,sat(-p.y*3.)),(p.z-.9*p.y)*42.);
  g.x+=.5*mod(floor(g.y),2.);
  vec2 f=fract(g)-.5;
  float fine=1.-smoothstep(.3,.8,fwidth(g.y)+fwidth(g.x)*.3);
  float scale=smoothstep(.62,.12,length(f*vec2(1.,.85)+vec2(0.,.14)));
  scale*=.62+.76*hash21(floor(g)+3.);
  scale=mix(.5,scale,fine*.85);
  vec3 oil=film_(thin*1.15+.35*p.y+.1);
  // Toward the neck it takes the color of the neck.
  oil=mix(oil,film_(thin*.40+.12),smoothstep(.07,-.11,p.y+.35*p.z));
  vec3 c=vec3(.004,.010,.018)*(.4+scale)*light*4.;
  c+=oil*(.14+.55*scale)*(light*.75+.30*thin*thin);
  c+=evening.yzw*rimmed*(.10+.45*pow(thin,2.))*(.4+.8*scale);
  // Bare skin round the eye, dark red, furrowed, with a ridge of bone above it.
  vec2 q=vec2(p.z-${socket[2]},p.y-${socket[1]});
  float side_=smoothstep(.066,.09,p.x+.25*step(.17,p.z)*(p.z-.17));
  float patch_=smoothstep(.02,-.02,length((q-vec2(.004,-.012))*vec2(.62,1.))-.066-.014*noise(p.zy*38.))*side_*(1.-horn);
  float furrow=abs(fract(length(q*vec2(.7,1.))*46.+1.6*noise(p.zy*30.))-.5)*2.;
  vec3 flesh=mix(vec3(.075,.010,.010),vec3(.32,.055,.035),furrow*mix(.5,1.,fine))*(light*1.5+.25*rimmed);
  c=mix(c,flesh,patch_);
  float lid=smoothstep(.056,.044,length(q*vec2(1.,1.3)));
  c=mix(c,vec3(.004,.003,.004),lid*side_);
  float grain=noise(vec2(p.z*30.,p.y*110.));
  vec3 bone=mix(vec3(.018,.017,.02),vec3(.11,.095,.08),smoothstep(-.02,.06,p.y+.25*(p.z-.2))*.7+.3*grain)*(light*1.7);
  bone*=1.-.8*smoothstep(.007,.002,abs(p.y+.066+.1*(p.z-.2)))*step(p.z,.44);
  bone*=1.-.8*smoothstep(1.1,.6,length((vec2(p.z,p.y)-vec2(.29,-.004))/vec2(.026,.009)));
  bone+=(.10+.4*evening.yzw)*pow(sat(dot(reflect(-eye,n),normalize(vec3(.6*evening.x,.75,.1)))),18.)+evening.yzw*.22*thin*thin*rimmed;
  c=mix(c,bone,horn);
  gl_FragColor=vec4(c,1.);`;
