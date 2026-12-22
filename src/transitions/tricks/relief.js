import { album, albumGLSL, beats, beatsGLSL } from './parts.js';
import { stage } from './studio.js';

// The old picture is painted on the heads of thousands of square pins, like the
// toy that takes the print of a hand. Something presses against them from
// behind, and its shape stands out in the colors of the old picture: it is the
// next one. Then a wave rolls across the wall. On its crest every block turns
// over once, all of a row together, and shows the side that belongs to the shape.
const inside = 5200;
const most = 10400;
// Blocks beyond the edges of the frame, columns and rows, for when it leans.
const spare = [15, 11];
const map = [192, 108];
// One texel for each block: its height and its share of the light.
const board = 200;

export const relief = {
  name: 'relief',
  proxy: 'honeycomb',
  seconds: 6,
  calm: true,
  // The shape comes from the lights and darks of the next picture. Busy detail
  // only makes it rough.
  suits: (a, b) => 0.66 + 0.12 * Math.abs(a[3] - b[3]) - 0.06 * Math.max(0, a[5]) - 0.1 * Math.max(0, b[5]),
  make(kit) {
    const { T } = kit;
    const pages = album(kit);
    const pulse = beats();
    const deep = stage(kit);
    const linear = { minFilter: T.LinearFilter, magFilter: T.LinearFilter };
    const [rough, form] = [0, 1].map(() => kit.buffer(...map, linear));
    const sheet = kit.buffer(board, board, {
      type: T.HalfFloatType,
      minFilter: T.NearestFilter,
      magFilter: T.NearestFilter,
    });
    const own = {
      ...pages.uniforms,
      ...pulse.uniforms,
      wall: { value: new T.Vector4() }, // columns, rows, depth of the room, lean
      press: { value: 0 }, // how far the shape has come through
      front: { value: -9 }, // where the wave is
      form: { value: form.texture },
    };
    const known = { ...own, board: { value: sheet.texture } };
    // The shape: whatever stands out from the mean color of the next picture,
    // lighter or darker, and its subject rounder than the rest.
    const cast = kit.pass(
      `${albumGLSL}
      void main(){
        vec3 mean=willSoft(vec2(.5),9.),c=vec3(0.);
        for(int i=0;i<4;i++)c+=.25*willSoft(st+(vec2(float(i&1),float(i>>1))-.5)*.02,4.);
        float h=length((c-mean)*vec3(.7,1.,.6))/(.25+length(mean));
        // Water and cloud stay flat. Only what is plainly there comes forward.
        h=.8*(1.-exp(-1.5*h))*smoothstep(.1,.55,h);
        if(heroB.z>0.){
          vec2 d=plane(st)-heroB.xy;
          float k=dot(d,d)/(heroB.z*heroB.z*1.1);
          h=h*mix(.8,.3,smoothstep(.9,2.,k))+.35*sqrt(max(0.,1.-k));
        }
        gl_FragColor=vec4(h);
      }`,
      own,
    );
    const soften = kit.pass(
      `uniform sampler2D source;
      void main(){
        float h=0.,sum=0.;
        for(int j=-3;j<=3;j++)for(int i=-3;i<=3;i++){
          float w=exp(-.16*float(i*i+j*j));
          h+=w*textureLod(source,st+vec2(float(i),float(j))/vec2(${map.join('.,')}.),0.).r;sum+=w;
        }
        gl_FragColor=vec4(h/sum);
      }`,
      { source: { value: rough.texture } },
    );
    const shared = `${albumGLSL}${beatsGLSL}
      uniform vec4 wall;
      uniform float press,front;
      uniform sampler2D form;
      const float eye=4.2;   // distance of the viewer from the wall
      const vec3 lamp=vec3(-.5,.62,.6);
      vec2 half2(){return aspect/wall.xy;}
      // How far outside the picture a place is.
      float beyond(vec2 c){vec2 d=max(abs(c)-aspect,0.);return length(d);}
      // Where a block is in the wave: before 0 it waits, after 1 it has turned.
      float phase(vec2 c){return (front-hand*c.x-.16*c.y+.09*c.y*c.y)/.62;}
      float height2(vec2 c){
        float h=.56*press*textureLod(form,frame(clamp(c,-aspect,aspect)),0.).r*exp(-5.*beyond(c));
        float x=phase(c);
        // The swell is long in front and falls off behind.
        float swell=x<.42?gauss((x-.42)*1.35):gauss((x-.42)*1.9);
        h+=.42*swell;
        float far=length(c-heroB.xy);
        for(int j=0;j<4;j++)h+=.05*exp(-1.7*beats[j])*gauss((far-2.2*beats[j])*3.);
        return h*wall.z;
      }
      vec4 project(vec3 p){
        float a=-.5*wall.w,b=.42*hand*wall.w;
        p.xz=vec2(cos(b)*p.x+sin(b)*p.z,cos(b)*p.z-sin(b)*p.x);
        p.yz=vec2(cos(a)*p.y-sin(a)*p.z,cos(a)*p.z+sin(a)*p.y);
        p.xy=rot(.12*hand*wall.w)*p.xy;
        p.y+=.05*wall.w;
        float w=eye-p.z+.12*wall.w;
        return vec4(p.xy/aspect*eye,(10.5*w-10.)/9.5,w);
      }
      const vec2 spare=vec2(${spare.map((n) => n.toFixed(1))});
      vec2 cellAt(int i){int n=int(wall.x+2.*spare.x);return vec2(float(i%n),float(i/n))-spare;}
      bool missing(int i){vec2 n=wall.xy+2.*spare;return float(i)>=n.x*n.y;}
      vec2 centerOf(vec2 cell){return (cell+.5-.5*wall.xy)*2.*half2();}
      // Shade from taller blocks that stand towards the lamp.
      float shelter(vec2 c,float h){
        vec2 way=normalize(lamp.xy)*2.*half2();
        float cover=max(height2(c+1.5*way)-h-.05,height2(c+4.*way)-h-.13);
        return 1.-.3*smoothstep(0.,.16,cover);
      }
      // Every head is flat. Light it by the slope of the whole shape, or the
      // shape would only show at its edges.
      float slope(vec2 c,float h){
        vec2 d=3.*half2();
        vec3 n=normalize(vec3((h-height2(c+vec2(d.x,0.)))/d.x,(h-height2(c+vec2(0.,d.y)))/d.y,1.5));
        return max(dot(n,normalize(lamp)),0.)/normalize(lamp).z;
      }
      // Past its edge a picture goes on as plain tiles in the colors of its
      // border, which sink into the dark. A mirrored copy would show.
      vec3 oldAt(vec2 at,vec2 c){
        float out_=beyond(c);
        if(out_<=0.)return was(frame(at));
        return wasSoft(frame(clamp(c,-aspect*.97,aspect*.97)),4.5)*.7*exp(-1.8*out_);
      }
      vec3 newAt(vec2 at,vec2 c){
        float out_=beyond(c);
        if(out_<=0.)return will(frame(at));
        return willSoft(frame(clamp(c,-aspect*.97,aspect*.97)),4.5)*.7*exp(-1.8*out_);
      }
      // Lacquer: a hard spark, and the soft window of the room.
      vec3 polish(vec3 c,vec3 n,vec3 at,float amount){
        vec3 v=normalize(vec3(-at.xy*.25,eye)-at*vec3(0.,0.,1.)),r=reflect(-v,n);
        float spark=pow(max(dot(r,normalize(lamp)),0.),40.);
        float pane=smoothstep(.1,.3,r.y)*(1.-smoothstep(.5,.72,r.y))*smoothstep(-.9,-.1,r.x*-1.);
        float f=.06+.5*pow(1.-max(dot(n,v),0.),4.);
        return c+(1.-c)*amount*(.55*spark+f*pane)*(.25+c);
      }`;
    const plan = kit.pass(
      `${shared}
      void main(){
        vec2 c=centerOf(floor(gl_FragCoord.xy)-spare);
        float h=height2(c);
        gl_FragColor=vec4(h,shelter(c,h)*(.42+.58*slope(c,h)),0.,1.);
      }`,
      own,
    );
    const look = `${shared}
      uniform sampler2D board;
      vec2 planned(int i){return texelFetch(board,ivec2(cellAt(i)+spare),0).xy;}`;
    const ground = kit.pass(
      `${shared}
      void main(){
        vec3 room=mix(wasSoft(st,7.),willSoft(st,7.),q)*(.62-.5*dot(st-.5,st-.5));
        vec3 behind=mix(was(st),will(st),step(.5,q));
        gl_FragColor=vec4(mix(behind,room,wall.z),1.);
      }`,
      own,
    );
    const { InstancedBufferGeometry, BoxGeometry } = T;
    const box = new BoxGeometry(2, 2, 2);
    const blocks = new InstancedBufferGeometry();
    blocks.index = box.index;
    for (const key of ['position', 'normal']) blocks.setAttribute(key, box.attributes[key]);
    blocks.instanceCount = most;
    // The shafts of the pins, so that a high one is a tower and does not hover.
    const shafts = kit.mesh(
      blocks,
      `${look}
      varying vec3 face,tint,at;
      varying float deep;
      void main(){
        if(missing(gl_InstanceID)){gl_Position=vec4(2.,2.,2.,1.);return;}
        vec2 c=centerOf(cellAt(gl_InstanceID)),h=half2();
        float x=clamp(phase(c),0.,1.),up=planned(gl_InstanceID).x,turn_=smoothstep(0.,1.,x);
        float top=up-2.*h.x*(1.+.25*sin(pi*turn_));
        deep=position.z>0.?0.:up+.2;
        face=normal;
        vec2 uv=frame(clamp(c,-aspect*.97,aspect*.97));
        tint=mix(wasSoft(uv,3.4),willSoft(uv,3.4),turn_)*mix(1.,.7*exp(-1.8*beyond(c)),step(1e-6,beyond(c)));
        at=vec3(c+position.xy*h*.97,position.z>0.?top:-.2);
        gl_Position=project(at);
      }`,
      `${look}
      varying vec3 face,tint,at;
      varying float deep;
      void main(){
        vec3 n=normalize(face);
        float light=.42+.6*max(dot(n,normalize(lamp)),0.);
        vec3 c=(tint*.95+.012)*light*(.22+.78*exp(-6.*deep));
        gl_FragColor=vec4(land(polish(c,n,at,.8*wall.z)),1.);
      }`,
      known,
      { depth: true },
    );
    const heads = kit.mesh(
      blocks,
      `${look}
      varying vec3 face,at;
      varying vec3 tile;   // center, side
      varying vec3 mood;   // turned, shade, height
      varying vec2 here;
      void main(){
        if(missing(gl_InstanceID)){gl_Position=vec4(2.,2.,2.,1.);return;}
        vec2 c=centerOf(cellAt(gl_InstanceID)),h=half2();
        float x=clamp(phase(c),0.,1.),turned=x*x*(3.-2.*x);
        // The head rolls the way the wave runs.
        float angle=.5*pi*turned*hand,ca=cos(angle),sa=sin(angle);
        vec3 size=vec3(h,h.x),p=position*size,g=normal;
        p.xz=vec2(ca*p.x+sa*p.z,ca*p.z-sa*p.x);
        g.xz=vec2(ca*g.x+sa*g.z,ca*g.z-sa*g.x);
        // The side that ends in front carries the next picture.
        bool fresh=normal.x*-hand>.5,old=normal.z>.5;
        here=old?position.xy:fresh?vec2(position.z*hand,position.y):vec2(position.x,position.z);
        vec2 known=planned(gl_InstanceID);
        float up=known.x;
        p*=1.-(.006+.1*sin(pi*turned))*wall.z;
        p+=vec3(c,up-size.z);
        tile=vec3(c,old?0.:fresh?1.:2.);
        mood=vec3(turned,mix(1.,known.y,wall.z),up);
        face=g;at=p;
        gl_Position=project(p);
      }`,
      `${look}
      varying vec3 face,at;
      varying vec3 tile;
      varying vec3 mood;
      varying vec2 here;
      void main(){
        vec2 p=tile.xy+here*half2();
        // Every side carries a picture, so that no gap is black.
        vec3 c=tile.z<.5?oldAt(p,tile.xy):tile.z<1.5?newAt(p,tile.xy):mix(oldAt(p,tile.xy),newAt(p,tile.xy),mood.x);
        if(mood.x<=0.&&tile.z>.5)c=oldAt(tile.xy,tile.xy);
        if(mood.x>=1.&&tile.z!=1.)c=newAt(tile.xy,tile.xy);
        vec3 n=normalize(face),light=normalize(lamp);
        // Rounded edges catch the light on one side and lose it on the other.
        vec2 rim=1.-abs(here);
        float near=min(rim.x,rim.y),edge=1.-smoothstep(.02,.2,near);
        vec3 bent=normalize(n+.45*edge*vec3(rim.x<rim.y?vec2(sign(here.x),0.):vec2(0.,sign(here.y)),0.)*step(.5,n.z));
        float lit=.5+.5*max(dot(bent,light),0.)/light.z;
        // A dark picture is lit up a little while it is a thing in a room.
        float night=1.-smoothstep(.04,.3,mix(luma(wasSoft(vec2(.5),9.)),luma(willSoft(vec2(.5),9.)),q));
        vec3 shown=c*lit*mood.y*(1.+.35*mood.z);
        // A slope towards the lamp shines even where the picture is black.
        shown+=(1.-shown)*max(0.,mood.y-1.)*(.02+.3*c+night*vec3(.1,.12,.17));
        shown=polish(shown,bent,at,1.);
        shown*=mix(1.,.8,1.-smoothstep(0.,.05,near));
        shown=mix(shown,pow(max(shown,0.),vec3(.78))*1.05+.05*edge*max(0.,bent.y+.3)*(.35+c),night);
        gl_FragColor=vec4(land(mix(c,shown,wall.z)),1.);
      }`,
      known,
      { depth: true },
    );
    const ramp = (a, b, x) => {
      const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
    return ({ prev, next, pass, target, first }) => {
      pages.update(prev, next);
      pulse.listen(pass, first);
      const { x, y } = kit.u.aspect.value;
      const side = Math.sqrt((4 * x * y) / inside);
      const { q } = pass;
      own.wall.value.set(
        Math.round((2 * x) / side),
        Math.round((2 * y) / side),
        ramp(0, 0.14, q) * (1 - ramp(0.82, 0.97, q)),
        ramp(0.02, 0.34, q) * (1 - ramp(0.7, 0.96, q)) * (pass.calm ? 0.3 : 0.72),
      );
      own.press.value = ramp(0.1, 0.36, q) * (1 - ramp(0.7, 0.93, q));
      // It sets off beyond one edge and passes the other at an even pace.
      const reach = x + 0.3 * y;
      const way = Math.max(0, Math.min(1, (q - 0.3) / 0.5));
      own.front.value = -reach - 0.75 + (2 * reach + 1.55) * way;
      if (q <= 0 || q >= 1) return ground(target);
      cast(rough);
      soften(form);
      plan(sheet);
      const smooth = deep.open(next);
      ground(smooth);
      kit.renderer.autoClear = false;
      shafts(smooth);
      heads(smooth);
      deep.show(target);
    };
  },
};
