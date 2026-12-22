import { random } from '../random.js';
import { fieldsGLSL } from '../neural.js';
import { noiseGLSL } from '../shaders.js';
import { billboards, color, noCull, shader, uniform } from '../world.js';
import { roomGLSL } from './midnight-city.js';
import { yearSlots } from './midnight-digits.js';
import { floor, houses, planGLSL } from './midnight-plan.js';

// Seconds from the call home until the walls follow the windows, and until
// they have reached the roof.
export const homing = 2.3,
  storeys = 2.4;

// Where a house breaks, its windows fly on: storeys become the rings of a
// great globe and columns its meridians. They sink like lanterns, float on the
// harbor, write the year, and settle back into their own places in the wall.
const vertex = /* glsl */ `
${noiseGLSL}
${fieldsGLSL}
${roomGLSL}
${planGLSL}
attribute vec4 home,mark;
attribute vec4 slot;
uniform int cascadeRow,confettiRow;
uniform float clock,windShift;
uniform vec4 sound;
uniform vec3 inks[${houses}];
varying vec2 st;
varying vec3 paint;
varying float glow;
float ease(float x){x=clamp(x,0.,1.);return x*x*x*(x*(6.*x-15.)+10.);}
void main(){
  int k=int(home.w+.5);
  float burst=flight[k].y,age=since-burst,v=mark.w;
  float back=act.z>0.?ease((act.z-.3-${storeys.toFixed(2)}*v-.35*fract(mark.x*.618))/1.5):0.;
  if(age<0.||act.z>${(homing + 0.06).toFixed(2)}+${storeys.toFixed(2)}*v){gl_Position=vec4(2.,2.,2.,1.);return;}
  vec4 a=texelFetch(neuralA,fieldCell(cascadeRow,gl_InstanceID&2047),0),
    b=texelFetch(neuralB,fieldCell(confettiRow,(gl_InstanceID*7)&2047),0);
  float d1=hash21(mark.xy+3.1),d2=hash21(mark.yx+9.7),d3=hash21(mark.xy*1.7+31.);
  bool heart=slot.w<.5;
  vec3 foot=wayUp(k,burst),mid=foot+vec3(0.,.5*pad[k].y,0.);
  float turn=6.28318*(mark.z-.25)+.05*a.x,y=(2.*v-1.)*.97;
  vec3 dir=vec3(sqrt(1.-y*y)*vec2(sin(turn),cos(turn)),y).xzy;
  float reach=(3.1+.25*pad[k].y)*(heart?.55:1.+.035*a.w);
  float e=1.-exp(-2.7*age);
  vec3 p=mix(foot+home.xyz,mid+dir*reach,e);
  p.y-=.10*age*age*step(age,3.)+.9*step(3.,age);
  // Down to the water, each at its own pace.
  float s=ease((age-.9-.9*d1)/(4.+2.4*d2));
  vec3 rest=vec3(clamp(mix(mid.x+dir.x*reach*1.25,42.*(d1-.5),.45)+3.*b.x,-21.,21.),0.,4.4+19.*d3);
  rest.y=.11+.035*sin(clock*1.3+rest.x*.8+6.*d1);
  p=mix(p,rest,s);
  float air=1.-s;
  p.x+=(.35*sin(clock*1.1+20.*d1)+.5*windShift)*air*smoothstep(.8,2.5,age);
  // Up again for the year.
  float w=slot.z>.5&&act.y>0.?ease((act.y-1.1*d1)/2.1):0.;
  if(w>0.){
    float q=sin(3.14159*w);
    p=mix(p,vec3(slot.xy,3.3),w)+q*vec3(1.2*sin(5.*w+20.*d2),.6*d1,1.2*cos(5.*w+20.*d2));
  }
  if(back>0.){
    float q=sin(3.14159*back);
    p=mix(p,vec3(pad[k].x,${floor.toFixed(2)},0.)+home.xyz+vec3(0.,0.,.03),back)
      +q*vec3(1.3*sin(4.*back+20.*d2),.9*d3,1.3*cos(4.*back+20.*d2));
  }
  float flying=air*(1.-w)*(1.-back)*smoothstep(.0,.5,age);
  vec2 size=mix(vec2(.082,.125),vec2(.112,.162),flying);
  size=mix(size,vec2(.088,.122),max(w*(1.-back),s*(1.-w)*(1.-back)));
  // The panes that belong to the back and the flanks come in from the side.
  if(heart||mark.z>.5)size*=1.-smoothstep(.75,1.,back);
  float sway=mix(1.,.45+.55*abs(cos(clock*(1.2+1.6*d2)+30.*d1)),flying*smoothstep(1.,2.4,age));
  vec4 eye=viewMatrix*vec4(p,1.);
  // Never thinner than a dot, however far away.
  size*=1.+.010*max(0.,-eye.z-34.);
  st=position.xy*2.2;
  float roll=.35*(d1-.5)*flying;
  eye.xy+=mat2(cos(roll),sin(roll),-sin(roll),cos(roll))*(st*size*vec2(sway,1.));
  gl_Position=projectionMatrix*eye;
  vec3 room=roomLight(mark.xy,1.);
  vec3 ink=inks[k];
  paint=mix(room,ink*1.05,(heart?.12:.78)*(1.-smoothstep(1.4,4.2,age)));
  // The light is held back: every window keeps its own color from the start.
  float bright=mix(.30,heart?.22:.76,smoothstep(.02,.45,age));
  // One in five stays alight down to the water; the others wait in the dark.
  float lantern=step(d2,.2);
  bright*=mix(1.,.7*lantern,smoothstep(.1+.5*d1,.4+.5*d1,s));
  bright*=1.+.28*sin(clock*(1.5+2.*d2)+40.*d1)*flying;
  bright*=1.+.35*sound.w*(1.-back);
  bright=mix(bright,1.+.2*d2,w);
  bright=mix(bright,1.,smoothstep(0.,.4,back));
  paint=mix(paint,vec3(1.,.56,.17),w);
  paint*=bright;
  paint=mix(paint,roomLight(mark.xy,0.)*1.3+.03*room,smoothstep(.55,1.,back));
  glow=mix(.9,.35,max(w,back));
}
`;
const fragment = /* glsl */ `
varying vec2 st;
varying vec3 paint;
varying float glow;
void main(){
  vec2 q=abs(st),w=fwidth(st)*.8+.001;
  vec2 box=smoothstep(1.+w,1.-w,q);
  // A cross of thin bars tells a window from a spark.
  vec2 bar=smoothstep(vec2(.07),vec2(.07)+w*1.4,vec2(q.x,abs(st.y-.2)));
  float pane=box.x*box.y*mix(.35,1.,bar.x*bar.y);
  float halo=exp(-1.5*dot(st,st)*.55)*.16*glow*smoothstep(2.2,1.3,max(q.x,q.y));
  // A lit window covers what flies behind it, so a crowd of them never adds up to white.
  float lit=smoothstep(.12,.6,max(paint.r,max(paint.g,paint.b)));
  gl_FragColor=vec4(paint*(pane*1.35+halo),box.x*box.y*.85*lit);
}
`;

export function flyingWindows(w, blocks, panes, year) {
  const rng = random(w.seed ^ 0x9a5e);
  const slots = yearSlots(year).sort((a, b) => a[0] - b[0]);
  // Windows of the front write the year, each about where it came down.
  const front = panes
    .map((p, i) => [p, i, p[1] + blocks[p[0]].x + 5 * (rng() - 0.5)])
    .filter(([p]) => p[8] === 1)
    .sort((a, b) => a[2] - b[2]);
  const place = new Map();
  for (const [j, at] of slots.entries())
    place.set(front[Math.floor(((j + 0.5) * front.length) / slots.length)][1], at);
  const home = [],
    mark = [],
    slot = [];
  for (const [i, [k, x, y, z, a, b, u, v, side]] of panes.entries()) {
    home.push(x, y, z, k);
    mark.push(a, b, u, v);
    const at = place.get(i);
    slot.push(at?.[0] ?? 0, at?.[1] ?? 0, at ? 1 : 0, side < 0 ? 0 : 1);
  }
  const mesh = noCull(
    billboards(panes.length, { home: [home, 4], mark: [mark, 4], slot: [slot, 4] }),
    shader({ ...w.uniforms, inks: uniform(blocks.map((o) => color(o.tint))) }, vertex, fragment, {
      transparent: true,
      depthWrite: false,
      premultipliedAlpha: true,
    }),
    21,
  );
  w.scene.add(mesh);
  return () => {
    const { x, z } = w.uniforms.act.value;
    mesh.visible = x > 0 && z < homing + storeys + 1.2;
  };
}
