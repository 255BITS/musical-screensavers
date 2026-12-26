// The title is spelled by the town itself: households under the face switch on,
// one pane to a dot, and those around them switch off.
import * as T from 'three';
import { uniform } from '../world.js';
import { inscribe, readable, wordsGLSL } from './words.js';

// The wall of towers is read as if it stood flat at this depth.
const depth = -8;

export const writtenGLSL = /* glsl */ `
  ${wordsGLSL}
  uniform vec4 writeAt; // left end and baseline on the wall, one em
  uniform vec3 readFrom; // the viewer, also for the reflection
  // q: the window grid. An old sash window has two panes by three, and each pane is a dot.
  // Corners of towers stay piers of stone, so the line is broken where the houses are.
  void written_(inout vec3 light,inout float opening,vec3 rest,vec2 house,vec3 along,vec2 q,vec2 pitch,vec2 blur,float edge,vec4 frame){
    if(wordsTake.z<=0.)return;
    vec2 split=vec2(2.,3.),g=q*split,cell=floor(g),uv=g-cell,window_=floor(q);
    vec3 mid=rest+along*((cell.x+.5)/split.x-q.x)*pitch.x;
    mid.y=(cell.y+.5)/split.y*pitch.y;
    vec2 on=readFrom.xy+(mid.xy-readFrom.xy)*((readFrom.z-(${depth}.))/(readFrom.z-mid.z));
    vec2 p=(on-writeAt.xy)/writeAt.z;
    if(p.x<-.35||p.x>wordsBox.x+.35||abs(p.y-.32)>.5*wordsBox.y)return;
    Words k=words(p);
    float home=hash21(window_+house),mood=hash21(window_*1.7+house+9.);
    // Each household takes its own moment, in the order of writing.
    float at_=.8*k.s+.2*home;
    float lit_=smoothstep(0.,.05,wordsTake.x*1.05-at_)*(1.-smoothstep(0.,.05,wordsTake.y*1.05-at_));
    float around=smoothstep(-.24,-.1,k.d)*sat(2.*(wordsTake.x-.6*k.s))*(1.-smoothstep(.2,.9,wordsTake.y-.4*k.s));
    // A pane half inside a stroke burns at half: a curtain, a lamp at the back.
    float ink=smoothstep(-.04,.03,k.d)*lit_*wordsTake.z;
    light*=1.-.9*around*wordsTake.z;
    // The wall's own frames between the windows, a thin bar between the panes of one.
    vec2 w_=fract(q),soft=.5*blur+.02,small=abs(fract(g)-.5);
    vec2 glass_=smoothstep(frame.xz-soft,frame.xz+soft,w_)*(1.-smoothstep(frame.yw-soft,frame.yw+soft,w_));
    vec2 bar=1.-smoothstep(.5-blur*split-.1,vec2(.5),small);
    // A wall seen edge on is too fine for panes: it keeps their average.
    float fine=smoothstep(.3,.7,max(blur.x,blur.y));
    // The wall between two floors still catches what spills out of them.
    float pane=mix((.34+.66*glass_.x*glass_.y)*(.55+.45*bar.x*bar.y),.6,fine);
    pane*=smoothstep(.04,.16,edge);
    // Amber bulbs, white kitchens, here and there a room lit only by one lamp.
    vec3 lamp=mix(vec3(1.,.6,.24),vec3(1.,.93,.78),smoothstep(.25,.85,mood));
    lamp*=(.9+.45*home)*(1.+.5*wordsCrest(p.x,1.5));
    // Somebody gets up, or draws a curtain, and comes back.
    lamp*=1.-.45*smoothstep(.9,1.,sin(.35*swift+40.*home));
    float back=smoothstep(.75,.2,uv.y)*.25+.82;
    light=mix(light,lamp*back*(.12+.95*pane),ink);
    opening=mix(opening,.1+.9*pane,ink);
  }
`;

export function writing(w, program) {
  const u = w.uniforms;
  u.writeAt = uniform(new T.Vector4(-30, 14, 5, 0));
  u.readFrom = uniform(new T.Vector3(0, 9, 104));
  const from = new T.Vector3(),
    to = new T.Vector3(),
    up = new T.Vector3();
  const words = inscribe(w, 'metropolis', {
    rows: 2,
    seen(state) {
      const stage = program();
      // Only from the quay, with the face at rest and the lights on.
      if (!stage.act.town || u.flight.value.x > 0.02 || u.murk.value > 0.1) return 0;
      // A title that is just arriving needs the lights on. The town then stays until it has been read.
      if (!state.live && (u.power.value.x > 0.25 || (stage.first && stage.age < 3.5) || (stage.age > 20 && w.musicActivity > 0.1))) return 0;
      const { x, y, z } = u.writeAt.value;
      from.set(x, y, depth);
      to.set(x + state.box.x * z, y, depth);
      return readable(w.camera, from, to, up.set(0, z, 0));
    },
  });
  w.updates.push(() => {
    u.readFrom.value.copy(w.camera.position);
    const two = words.box.z > 1;
    // Small enough to stay on the owl's own towers, between its eyes and the avenue.
    const em = Math.min(two ? 4 : 4.4, 48 / Math.max(1, words.box.x));
    // The lowest row stands on the lintel over the avenue.
    u.writeAt.value.set(-0.5 * words.box.x * em, 13.1 + (two ? 0.66 : 0.3) * em, em, 0);
  });
  return words;
}
