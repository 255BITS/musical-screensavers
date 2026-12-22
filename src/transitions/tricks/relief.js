import { album, albumGLSL, beats, beatsGLSL } from './parts.js';

// The old picture is a wall of small blocks, and the wall is a landscape: its
// light stands up out of it. We lean over to see the heights. The beat sends
// ripples through the blocks, and one great wave throws each of them into the
// air and lands it on another side, which carries the next picture.
const most = 5600;
// Blocks beyond the edges of the frame, columns and rows, for when it leans.
const spare = [13, 11];

export const relief = {
  name: 'relief',
  proxy: 'honeycomb',
  seconds: 5.6,
  calm: true,
  // Heights come from light, so both pictures need lights and darks. Busy detail
  // only makes them rough.
  suits: (a, b) => 0.66 + 0.12 * Math.abs(a[3] - b[3]) - 0.1 * Math.max(0, a[5]) - 0.06 * Math.max(0, b[5]),
  make(kit) {
    const { T } = kit;
    const pages = album(kit);
    const pulse = beats();
    const wall = { value: new T.Vector4() }; // columns, rows, relief, lean
    const shared = `${albumGLSL}${beatsGLSL}
      uniform vec4 wall;
      const float eye=4.2;   // distance of the viewer from the wall
      const vec3 lamp=vec3(-.5,.6,.62);
      vec2 heart(){return heroA.z>0.?clamp(heroA.xy,-aspect*.7,aspect*.7):vec2(-hand*.55,.25)*aspect;}
      vec2 fold(vec2 uv){return 1.-abs(1.-mod(uv,2.));}
      vec2 half2(){return aspect/wall.xy;}
      // Where a block is in the great wave. It gathers speed as it widens.
      float turning(vec2 c){
        vec2 d=c-heart();
        float reach=length(aspect+abs(heart()));
        float when=.17+.42*pow(length(d)/reach,.75)+.03*hash21(c*31.+salt);
        return clamp((q-when)/.2,0.,1.);
      }
      float height2(vec2 c){
        vec2 uv=fold(frame(c));
        // Heights are measured against the light of the whole picture: a night
        // has mountains too.
        float a=luma(wasSoft(uv,4.6)),b=luma(willSoft(uv,4.6));
        a/=.35+1.6*luma(wasSoft(vec2(.5),9.));b/=.35+1.6*luma(willSoft(vec2(.5),9.));
        float h=.4*sqrt(min(1.,mix(a,b,ramp(.2,.8,turning(c)))));
        float far=length(c-heart());
        for(int j=0;j<4;j++)h+=.11*exp(-1.5*beats[j])*gauss((far-2.4*beats[j])*4.);
        return h*wall.z;
      }
      vec4 project(vec3 p){
        float a=-.72*wall.w,b=.3*hand*wall.w;
        p.xy=rot(.5*b)*p.xy;
        p.xz=vec2(cos(b)*p.x+sin(b)*p.z,cos(b)*p.z-sin(b)*p.x);
        p.yz=vec2(cos(a)*p.y-sin(a)*p.z,cos(a)*p.z+sin(a)*p.y);
        p.y+=.1*wall.w;
        float w=eye-p.z-.35*wall.w;
        return vec4(p.xy/aspect*eye,(10.5*w-10.)/9.5,w);
      }
      const vec2 spare=vec2(${spare.map((n) => n.toFixed(1))});
      vec2 cellAt(int i){int n=int(wall.x+2.*spare.x);return vec2(float(i%n),float(i/n))-spare;}
      bool missing(int i){vec2 n=wall.xy+2.*spare;return float(i)>=n.x*n.y;}
      vec2 centerOf(vec2 cell){return (cell+.5-.5*wall.xy)*2.*half2();}
      // Shade from taller blocks that stand towards the lamp.
      float shelter(vec2 c,float h){
        vec2 way=normalize(lamp.xy)*2.*half2();
        float cover=max(height2(c+way)-h-.05,height2(c+2.3*way)-h-.12);
        return 1.-.62*smoothstep(0.,.13,cover);
      }`;
    const all = { ...pages.uniforms, ...pulse.uniforms, wall };
    const ground = kit.pass(
      `${shared}
      void main(){
        vec3 room=mix(wasSoft(st,7.),willSoft(st,7.),q)*(.55-.6*dot(st-.5,st-.5));
        vec3 behind=mix(was(st),will(st),step(.5,q));
        gl_FragColor=vec4(mix(behind,room,wall.z),1.);
      }`,
      all
    );
    const { InstancedBufferGeometry, BoxGeometry } = T;
    const box = new BoxGeometry(2, 2, 2);
    const blocks = new InstancedBufferGeometry();
    blocks.index = box.index;
    for (const key of ['position', 'normal']) blocks.setAttribute(key, box.attributes[key]);
    blocks.instanceCount = most;
    // What the blocks stand on, so that a high one is a tower and does not hover.
    const posts = kit.mesh(
      blocks,
      `${shared}
      varying vec3 face,tint;
      varying float deep;
      void main(){
        if(missing(gl_InstanceID)){gl_Position=vec4(2.,2.,2.,1.);return;}
        vec2 c=centerOf(cellAt(gl_InstanceID)),uv=fold(frame(c)),h=half2();
        float up=height2(c),x=turning(c);
        float top=up-2.*max(h.x,h.y)*(1.+.3*sin(pi*x));
        deep=position.z>0.?up:-.1;
        face=normal;
        tint=mix(wasSoft(uv,5.),willSoft(uv,5.),ramp(.3,.7,x));
        gl_Position=project(vec3(c+position.xy*h*.985,position.z>0.?top:-.3));
      }`,
      `${shared}
      varying vec3 face,tint;
      varying float deep;
      void main(){
        float light=max(dot(face,normalize(lamp)),0.);
        gl_FragColor=vec4((tint+.02)*(.3+.75*light)*(.45+.55*smoothstep(-.05,.35,deep)),1.);
      }`,
      all,
      { depth: true }
    );
    const turn = kit.mesh(
      blocks,
      `${shared}
      varying vec3 face,at;
      varying vec3 tile;   // center, side
      varying vec4 mood;   // leap, height, shade, turned
      varying vec2 here;
      void main(){
        if(missing(gl_InstanceID)){gl_Position=vec4(2.,2.,2.,1.);return;}
        vec2 c=centerOf(cellAt(gl_InstanceID)),d=c-heart(),h=half2();
        float far=length(d),x=turning(c);
        // Tumbles over, passes the stop a little, and settles.
        float over=x<1.?1.-exp(-5.5*x)*cos(8.*x)*(1.-x*x*x):1.;
        over*=smoothstep(0.,.14,x);
        float rock=0.;
        for(int j=0;j<4;j++){
          float b=beats[j],w=(far-2.4*b)*4.;
          rock-=exp(-1.5*b)*w*gauss(w);
        }
        // It falls outward, away from the heart of the wave.
        vec2 n=d/max(far,1e-4);
        bool wide=abs(n.x)>abs(n.y);
        float sense=wide?sign(n.x+1e-5):sign(n.y+1e-5);
        float angle=.5*pi*over+.4*rock*wall.z*(1.-sin(pi*x));
        // A block is as deep as the side that will come to the front is wide.
        vec3 size=vec3(h,wide?h.x:h.y);
        float ca=cos(angle),sa=sin(angle)*sense;
        vec3 p=position*size,g=normal;
        if(wide){p.xz=vec2(ca*p.x+sa*p.z,ca*p.z-sa*p.x);g.xz=vec2(ca*g.x+sa*g.z,ca*g.z-sa*g.x);}
        else{p.yz=vec2(ca*p.y+sa*p.z,ca*p.z-sa*p.y);g.yz=vec2(ca*g.y+sa*g.z,ca*g.z-sa*g.y);}
        // The side that ends in front carries the next picture.
        vec3 ahead=wide?vec3(-sense,0.,0.):vec3(0.,-sense,0.);
        bool fresh=dot(normal,ahead)>.5,old=normal.z>.5;
        here=old?position.xy:wide?vec2(position.z*sense,position.y):vec2(position.x,position.z*sense);
        float up=height2(c);
        float leap=sin(pi*min(x*1.5,1.));
        p*=1.-.012*wall.z;
        p+=vec3(c,up-size.z+wall.z*leap*(.2+.1*hash21(c*17.)));
        tile=vec3(c,old?0.:fresh?1.:2.);
        mood=vec4(leap,up,mix(1.,shelter(c,up+.2*leap),wall.z),x);
        face=g;at=p;
        gl_Position=project(p);
      }`,
      `${shared}
      varying vec3 face,at;
      varying vec3 tile;
      varying vec4 mood;
      varying vec2 here;
      void main(){
        vec2 uv=fold(frame(tile.xy+here*half2()));
        vec3 a=was(uv),b=will(uv);
        // Through the cracks the sides show the picture that is in front.
        vec3 c=tile.z<.5?mix(a,b*.6,ramp(.8,1.,mood.w)):tile.z<1.5?mix(a*.6,b,ramp(0.,.12,mood.w)):mix(a,b,mood.w)*.66;
        vec3 n=normalize(face),light=normalize(lamp);
        // Rounded edges catch the light on one side and lose it on the other.
        vec2 rim=1.-abs(here);
        float near=min(rim.x,rim.y),edge=1.-smoothstep(.02,.16,near);
        vec3 bent=normalize(n+.5*edge*vec3(rim.x<rim.y?vec2(sign(here.x),0.):vec2(0.,sign(here.y)),0.)*step(.5,n.z));
        float lit=.42+.58*max(dot(bent,light),0.)/light.z;
        float gleam=pow(max(dot(reflect(-light,bent),normalize(vec3(-at.xy*.4,eye))),0.),18.);
        vec3 shown=c*lit*mood.z*(1.+.2*mood.y)+gleam*(.03+.4*mood.x)*(.3+c);
        shown*=mix(1.,.72,1.-smoothstep(0.,.05,near));
        // A dark picture is lit up a little while it is a thing in a room.
        float night=1.-smoothstep(.04,.3,mix(luma(wasSoft(vec2(.5),9.)),luma(willSoft(vec2(.5),9.)),q));
        shown=mix(shown,pow(shown,vec3(.74))*1.08+.05*edge*bent.y*(.3+c),night);
        gl_FragColor=vec4(land(mix(c,shown,wall.z)),1.);
      }`,
      all,
      { depth: true }
    );
    const ramp = (a, b, x) => {
      const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
    return ({ prev, next, pass, target, first }) => {
      pages.update(prev, next);
      pulse.listen(pass, first);
      const { x, y } = kit.u.aspect.value;
      const side = Math.sqrt((4 * x * y) / 2500);
      const { q } = pass;
      wall.value.set(
        Math.round((2 * x) / side),
        Math.round((2 * y) / side),
        ramp(0, 0.16, q) * (1 - ramp(0.8, 0.97, q)),
        ramp(0.02, 0.36, q) * (1 - ramp(0.62, 0.95, q)) * (pass.calm ? 0.35 : 1)
      );
      ground(target);
      if (q <= 0 || q >= 1) return;
      kit.renderer.autoClear = false;
      posts(target);
      turn(target);
    };
  },
};
