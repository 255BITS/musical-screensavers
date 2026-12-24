import { mix, random, smooth } from '../../random.js';
import { album, albumGLSL, beats, beatsGLSL } from './parts.js';
import { stage } from './studio.js';

// We look down, and still water lies in front of the old picture. The mirror is
// wrong: another world hangs in it, upside down, and there is nothing above the
// water that it could be the image of. Then the sea draws itself up, and the
// thing itself stands in the wave, the right way up and foot to foot with its own
// reflection. The wave throws its lip over us and peels along, and for a moment
// we are in the barrel. We go through the wall of water, and are there.
//
// The water is one sheet, w across and from near to far. y = 0 is the calm level,
// z comes towards us, and one unit is half the short side of the frame at the
// distance `focal`. The sheet runs in parts: flat water in front (0 to 1), up
// the face to the crest (1 to 2), under the lip to its tip (2 to 3), back over the
// top of it (3 to 4), and down behind to the horizon (4 to 5).
const focal = 2.6,
  across = 260,
  rows = [18, 54, 40, 50, 26],
  drops = 3600,
  puffs = 520,
  beads = 46;
const patch = 512;

const tide = `
  uniform float yaw,ahead,rise;
  uniform vec3 eye;                 // over the water, and its distance from z = 0
  const float focal=${focal.toFixed(2)},stands=-1.;
  // How high the wave is at a place along it, and how far it has broken there.
  // It breaks from one side to the other.
  vec2 wave(float x,float k){
    float w=x*hand;
    float high=2.05*ramp(.28,.54,k)+.6*ramp(.52,.7,k)+.9*ramp(.68,.8,k);
    high*=.36+.64*(1.-ramp(-1.6,3.6,w-3.*ramp(.5,.74,k)));
    high*=1.-.18*ramp(-1.5,-6.,w);
    float front=mix(-6.4,1.1,ramp(.37,.66,k)*.5+.5*clamp((k-.37)/.29,0.,1.));
    return vec2(high,ramp(0.,1.,(front-w)/2.3));
  }
  // The inner side of the water at an angle around the barrel, 0 at its foot, pi at
  // the crest. From there the lip flies as anything thrown does.
  vec2 barrel(float a,float high,float broken){
    float bent=ramp(0.,.38,broken),deep=1.5+.35*high,turn=a-pi;
    if(turn<=0.)return vec2(mix(-deep*a/pi,-.36*high*sin(a),bent),.5*high*(1.-cos(a)));
    return vec2(-deep*(1.-bent)+.25*high*turn,high*(1.-turn*turn/(pi*pi)));
  }
  float reach(float broken){return pi*ramp(.12,1.,broken);}
  // From the sea to the eye. The third is the distance.
  vec3 turned(vec3 v){float c=cos(yaw),s=sin(yaw)*hand;return vec3(c*v.x-s*v.z,v.y,s*v.x+c*v.z);}
  vec3 seen(vec3 at){return turned(at-vec3(0.,0.,stands))+vec3(0.,0.,stands);}
  vec4 lens(vec3 v){
    float w=eye.z-v.z;
    return vec4(focal*(v.x-eye.x)/aspect.x,(focal*(v.y-eye.y)+ahead*w)/aspect.y,(60.1*w-12.)/59.9,w);
  }`;

export const mirror = {
  name: 'mirror',
  proxy: 'wave',
  seconds: 8.4,
  linger: [[0.72, 0.09, 0.5]],
  // Calm pictures leave the water clear, and warm over cold tells them apart.
  suits: (a, b) => 0.6 - 0.1 * (a[5] + b[5]) + 0.1 * Math.abs(a[4] - b[4]),
  make(kit) {
    const { T, renderer } = kit;
    const pages = album(kit),
      pulse = beats(),
      deep = stage(kit);
    // Drawn once. Foam is a web, fine bubbles and two noises, and the ripples are
    // the slopes of a soft swell. Eight bits would show steps in those.
    const cloth = {
      wrapS: T.RepeatWrapping,
      wrapT: T.RepeatWrapping,
      generateMipmaps: true,
      minFilter: T.LinearMipmapLinearFilter,
      magFilter: T.LinearFilter,
      anisotropy: 8,
    };
    const foam = kit.buffer(patch, patch, cloth),
      ripples = kit.buffer(patch / 2, patch / 2, { ...cloth, type: T.HalfFloatType });
    const weave = `
      float dice(vec2 i,float n){return hash21(mod(i,n)+n*1.7);}
      float cloth(vec2 p,float n){
        p*=n;vec2 i=floor(p),f=p-i;f=f*f*f*(f*(6.*f-15.)+10.);
        return mix(mix(dice(i,n),dice(i+vec2(1,0),n),f.x),mix(dice(i+vec2(0,1),n),dice(i+1.,n),f.x),f.y);
      }
      float cloud(vec2 p,float n){
        float s=0.,a=.5;
        for(int i=0;i<5;i++){s+=a*cloth(p,n);n*=2.;a*=.52;}
        return s;
      }`;
    const churn = kit.pass(`${weave}
      // How near the wall between two bubbles is.
      float web(vec2 p,float n){
        p*=n;vec2 i=floor(p),f=p-i;float a=9.,b=9.;
        for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
          vec2 g=vec2(float(x),float(y));
          vec2 o=g+.5+.45*sin(tau*vec2(dice(i+g,n),dice(i+g+31.,n)))-f;
          float d=length(o);
          if(d<a){b=a;a=d;}else if(d<b)b=d;
        }
        return 1.-smoothstep(0.,.34,b-a);
      }
      void main(){
        vec2 w=st+.05*vec2(cloud(st+.3,4.),cloud(st+.7,4.));
        float large=web(w,7.),middle=web(w+.13,17.),small=web(w+.4,41.);
        float torn=cloud(st+.21,5.);
        float lace=max(large*ramp(.3,.62,torn),max(.8*middle*ramp(.42,.7,torn),.6*small*ramp(.5,.75,torn)));
        gl_FragColor=vec4(lace,small,cloud(st,4.),cloud(st+.5,9.));
      }`);
    const wrinkle = kit.pass(`${weave}
      float swell(vec2 p){return cloth(p,4.)+.42*cloth(p+.3,9.)+.17*cloth(p+.6,19.)+.06*cloth(p+.1,41.);}
      void main(){
        const float e=.002;
        gl_FragColor=vec4(.17*vec2(swell(st+vec2(e,0.))-swell(st-vec2(e,0.)),
          swell(st+vec2(0.,e))-swell(st-vec2(0.,e)))/(2.*e),0.,1.);
      }`);
    const sea = {
      yaw: { value: 0 },
      ahead: { value: 0 },
      rise: { value: 0 },
      eye: { value: new T.Vector3(0, 0.8, focal) },
      lifted: { value: 0 },
      dive: { value: 0 },
    };
    const mine = {
      ...pages.uniforms,
      ...pulse.uniforms,
      ...sea,
      foam: { value: foam.texture },
      ripples: { value: ripples.texture },
    };
    // Behind the water stands the old world. The wave takes its light.
    const behind = kit.pass(
      `uniform float lifted,rise;
      void main(){
        vec2 p=plane(st);
        vec3 c=was(frame(vec2(p.x,p.y-lifted)));
        gl_FragColor=vec4(c*(1.-.3*rise*ramp(1.4,-.6,p.y)),1.);
      }`,
      sea,
    );
    const lamps = `
      // The light of the old world, for everything that is white here.
      vec3 white(){
        vec3 lamp=mix(wasSoft(vec2(.5,.6),8.),willSoft(vec2(.5),8.),ramp(.5,.8,q));
        return mix(lamp/max(.12,max(lamp.r,max(lamp.g,lamp.b))),vec3(1.),.84);
      }`;
    // One sheet of water. The rows of it lie as the parts do.
    const sheet = new T.BufferGeometry();
    {
      const place = [],
        index = [];
      rows.forEach((count, part) => {
        for (let j = 0; j <= count; j++)
          for (let i = 0; i <= across; i++) place.push((2 * i) / across - 1, part, j / count);
      });
      let from = 0;
      for (const count of rows) {
        for (let j = 0; j < count; j++)
          for (let i = 0; i < across; i++) {
            const a = from + j * (across + 1) + i,
              b = a + across + 1;
            index.push(a, a + 1, b, a + 1, b + 1, b);
          }
        from += (count + 1) * (across + 1);
      }
      sheet.setAttribute('position', new T.BufferAttribute(new Float32Array(place), 3));
      sheet.setIndex(index);
    }
    const water = kit.mesh(
      sheet,
      `${tide}
      varying vec3 at,norm,plain;    // seen from the eye, and where it is in the sea
      varying vec4 where;          // angle round the barrel, height of the wave, how broken, 0 to 1 along the lip
      varying float foot;          // the height on the screen where the wave stands
      flat varying float part;
      // A place on the sheet. \`thick\` is what lies between the inner and the outer side.
      vec3 lay(float x,float part,float k,vec2 now,out float a,out float lip){
        float high=now.x,far=reach(clamp(now.y,0.,1.));
        // The edge of the lip is torn into fingers.
        far*=1.+.1*(noise(vec2(x*2.3,age*.7))-.5)+.05*(noise(vec2(x*8.,age*1.3+7.))-.5)*ramp(.2,.6,now.y);
        far=min(far,pi*1.03);
        vec2 b;float flow=.05*(1.+high);
        lip=0.;a=0.;
        if(part<.5){b=vec2(mix(eye.z+.6,stands,sqrt(k)),0.);}
        else if(part<1.5){a=pi*k;b=barrel(a,high,now.y)+vec2(stands,0.);}
        else{
          a=part<2.5?pi+far*k:part<3.5?pi+far*(1.-k):pi;
          b=barrel(a,high,now.y)+vec2(stands,0.);
          lip=clamp((a-pi)/max(far,.001),0.,1.);
          float body=.2*high*ramp(.05,.5,now.y)*(1.-.93*pow(lip,.6));
          if(part>2.5){
            vec2 t=normalize(vec2(.25*high+.01,-2.*high*(a-pi)/(pi*pi)));
            b+=vec2(-t.y,t.x)*body;
          }
          if(part>3.5){
            float d=44.*k*k*k;
            b=vec2(b.x-d,b.y*exp(-pow(d/(1.1+.5*high),2.)));
          }
        }
        float chop=(noise(vec2(x*.9-age*.5*hand,b.x*1.1+age*.6))-.5)+.4*(noise(vec2(x*2.3+age*.4,b.x*2.6-a*1.7+age))-.5);
        return vec3(x,b.y+chop*flow*(1.-.6*lip),b.x+.5*chop*flow);
      }
      void main(){
        part=position.y;
        float k=position.z;
        // The far water has to be wider.
        float wide=part>3.5?mix(8.4,80.,k*k*k):8.4;
        float x=position.x*wide,a,lip,no,ne;
        vec2 now=wave(clamp(x,-8.4,8.4),q);
        vec3 p=lay(x,part,k,now,a,lip);
        float e=k>.5?-.02:.02;
        vec3 u=(lay(x,part,k+e,now,no,ne)-p)*sign(e),v=lay(x+.05,part,k,wave(clamp(x+.05,-8.4,8.4),q),no,ne)-p;
        vec3 n=cross(v,u);
        norm=turned(length(n)>1e-7?normalize(n):vec3(0.,1.,0.));
        at=seen(p);plain=p;
        where=vec4(a,now.x,now.y,lip);
        vec4 f=lens(seen(vec3(x,0.,stands)));
        foot=f.y/max(f.w,.2)*aspect.y;
        gl_Position=lens(at);
      }`,
      `${tide}${albumGLSL}${beatsGLSL}${lamps}
      uniform sampler2D foam,ripples;
      uniform float lifted,dive;
      varying vec3 at,norm,plain;
      varying vec4 where;
      varying float foot;
      flat varying float part;
      vec4 froth(vec2 p){return texture(foam,p);}
      vec2 slope(vec2 p){return texture(ripples,p).xy;}   // about -1 to 1
      vec2 fold(vec2 uv){return 1.-abs(1.-abs(uv));}
      void main(){
        vec2 p=plane(gl_FragCoord.xy/(height*aspect));
        vec3 V=normalize(vec3(eye.x,eye.y,eye.z)-at),N=normalize(norm);
        if(dot(N,V)<0.)N=-N;
        float a=where.x,high=where.y,broken=where.z,lip=where.w;
        float wet=1.-dive,up=ramp(.02,.5,high);
        vec3 light=white(),sun=normalize(vec3(.55*hand,.75,-.25));
        vec3 mood=willSoft(vec2(.5),7.);
        vec3 depth=mix(vec3(.01,.13,.17),mood*vec3(.25,.7,.8),.4);
        float horizon=ahead;
        vec3 c=vec3(0.);
        float solid=1.;

        // Flat water. It mirrors truly far away, and near us it mirrors what is not there.
        float calm_=part<.5?1.:(part<1.5||part>3.5?1.-up:0.);
        if(calm_>0.){
          vec2 s=.6*slope(plain.xz*.16+vec2(.012,.03)*age)+.45*slope(plain.xz*.43+vec2(-.03,.05)*age);
          for(int i=0;i<4;i++){
            float b=beats[i],r=length(plain.xz-vec2(0.,.6))-2.6*b;
            s+=.5*sin(r*9.)*gauss(r*1.3)*ramp(0.,.25,b)*exp(-1.5*b)*normalize(plain.xz-vec2(0.,.6)+1e-3);
          }
          float line=mix(horizon,min(foot,horizon),up);
          float t=max(line-p.y,0.),far=ramp(0.,.35,t);
          s*=(.55+.45*far)*(1.+.8*rise);
          vec2 m=vec2(p.x+s.x*.03*far,(t+s.y*.085*far)/.72-aspect.y);
          vec3 image=willAt(fold(frame(m)),.2);
          vec3 truth=wasSoft(frame(vec2(p.x+s.x*.05,horizon+t+s.y*.16*min(1.,t*5.)-lifted)),1.+2.*far);
          float lie=mix(ramp(.06,.3,t+.5*s.y*min(t*4.,.5)+.05*s.x),1.,up);
          c=mix(truth*.9,image,lie);
          // Where we look steeply down, some of the depth shows.
          c=mix(depth,c,clamp(.93-.22*ramp(.3,1.1,t)-.3*s.y*far,.45,1.));
          float glint=pow(clamp(s.y*.8+.12*s.x+.02,0.,1.),4.);
          c+=light*(1.-luma(c))*glint*(.35+.5*pulse.z);
          // The wave leans over it, and pushes foam along.
          float near=plain.z-stands,land=.25*pi*high;
          c*=1.-.6*up*exp(-max(near,0.)*1.5)*(.5+.5*broken);
          vec4 f=froth(plain.xz*vec2(.3,.34)+vec2(0.,-.05*age)),g=froth(plain.xz*vec2(.9,1.)+.4);
          float strewn=up*(.5*exp(-max(near,0.)*1.6)+1.3*broken*gauss((near-land)*1.5));
          float k=ramp(.12,.5,f.x*strewn+.55*g.x*strewn+(f.z-.42)*1.4*broken*gauss((near-land)*2.));
          c=mix(c,light*(.6+.45*g.z),k*.92*wet);
        }
        if(calm_<1.){
          vec3 w;
          // What the water stands for: up the face the picture, foot to foot with its image.
          float v=a/pi;
          vec2 rib=vec2(plain.x*.3+.12*hand*v*v,v*.16*max(high,.4)-age*.075);
          vec2 s=.75*slope(rib)+.4*slope(rib*vec2(2.7,1.7)+.3);
          vec3 side=normalize(cross(vec3(0.,1.,0.),N)+vec3(1e-4,0.,0.));
          vec3 M=normalize(N+.34*wet*(side*s.x+cross(N,side)*s.y));
          vec3 R=reflect(-V,M);
          float face=clamp(dot(V,M),0.,1.),edge_=.03+.97*pow(1.-face,5.);
          vec2 sky=.5+.5*vec2(R.x*.7,clamp(R.y,-.2,1.)*.9);
          vec3 above=mix(wasSoft(sky,3.4),willSoft(sky,3.4),ramp(.55,.8,q));
          // It falls in threads, and towards its edge the sheet is torn to lace and drops.
          vec2 run=vec2(plain.x*.34-.05*hand*lip,lip*.5*max(high,.3)*broken-age*.16);
          vec4 g=vec4(0.),f=g,t=g;
          if(part>1.5){
            f=froth(run);g=froth(run*vec2(2.6,2.)+.31);
            t=froth(vec2(plain.x*.9-.1*hand*lip,lip*.24*max(high,.3)*broken-age*.12));
            vec4 h=froth(run*vec2(7.3,3.1)+.13);
            float torn=.3*t.z+.25*g.z+.3*h.z+.15*h.w+.22*f.x-.5;
            solid=mix(1.,ramp(-.08,.1,torn*2.1+1.35*(.8-lip)),ramp(0.,.3,broken));
            if(solid<.03)discard;
          }
          if(part<2.5){
            float over=max(v-1.,0.);
            vec2 on=vec2(plain.x/1.42,(2.*min(v,1.)-1.-over)*aspect.y);
            on=mix(on,p,mix(.3,1.,dive));
            // Water bends what is in it: more where it leans, and at every ripple.
            vec2 bend=wet*(vec2(.03,.026)*s+vec2(-.05*norm.x,.1*N.y));
            vec2 split=wet*bend*.09;
            // Past its edges the picture runs back into itself.
            vec2 to=fold(frame(on+bend));
            float past=ramp(.96,1.12,abs(on.x)/aspect.x);
            w=mix(will(to),willSoft(to,3.),past);
            if(wet>0.){
              vec2 r=fold(frame(on+bend+split)),b=fold(frame(on+bend-split));
              w.r=mix(will(r).r,w.r,past);w.b=mix(will(b).b,w.b,past);
              vec3 blur=willSoft(to,4.);
              vec3 pure=w;
              // Deep at the foot, lit through where it thins towards the crest.
              w=mix(w,blur*.6+depth*.5,.85*ramp(.0,.5,over));
              w*=mix(vec3(.42,.72,.8),vec3(1.02,1.04,1.02),ramp(-.05,.5,v));
              w=mix(w,w*vec3(.66,.95,.98)+depth*.3*(1.-luma(w)),.6+.3*ramp(.5,1.,v));
              w*=1.+.24*s.x*hand+.12*s.y;
              float thin=ramp(.5,1.02,v)*(1.-ramp(1.,1.5,v));
              w+=light*vec3(.18,.72,.62)*thin*thin*.6*(1.-luma(w));
              // The roof and the closed end of the barrel lie in shade.
              float roof=broken*ramp(.55,1.25,v);
              w*=1.-.62*roof*(1.-.45*thin);
              w*=1.-.5*ramp(.75,1.,broken)*ramp(-.5,-5.,plain.x*hand);
              w=mix(w,above,edge_*.8);
              // Two hard lights ride on the ribs.
              w+=light*(pow(max(dot(R,sun),0.),50.)*.9+pow(max(dot(R,normalize(vec3(-.5*hand,.5,.7))),0.),90.)*.35)*up;
              w+=light*.16*pow(clamp(.35+.8*s.x*hand,0.,1.),5.)*(1.-luma(w));
              // White water is drawn up from the foot in long threads.
              vec4 f=froth(rib*vec2(1.5,1.)+.04*s),g=froth(rib*vec2(3.7,2.1)+.37);
              float veil=f.x*ramp(.3,1.1,v)*.95+1.1*f.x*exp(-v*7.)+.6*g.x*ramp(.75,1.2,v);
              // The crest is heaped with it.
              veil+=.8*ramp(.8,1.04,v+.16*(g.z-.5))*ramp(.35,.6,.5*f.z+.5*g.z);
              veil+=1.2*broken*exp(-v*6.)*ramp(.3,.6,g.z);
              w=mix(w,light*(.6+.45*g.z),clamp(ramp(.3,.75,.6*veil+.8*(.5*f.z+.5*g.w-.3)*ramp(.1,.6,veil)),0.,.9)*ramp(.1,.6,high)*(1.-.5*roof)*ramp(.45,.05,dive));
              w=mix(w,light*(.55+.5*g.z),.85*ramp(.45,.85,lip)*broken);
              w=mix(pure,w,wet);
            }
          }else{
            // The outer side of the lip: a sheet of water that breaks up as it falls.
            vec4 h=froth(vec2(plain.x*.9-.1*hand*lip+.022*hand,lip*.24*max(high,.3)*broken-age*.12+.006));
            vec2 q2=vec2(p.x+.12*s.x-.1*N.x,p.y+.1*s.y-.1*N.y);
            vec3 back=mix(was(frame(q2-vec2(0.,lifted))),willSoft(frame(q2),3.),.35+.4*broken);
            w=back*vec3(.5,.86,.88)+light*vec3(.05,.24,.22)*(1.-luma(back));
            w=mix(w,above,edge_);
            w+=light*pow(max(dot(R,sun),0.),40.);
            float body=.4*t.z+.3*t.w+.3*f.z,bump=.4*t.z+.3*t.w-.4*h.z-.3*h.w;
            float cover=ramp(.36,.62,body+.34*(lip-.55)+.12*(g.z-.5))+.4*f.x*lip;
            cover*=ramp(.02,.4,broken);
            // Foam has a body, so it has a lit and a shaded side.
            float lit=.66+.3*clamp(dot(N,sun),-.5,1.)+2.4*bump+.3*(g.w-.5)+.1*g.y;
            w=mix(w,light*mix(vec3(.24,.5,.62),vec3(1.03),clamp(lit,0.,1.)),clamp(cover,0.,.96));
          }
          c=mix(w,c,calm_);
        }
        // Far water lies in the air of the old world.
        if(part>3.5&&rise<1.){
          float haze=exp(-max(horizon-p.y,0.)*26.)*(1.-up);
          c=mix(c,wasSoft(frame(vec2(p.x,p.y-lifted+.02)),3.),haze*.75);
        }
        gl_FragColor=vec4(c,solid);
      }`,
      mine,
      { depth: true, transparent: true },
    );
    // What is torn off: drops from the lip, and clouds of spray where it comes down.
    const quads = (count, seeds) => {
      const g = new T.InstancedBufferGeometry();
      g.setAttribute(
        'position',
        new T.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3),
      );
      g.setIndex([0, 1, 2, 0, 2, 3]);
      g.setAttribute('seed', new T.InstancedBufferAttribute(new Float32Array(4 * count).map(seeds), 4));
      g.instanceCount = count;
      return g;
    };
    const dice = random(7411);
    const flying = quads(drops + puffs, (_, i) => (i % 4 === 3 ? Number(i >= 4 * drops) : dice()));
    const spray = kit.mesh(
      flying,
      `${tide}
      attribute vec4 seed;          // where, when, luck, and 1 for a cloud
      varying vec2 on,way;
      varying vec3 kind;
      void main(){
        bool cloud=seed.w>.5;
        float born=mix(.43,.84,seed.y),t=(q-born)*span,l1=fract(seed.z*17.3),l2=fract(seed.z*71.9),l3=fract(seed.z*133.7),life=cloud?(l1>.5?1.1+.5*seed.z:.45+.4*seed.z):.55+.7*seed.z;
        float x=mix(-6.4,cloud?1.:4.6,seed.x)*hand;
        gl_Position=vec4(9.,9.,9.,1.);
        on=position.xy;kind=vec3(0.);way=vec2(0.);
        if(t<0.||t>life)return;
        vec2 now=wave(x,born);
        // A drop leaves the edge while it falls, a cloud waits until it has landed.
        // The wind takes others off the crest.
        bool wind=!cloud&&l2>.45,edge=cloud&&l1<.5;
        if(now.x<.7||(cloud?now.y<(edge?.12:.86):!wind&&now.y<.14))return;
        float a=pi+(wind?0.:reach(now.y));
        vec2 b=barrel(a,now.x,now.y);
        vec3 p=vec3(x,max(b.y,.02)+(wind?.16*now.x*ramp(.05,.5,now.y):0.),b.x+stands),v;
        if(edge)v=vec3((l1-.2)*.6*hand,.2+.5*l2,.25+.5*l3);
        else if(cloud)v=vec3((l1-.4)*.8*hand,.5+1.1*l2,.5*(l3-.3));
        else if(wind)v=vec3((l1-.6)*1.3*hand,.9+1.7*l3*l3,.1-.6*l1);
        else if(now.y>.9)v=vec3((l1-.5)*2.,1.2+2.6*l2*l2,1.2*(l3-.4));
        else v=vec3((l1-.3)*1.1*hand,.25+1.5*l2*l2,.4+.9*l3);
        float pull=cloud?.8:2.7;
        p+=v*t;p.y-=pull*t*t*.5;
        v.y-=pull*t;
        p=seen(p);v=turned(v);
        vec4 c=lens(p);
        if(c.w<.25)return;
        float size=edge?(.06+.13*l3)*(.6+1.6*t):cloud?(.2+.42*l3)*(.5+1.1*t):mix(.007,.02,l3*l3)+.022*pow(l1,14.);
        vec2 u=v.xy+vec2(1e-3,0.);float fast=length(u);u/=fast;
        float stretch=cloud?1.:1.+min(1.1,.35*fast);
        vec2 off=cloud?rot(6.*l1+.3*t)*position.xy:u*position.x*stretch+vec2(-u.y,u.x)*position.y/sqrt(stretch);
        way=off;
        c.xy+=off*size*focal/aspect;
        kind=vec3(seed.w,min(min(1.,t*(cloud?5.:14.)),(life-t)*(cloud?1.4:5.))*ramp(cloud?.6:.25,cloud?1.7:.8,c.w)*(1.-ramp(.67,.79,q)),l2);
        // A cloud floats before what it rises from, or that would cut it.
        float near=max(c.w-(cloud?1.3*size:0.),.22);
        c.z=c.w*(60.1*near-12.)/(59.9*near);
        gl_Position=c;
      }`,
      `${albumGLSL}${lamps}
      uniform sampler2D foam;
      varying vec2 on,way;
      varying vec3 kind;
      void main(){
        float r=length(on);
        if(r>1.||kind.y<=0.)discard;
        vec3 light=white();
        if(kind.x>.5){
          vec2 at=on*.17+kind.z*7.;
          vec4 f=texture(foam,at),g=texture(foam,at*2.3+.2);
          float d=.62*f.w+.38*g.z,e=.62*texture(foam,at+vec2(.01,.03)).w+.38*g.z;
          float body=ramp(.12,.5,d-.62*r*r+.1)*(1.-ramp(.75,1.,r));
          float lit=clamp(.72+.22*way.y+4.*(d-e),0.,1.);
          gl_FragColor=vec4(light*mix(vec3(.5,.66,.74),vec3(1.),lit),body*kind.y*.8);
        }else{
          float lit=gauss(length(on-vec2(-.3,.35))*2.4);
          vec3 c=mix(light*vec3(.55,.78,.82),vec3(1.),.35+.65*lit)*(1.-.35*ramp(.55,.9,r)*(1.-lit));
          gl_FragColor=vec4(c,(1.-ramp(.72,1.,r))*kind.y);
        }
      }`,
      { ...pages.uniforms, ...sea, foam: { value: foam.texture } },
      { depth: true, transparent: true, depthWrite: false },
    );
    // We come out with a wet lens. A sheet of water runs down it, and beads stay.
    const lens = kit.pass(
      `${albumGLSL}
      uniform sampler2D scene,ripples;
      uniform float dive;
      void main(){
        vec2 p=plane(st);
        float gone=ramp(.985,.86,q)*ramp(.0,.6,dive);
        vec2 s=texture(ripples,vec2(p.x*.32,p.y*.1+q*2.4)).xy*gone;
        float ring=length(p)-4.2*max(dive-.25,0.);
        s+=normalize(p+1e-3)*gauss(ring*4.)*.9*ramp(.1,.4,dive)*ramp(1.,.6,dive);
        vec2 at=st+s*.016/aspect;
        vec3 c=dive<1.?textureLod(scene,clamp(at,0.,1.),0.).rgb:will(at);
        if(dive>.6&&dive<1.)c=mix(c,will(at),ramp(.6,1.,dive));
        c+=(1.-c)*c*pow(clamp(.2+.8*s.y,0.,1.),4.)*.5*gone;
        gl_FragColor=vec4(land(c),1.);
      }`,
      { ...pages.uniforms, ...sea, scene: { value: null }, ripples: { value: ripples.texture } },
    );
    const clinging = kit.mesh(
      quads(beads, () => dice()),
      `attribute vec4 seed;
      varying vec2 at,on;
      varying vec2 kind;
      void main(){
        // It clings, lets go, and runs down in fits and starts.
        float t=(q-.8-.03*seed.w)*span,size=mix(.007,.032,pow(seed.z,3.))*(1.-ramp(.9,.985,q));
        float run=max(0.,t-.2-.3*seed.w)*18.*size;
        on=(2.*seed.xy-1.)*aspect+vec2(.012*sin(seed.w*40.+6.*run),-run);
        at=position.xy;kind=vec2(ramp(0.,.15,t),size);
        gl_Position=t<0.||size<=0.?vec4(9.,9.,9.,1.):vec4((on+size*at*vec2(1.,1.12+min(.4,run)))/aspect,0.,1.);
      }`,
      `${albumGLSL}
      varying vec2 at,on;
      varying vec2 kind;
      void main(){
        float r=length(at);
        if(r>1.||kind.x<=0.)discard;
        // A bead shows the world behind it upside down, as the water did.
        vec2 uv=frame(on*.8-at*(.4+.5*r*r));
        vec3 c=willSoft(1.-abs(1.-abs(uv)),2.)*(1.15-.55*pow(r,4.));
        float lit=gauss(length(at-vec2(-.36*hand,.42))*4.2)+.5*gauss((r-.78)*7.)*ramp(.1,.9,dot(at,vec2(.4*hand,-.85)));
        c+=(1.-luma(c))*lit*.6;
        gl_FragColor=vec4(c,.92*(1.-smoothstep(1.-min(.9,2.5/(height*kind.y)),1.,r))*kind.x);
      }`,
      pages.uniforms,
      { transparent: true },
    );
    let churned = false;
    return ({ prev, next, pass, target, first }) => {
      const { q } = pass;
      if (!churned) {
        churn(foam);
        wrinkle(ripples);
        churned = true;
      }
      pages.update(prev, next);
      pulse.listen(pass, first);
      const { y: ay } = kit.u.aspect.value;
      const flood = smooth(0, 0.21, q),
        dive = smooth(0.7, 0.92, q);
      sea.ahead.value = mix(-1.12 * ay, -0.04, flood) + 0.12 * smooth(0.4, 0.6, q);
      sea.lifted.value = 0.34 * ay * flood;
      sea.rise.value = smooth(0.29, 0.48, q);
      sea.yaw.value = 0.5 * smooth(0.3, 0.5, q) * (1 - smooth(0.62, 0.82, q));
      sea.eye.value.set(
        -0.75 * pass.hand * smooth(0.36, 0.52, q) * (1 - smooth(0.62, 0.82, q)),
        mix(0.8, 1.15, smooth(0.5, 0.8, q)),
        focal + 1.5 * smooth(0.22, 0.48, q) - 2.4 * smooth(0.54, 0.92, q),
      );
      sea.dive.value = dive;
      if (dive < 1) {
        const solid = deep.open(next);
        lens.uniforms.scene.value = solid.texture;
        renderer.autoClear = true;
        behind(solid);
        renderer.autoClear = false;
        water(solid);
        if (q > 0.43) spray(solid);
      }
      renderer.autoClear = true;
      lens(target);
      renderer.autoClear = false;
      if (q > 0.8) clinging(target);
    };
  },
};
