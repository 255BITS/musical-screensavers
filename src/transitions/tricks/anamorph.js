import { clamp, mix, smooth } from '../../random.js';
import { album, albumGLSL } from './parts.js';

// The old picture lies on a table. A round mirror rises out of the middle of it,
// and as it turns it drags the wet picture round and wipes it off the blue
// lacquer. What it leaves is a bent and stretched thing in a bent gold frame.
// But that is not the picture. It is in the mirror. From one point of view the
// fan on the table stands up in the drum as the next world, whole, straight and
// squarely framed. We come to that point, stay a while, and go in.
//
// This is the old art of the mirror anamorphosis. The smear is worked out
// backwards: from the right eye through every point of the next picture, off
// the drum, and down to the table. The table is y = 0, one unit is half the
// short side of the frame, and the drum stands at the origin.
const degrees = Math.PI / 180;
const cloth = 2.45; // half the width of the painted disc's square
export const edge = 2.32; // the radius of the painted disc
const far = 6.5; // from the eye to what it looks at

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// An eye that looks at (0, high, 0): where it is, and its frame. `tall` is half
// the height of what it sees there.
export function eyeAt(up, round, high, tall) {
  const back = [Math.cos(up) * Math.sin(round), Math.sin(up), Math.cos(up) * Math.cos(round)];
  const right = [Math.cos(round), 0, -Math.sin(round)];
  return {
    at: [back[0] * far, back[1] * far + high, back[2] * far],
    back,
    right,
    over: cross(back, right),
    focal: far / tall,
  };
}
const ray = ({ back, right, over, focal }, x, y) =>
  [0, 1, 2].map((k) => right[k] * x + over[k] * y - back[k] * focal);

// Off a drum of radius r and down to the table. Null where the ray misses.
export function bounce(eye, x, y, r) {
  const d = ray(eye, x, y),
    [ex, ey, ez] = eye.at;
  const a = d[0] ** 2 + d[2] ** 2,
    b = ex * d[0] + ez * d[2],
    c = ex * ex + ez * ez - r * r;
  const root = b * b - a * c;
  if (root < 0) return null;
  const t = (-b - Math.sqrt(root)) / a;
  const hit = [ex + d[0] * t, ey + d[1] * t, ez + d[2] * t];
  const n = (2 * (d[0] * hit[0] + d[2] * hit[2])) / (r * r),
    down = Math.max(0, -hit[1] / d[1]);
  return { hit, table: [hit[0] + (d[0] - n * hit[0]) * down, hit[2] + (d[2] - n * hit[2]) * down] };
}

// The right eye, the drum, and the window on the drum that will hold the picture.
export function setting(ax, ay) {
  const wide = ax > ay;
  const r = wide ? 0.56 : 0.38,
    up = (wide ? 30 : 41) * degrees;
  // A guess at the height, for the eye to aim at. The window is then fitted.
  const eye = eyeAt(up, 0, wide ? 0.31 : 0.45, (wide ? 0.93 : 0.64) * ay);
  const size = ((wide ? 0.82 : 0.66) * r * eye.focal) / far / ax;
  // The corners of the picture stand just clear of the table.
  let low = -2,
    high = 2;
  for (let i = 0; i < 40; i++) {
    const y = (low + high) / 2;
    if (bounce(eye, size * ax, y - size * ay, r).hit[1] < 0.06 * r) low = y;
    else high = y;
  }
  const top = bounce(eye, 0, low + size * ay, r).hit[1];
  return { eye, r, up, tall: top + 0.24 * r, window: [0, low, size] };
}

export const anamorph = {
  name: 'anamorph',
  proxy: 'folds',
  seconds: 11.4,
  suits: (a, b) => 0.62 + 0.12 * (a[5] + b[5]) + 0.1 * Math.abs(a[3] - b[3]),
  make(kit) {
    const { T, renderer } = kit;
    const pages = album(kit);
    const smear = kit.buffer(2048, 2048, {
      generateMipmaps: true,
      minFilter: T.LinearMipmapLinearFilter,
      magFilter: T.LinearFilter,
    });
    const dull = { value: 0 };
    const fan = new T.PlaneGeometry(1, 1, 120, 90);
    const plan = Float32Array.from(fan.attributes.uv.array);
    fan.setAttribute('plan', new T.BufferAttribute(plan, 2));
    const paint = kit.mesh(
      fan,
      `attribute vec2 plan;
      varying vec2 on;
      void main(){on=uv;gl_Position=vec4(plan,0.,1.);}`,
      `${albumGLSL}
      uniform float dull;
      varying vec2 on;
      void main(){
        // A gold frame, bent like the picture, so that it is straight in the mirror.
        vec2 off=max(max(-on,on-1.),0.)*aspect;
        float past=max(off.x,off.y),soft=fwidth(past)+1e-4;
        vec3 gold=vec3(.95,.66,.3)*(.55+.75*pow(.5+.5*sin(past*95.-1.2),2.));
        // It dulls as we come close, or four bright bars would sweep out of the view.
        gold=mix(gold,gold*vec3(.09,.08,.10),dull);
        vec3 c=mix(will(clamp(on,0.,1.)),gold,ramp(0.,soft,past-.004));
        gl_FragColor=vec4(c,1.-ramp(-soft,soft,past-.05));
      }`,
      { ...pages.uniforms, dull },
      { transparent: true },
    );
    // Under the paint the disc is blue lacquer. The rays and circles by which
    // such a picture is drawn are laid into it in gold.
    const lacquer = kit.pass(
      `void main(){
        vec2 X=(2.*st-1.)*${cloth};
        float r=length(X),by=atan(X.y,X.x),w=.0035;
        float ring=abs(fract(r/.22+.5)-.5)*.22,ray=abs(fract(by*36./tau+.5)-.5)*tau/36.*r;
        float line=max(1.-ramp(w*.5,w*1.8,ring),(1.-ramp(w*.5,w*1.8,ray))*ramp(.62,.7,r));
        float star=1.-ramp(.008,.013,length(vec2(ring,ray)));
        vec3 c=mix(vec3(.008,.014,.05),vec3(.018,.04,.12),noise(X*1.7)*.6+.4*noise(X*5.));
        c*=1.15-.16*r;
        gl_FragColor=vec4(c+vec3(.8,.55,.25)*max(line*.62,star*.8*ramp(.62,.7,r)),1.);
      }`,
    );
    const mine = {
      ...pages.uniforms,
      smear: { value: smear.texture },
      eye: { value: new T.Vector3() },
      back: { value: new T.Vector3() },
      right: { value: new T.Vector3() },
      over: { value: new T.Vector3() },
      drum: { value: new T.Vector2(0.5, 1) },
      window: { value: new T.Vector3(0, 0, 1) },
      focal: { value: 1 },
      dive: { value: 0 },
      wound: { value: 0 },
      swap: { value: 0 },
      wet: { value: 0 },
      away: { value: 0 },
      sure: { value: 0 },
      spun: { value: 0 },
    };
    const draw = kit.pass(
      `${albumGLSL}
      uniform sampler2D smear;
      uniform vec3 eye,back,right,over,window;   // window: its middle and its scale in the right eye
      uniform vec2 drum;       // radius, height
      uniform float focal,dive,wound,swap,wet,away,sure,spun;
      const float edge=${edge};
      // How far round the paint at this distance has been dragged.
      float drag(float r){return wound*exp(-.62*max(r-drum.x,0.))*hand;}
      vec3 lamp;
      // The table at a point, as seen by a pixel that covers \`wide\` of it.
      vec3 table(vec2 X,float wide){
        float r=length(X),by=atan(X.y,X.x);
        float a=drag(r);
        float tight=1.+.2*abs(a)*r;
        float lod=log2(max(wide*tight*${1024 / 2}.,1e-3));
        vec2 Y=rot(-a)*X;
        vec3 c=vec3(0.);
        // Noise read along a circle has no seam.
        vec2 way=Y/max(r,1e-4);
        float strands=noise(way*9.+r*vec2(1.6,-1.1))*.6+noise(way*31.+r*vec2(4.,3.))*.4;
        float k=swap*1.5-.3-.22*(r-drum.x)+.5*(strands-.5);
        k=ramp(-.045,.045,k);
        if(k<1.){
          vec2 uv=frame(vec2(Y.x,-Y.y)),off=max(max(-uv,uv-1.),0.);
          // Past its edges the picture runs back into itself, for nothing may smear.
          uv=1.-abs(1.-abs(uv));
          float past=max(off.x*aspect.x,off.y*aspect.y);
          c=wasAt(uv,lod-log2(aspect.x));
          c*=1.-.45*away*ramp(0.,.9,past);
        }
        if(k>0.){
          c=mix(c,textureLod(smear,.5+.5*Y/${cloth},max(0.,log2(max(wide*tight*${2048 / (2 * cloth)},1e-3)))).rgb,k);
        }
        // Wet paint has ridges, and they catch the lamp.
        if(wet>0.){
          float ridge=noise(way*46.+2.*strands+r*vec2(3.,-2.))-.5;
          c*=1.+.1*wet*ridge;
          c+=lamp*wet*(1.-luma(c))*pow(clamp(.55+ridge*.9*cos(by+.9*hand),0.,1.),7.)*(.1+.3*pulse.w);
        }
        // A brass hoop round the picture, and the table under it.
        if(r>edge-.02){
          float px=max(wide,1e-4),t=(r-edge)/.075;
          vec2 g=vec2(X.x*.9+.03*sin(X.y*3.),X.y*7.);
          float grain=noise(g)*.6+noise(g*vec2(4.,3.1))*.4;
          float seam=ramp(.0,.03,abs(fract(X.y*.62)-.5)-.0);
          vec3 wood=mix(vec3(.012,.012,.018),vec3(.06,.058,.07),grain)*(.45+.55*seam);
          wood*=.5+1.1*lamp;
          wood*=1.-.75*exp(-max(r-edge-.07,0.)*7.);
          wood*=exp(-.16*max(r-edge,0.)*max(r-edge,0.));
          float curve=clamp(t,0.,1.)*pi;
          float gleam=.5+.5*sin(by*2.+.8*hand+curve);
          vec3 brass=mix(vec3(.2,.1,.03),vec3(1.,.76,.38),pow(sin(curve),.8)*(.25+.75*gleam*gleam));
          brass+=vec3(1.,.9,.7)*pow(gleam,14.)*pow(sin(curve),4.)*.6;
          vec3 outer=mix(brass*(.5+.6*lamp),wood,ramp(1.-px*14.,1.,t));
          c=mix(c,outer,ramp(edge-px,edge+px,r));
        }
        return c;
      }
      // The room, as polished silver shows it: night, a vault that is a little
      // paler, two narrow windows with the moon in them, and the dark of the walls.
      vec3 room(vec3 d){
        float y=d.y+.05*d.x*hand;
        // Dark and light in broad bands: that is how the eye knows polished metal.
        float bright=.02+.34*gauss((y-.83)*8.)+.3*gauss((y-.42)*5.)+.12*ramp(.97,1.,y);
        vec3 c=mix(vec3(.62,.72,1.05),lamp,.35+.3*d.x*hand)*bright;
        vec2 w=(d.xz-vec2(.5*hand,-.3))/vec2(.19,.27);
        w.x*=2.6;
        float pane=1.-ramp(.8,1.,max(abs(w.x)/sqrt(clamp((1.-w.y)*1.1,.01,1.)),abs(w.y)));
        // And another in the far wall, which we see from the side.
        vec2 f=(d.xz-vec2(.27*hand,-.86))/vec2(.13,.085);
        f.x*=2.2;
        pane=max(pane,1.-ramp(.8,1.,max(abs(f.x),abs(f.y))));
        c=mix(c,vec3(.45,.6,1.),pane*.8);
        c+=lamp*.5*gauss(length(d.xz-vec2(-.36*hand,.26))*11.);
        return c;
      }
      void main(){
        vec2 p=plane(st);
        p=mix(p,window.xy+window.z*p,dive);
        float zoom=mix(1.,window.z,dive);
        lamp=wasSoft(vec2(.5),8.);lamp=mix(lamp,willSoft(vec2(.5),8.),ramp(.25,.5,q));
        lamp=mix(vec3(1.,.86,.68),lamp/max(.15,max(lamp.r,max(lamp.g,lamp.b))),.35);
        vec3 d=right*p.x+over*p.y-back*focal;
        // The width of a pixel at the distance of the drum.
        float px=2.*zoom/height*length(eye)/focal;
        float R=drum.x,H=drum.y;
        vec3 c=vec3(0.);
        float shut=0.;
        vec3 cover=vec3(0.);
        float flat_=dot(d.xz,d.xz);
        if(H>1e-3){
          // Its top is a mirror too, a little domed, so it holds the whole room.
          vec2 lid=eye.xz+d.xz*(H-eye.y)/d.y;
          float r=length(lid);
          if(r<R+px){
            vec3 v=normalize(d);
            float slant=max(-v.y,.2),u=r/R,by=atan(lid.y,lid.x);
            float lip=ramp(.93,.95,u);
            vec3 n=normalize(vec3(lid/R*mix(.4*u*u+.08,1.1*sin((u-.94)*50.),lip),1.)).xzy;
            vec3 k=room(reflect(v,n));
            float gleam=pow(.5+.5*sin(by*2.-.9*hand),2.);
            k=mix(k,lamp*(.35+.75*gleam)+.12,lip*.75);
            k*=1.-.3*gauss((u-.94)*130.);
            // It wakes from under the old picture.
            cover=mix(was(frame(vec2(lid.x,-lid.y))),k,ramp(0.,.05,H));
            shut=clamp((R-r)*slant/px+.5,0.,1.);
          }
          float b=dot(eye.xz,d.xz),root=b*b-flat_*(dot(eye.xz,eye.xz)-R*R);
          if(root>0.&&shut<1.){
            float t=(-b-sqrt(root))/flat_;
            vec3 hit=eye+d*t;
            float up=length(d.xz)/length(d);
            if(hit.y<H+px&&hit.y>-px){
              vec2 n=hit.xz/R;
              vec2 e=d.xz-2.*dot(d.xz,n)*n;
              float down=max(hit.y,0.)/-d.y;
              vec2 X=hit.xz+e*down;
              float facing=clamp(-dot(normalize(d.xz),n),0.,1.);
              // A curved mirror packs more of the table into a pixel at its sides.
              vec3 k=table(X,px*(1.+2.*length(X-hit.xz)/R/max(facing,.25)));
              // Seen from the right place it is the picture itself, and may as well be sharp.
              vec2 uv=frame((p-window.xy)/window.z),off=max(max(-uv,uv-1.),0.);
              k=mix(k,will(uv),sure*(1.-ramp(0.,.004,max(off.x,off.y))));
              float plain=1.-dive*dive;
              // Silver: a shade darker at the sides, with two tall windows in it.
              float side=dot(n,normalize(vec2(back.z,-back.x)));
              float bars=ramp(.012,.03,abs(fract(hit.y/H*3.)-.5)+ramp(.9,1.,abs(hit.y/H-.5)*2.));
              float shine=(gauss((side*hand+.9)*17.)*.9+gauss((side*hand+.8)*44.)*.5)*(.55+.45*bars)+gauss((side*hand-.94)*24.)*.6;
              vec3 m=k*mix(vec3(1.),mix(vec3(.5,.55,.64),vec3(.98,.99,1.),ramp(.0,.5,facing)),plain);
              m+=(1.-luma(m))*lamp*shine*plain*(.8+.3*pulse.x);
              // The room behind us lies over it as a faint sheen.
              m+=lamp*vec3(.6,.75,1.)*plain*(1.-luma(m))*(.02+.14*gauss((side*hand+.62)*3.4)+.08*gauss((side*hand-.7)*5.))*(1.-sure*ramp(.03,-.01,max(off.x,off.y)));
              // Its rim and its foot.
              float rim=ramp(H-.05*R-px,H-.05*R+px,hit.y),foot=1.-ramp(.03*R-px,.03*R+px,hit.y);
              float lit=.35+.65*pow(clamp(.5+.5*sin(side*5.+1.2*hand),0.,1.),2.)+shine;
              float bead=(hit.y-(H-.05*R))/(.05*R);
              m=mix(m,mix(vec3(.22,.23,.26),vec3(1.,.98,.95),lit*(.45+.55*sin(pi*clamp(bead,0.,1.))))*(.6+.4*lamp),rim);
              m*=1.-.5*gauss((hit.y-(H-.055*R))/(.012*R))*plain;
              m*=1.-.7*foot*plain;
              float seen=clamp((R-abs(eye.x*d.z-eye.z*d.x)/sqrt(flat_))/px+.5,0.,1.);
              seen*=clamp((hit.y*up)/px+.5,0.,1.);
              cover=mix(m,cover,shut);shut=max(shut,seen);
            }
          }
        }
        if(shut<1.){
          float t=eye.y/-min(d.y,-1e-4);
          vec2 X=eye.xz+d.xz*t;
          float slant=max(-d.y/length(d),.12);
          c=table(X,px*(t*length(d)/length(eye))/sqrt(slant));
          float r=length(X);
          // The drum stands in its own shade, and throws light back on the paint.
          float grown=ramp(0.,.5,H/R);
          c*=1.-.62*grown*exp(-max(r-R,0.)*6.5);
          vec2 s=rot(.7*hand)*X;
          float shade=ramp(R*1.1,R*.75,abs(s.x))*ramp(0.,.3,-s.y)*exp(-max(length(X)-R,0.)*.8);
          c*=1.-.42*grown*shade;
          // The lamp hangs over the middle.
          float pool=1.04-.1*r*r;
          c*=mix(1.,clamp(pool,.32,1.05),away);
        }
        c=mix(c,cover,shut);
        gl_FragColor=vec4(land(c),1.);
      }`,
      mine,
    );
    let place,
      shape = '';
    // Lay the fan out for a frame of this shape.
    const lay = (ax, ay) => {
      place = setting(ax, ay);
      const { eye, r, window } = place,
        uv = fan.attributes.uv;
      const grid = [];
      for (let j = 0; j <= 90; j++)
        for (let i = 0; i <= 120; i++) {
          const u = mix(-0.1, 1.1, i / 120),
            v = mix(-0.45, 1.45, j / 90);
          const { table } = bounce(
            eye,
            window[0] + window[2] * (2 * u - 1) * ax,
            window[1] + window[2] * (2 * v - 1) * ay,
            r,
          ) ?? { table: [9, 9] };
          const n = j * 121 + i;
          uv.setXY(n, u, v);
          grid.push(table[0] / cloth, table[1] / cloth);
        }
      fan.attributes.plan.array.set(grid);
      fan.attributes.plan.needsUpdate = uv.needsUpdate = true;
      mine.window.value.fromArray(window);
    };
    return ({ prev, next, pass, target }) => {
      const { q, hand, sound } = pass;
      const { x: ax, y: ay } = kit.u.aspect.value;
      if (shape !== (shape = `${ax},${ay}`)) lay(ax, ay);
      pages.update(prev, next);
      dull.value = smooth(0.56, 0.74, q);
      if (q > 0.26) {
        renderer.autoClear = false;
        lacquer(smear);
        paint(smear);
      }
      // From straight above the table to the one right eye, by way of the side.
      const go = smooth(0.03, 0.58, q),
        astray = Math.sin(Math.PI * clamp((q - 0.12) / 0.46)) ** 2;
      const high = place.eye.at[1] - place.eye.back[1] * far;
      const now = eyeAt(
        mix(Math.PI / 2, place.up, go),
        0.5 * hand * astray,
        high * go,
        mix(1, far / place.eye.focal, smooth(0.1, 0.58, q)) * (1 + 0.16 * astray),
      );
      for (const key of ['back', 'right', 'over']) mine[key].value.fromArray(now[key]);
      mine.eye.value.fromArray(now.at);
      mine.focal.value = now.focal;
      const grow = smooth(0.08, 0.36, q);
      mine.drum.value.set(place.r, place.tall * grow);
      mine.wound.value = 3.3 * (smooth(0.12, 0.4, q) - smooth(0.38, 0.62, q)) * (1 + 0.02 * sound[0]);
      mine.swap.value = clamp((q - 0.28) / 0.16);
      mine.wet.value = smooth(0.12, 0.24, q) * (1 - smooth(0.44, 0.6, q));
      mine.away.value = smooth(0.02, 0.2, q);
      mine.sure.value = smooth(0.62, 0.66, q);
      // The last approach goes in by the same share of the way in every instant.
      const [, , size] = place.window,
        t = clamp((q - 0.56) / 0.44);
      mine.dive.value = (1 - size ** (t * t * t * (t * (6 * t - 15) + 10) * 0.35 + 0.65 * smooth(0, 1, t))) / (1 - size);
      draw(target);
    };
  },
};
