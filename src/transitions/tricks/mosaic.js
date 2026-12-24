import { clamp, mix, smooth } from '../../random.js';
import { album, albumGLSL, albumSize, beats, beatsGLSL } from './parts.js';

// Pull back from the old picture: somebody holds it up. It is one card in a
// grandstand full of people in bobble hats, and every card is a crop of the same
// scene. A wave runs through the stand and all the cards turn over to the next
// scene, all but one. Its owner looks up, sees the whole stand looking back, and
// turns it in a hurry. They cheer and hold the cards over their heads, edge to
// edge. We go on pulling back, and the cards are the next picture.
const across = 36;
const seconds = 7.8;
// When the wave passes the late card, and when that one turns, in seconds.
const wave = 2.5,
  late = 4.25;
const glide = (x) => x * x * x * (x * (6 * x - 15) + 10);

export const mosaic = {
  name: 'mosaic',
  proxy: 'honeycomb',
  seconds,
  // Cards need colors to choose from, and the next picture large clear shapes.
  suits: (a, b) => 0.62 + 0.14 * a[2] + 0.12 * b[3] + 0.08 * Math.abs(a[4] - b[4]),
  make(kit) {
    const { T } = kit;
    const pages = album(kit);
    const pulse = beats();
    const table = { type: T.FloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter };
    const fronts = kit.buffer(across, across, table),
      backs = kit.buffer(across, across, table);
    const spot = kit.buffer(1, 1, table);
    const shared = `${albumGLSL}
      const float grid=${across}.;
      // How far the tones of a crop can be stretched around the tone of its place.
      float reach(float from,float to){return min(min(to/(from+.02),(1.04-to)/(1.02-from)),1.5);}
      vec2 cropped(vec2 f,vec4 crop){
        vec2 p=(f*2.-1.)*aspect;
        if(crop.w>.5)p.x=-p.x;
        return crop.xy+.5*p*crop.z/aspect;
      }`;
    // The old picture stands not far from the middle, on something that will
    // stand out in the next picture.
    const find = kit.pass(
      `${shared}
      void main(){
        float best=-1e9;vec2 found=vec2(18.);
        for(int i=0;i<81;i++){
          vec2 c=vec2(14.+float(i%9),13.+float(i/9));
          vec2 at=(c+.5)/grid,off=at-.5;
          vec3 d=willSoft(at,4.6)-willSoft(at,7.);
          float worth=sqrt(dot(d,d))-1.1*dot(off,off)+.02*hash21(c+salt);
          if(worth>best){best=worth;found=c;}
        }
        gl_FragColor=vec4(found,0.,1.);
      }`,
      pages.uniforms,
    );
    // For every place try many crops and keep the one that looks most like it,
    // but rather one with something in it than an empty one.
    const kind = { value: 0 };
    const choose = kit.pass(
      `${shared}
      uniform highp sampler2D spot;
      uniform float kind;
      vec3 pick(vec2 uv,float lod){return kind>.5?willSoft(uv,lod):wasSoft(uv,lod);}
      void main(){
        vec2 cell=floor(gl_FragCoord.xy),home=floor(texelFetch(spot,ivec2(0),0).xy+.5);
        if(kind<.5&&length(cell-home)<.5){gl_FragColor=vec4(.5,.5,1.,0.);return;}
        vec3 want[9];vec3 tone=vec3(0.);
        for(int j=0;j<9;j++){
          vec2 f=(vec2(float(j%3),float(j/3))+.5)/3.;
          want[j]=pick((cell+f)/grid,2.4);tone+=want[j]/9.;
        }
        float best=1e9;vec4 kept=vec4(.5,.5,1.,0.);
        for(int i=0;i<64;i++){
          float n=float(i);
          vec2 seed=cell+vec2(n*3.7,n*1.9)+salt;
          float size=i%6==0?.97:mix(.24,.85,hash21(seed+7.));
          float half_=.5*size;
          vec2 at=mix(vec2(half_),vec2(1.-half_),vec2(hash21(seed+11.),hash21(seed+17.)));
          vec4 crop=vec4(at,size,step(.5,hash21(seed+3.)));
          float lod=log2(${albumSize}.*size/3.);
          vec3 own[9];vec3 mean=vec3(0.);
          for(int j=0;j<9;j++){
            own[j]=pick(cropped((vec2(float(j%3),float(j/3))+.5)/3.,crop),lod);mean+=own[j]/9.;
          }
          float k=reach(luma(mean),luma(tone)),life=0.;
          vec3 off=mean-tone;
          float cost=.9*dot(off,off);
          for(int j=0;j<9;j++){
            vec3 d=own[j]-mean,e=d*k-(want[j]-tone);
            cost+=.45*dot(e,e);life+=dot(d,d);
          }
          cost+=.5/(1.+50.*life);
          cost*=1.+.6*hash21(seed+31.);
          if(cost<best){best=cost;kept=crop;}
        }
        gl_FragColor=kept;
      }`,
      { ...pages.uniforms, spot: { value: spot.texture }, kind },
    );
    const own = {
      ...pages.uniforms,
      ...pulse.uniforms,
      fronts: { value: fronts.texture },
      backs: { value: backs.texture },
      spot: { value: spot.texture },
      size: { value: 1 / across },
      bank: { value: 0 },
      open: { value: 0 },
      now: { value: 0 },
      lift: { value: 0 },
      whole: { value: 0 },
      afar: { value: 0 },
    };
    const draw = kit.pass(
      `${shared}${beatsGLSL}
      uniform highp sampler2D fronts,backs,spot;
      uniform float size,bank;       // the share of the stand that we see, and its slant
      uniform float open,now;        // 1 once there are people, the time in seconds
      uniform float lift;           // 1 when the cards are held up edge to edge
      uniform float whole,afar;      // 1 when the cards are one picture, 1 when we are far away
      vec2 home,shape,center;
      float px;
      float cover(float d){return 1.-smoothstep(-px,px,d);}
      float pill(vec2 p,vec2 a,vec2 b,float r){vec2 e=p-a,l=b-a;return length(e-l*sat(dot(e,l)/dot(l,l)))-r;}
      vec3 wool(float h){
        vec3 c=vec3(.72,.09,.11);
        if(h>.2)c=vec3(.88,.82,.7);
        if(h>.36)c=vec3(.06,.33,.27);
        if(h>.52)c=vec3(.86,.55,.12);
        if(h>.68)c=vec3(.12,.3,.55);
        if(h>.84)c=vec3(.55,.2,.42);
        return c;
      }
      // Rows of little stitches. They melt into an even cloth when they are small.
      float stitch(vec2 p){
        p*=17.;
        float v=abs(fract(p.x)-.5);
        float s=.5+.5*cos(tau*(p.y-1.1*v));
        return mix(1.,.62+.5*s*(1.-1.1*v),ramp(.055,.02,px));
      }
      // A head in a hat and a scarf. n is in half heights of a place, from the
      // middle of the face; mood 1 is a smile, 0 a straight face, -1 a shock.
      void head(vec2 n,float h1,float h2,float h3,vec2 gaze,float wide,float mood,vec3 lamp,inout vec3 c){
        n=rot(.16*(h2-.5))*n;
        if(abs(n.x)>.62||n.y>1.||n.y<-.75)return;
        vec3 hat=wool(h1)*lamp,trim=wool(fract(h1+.37+.3*h3))*lamp;
        float shade=.7+.36*sat(.6-.9*n.x*hand+.8*n.y);
        vec3 skin=mix(vec3(.98,.75,.6),vec3(.46,.27,.18),sq(h3))*min(lamp,1.08);
        // The scarf goes round behind the chin.
        vec2 k=n-vec2(0.,-.37);
        float wrap=length(max(abs(k+vec2(0.,.12*sq(k.x/.4)))-vec2(.27,.045),0.))-.1;
        c=mix(c,trim*stitch(k+.3*vec2(k.y,0.))*shade*(1.-.35*ramp(.02,.0,abs(k.y+.25*k.x))),cover(wrap));
        float face=length(n*vec2(1.,.92))-.35;
        vec3 f=skin*shade;
        f=mix(f,f*vec3(1.05,.6,.58),(.6+.4*wide)*(gauss(length(n-vec2(.2,-.1))*10.)+gauss(length(n-vec2(-.2,-.1))*10.)));
        for(int i=0;i<2;i++){
          float side=i==0?-1.:1.;
          vec2 e=n-vec2(.125*side,.015);
          float open_=1.-.9*ramp(.965,.985,sin(now*1.3+40.*h2))*step(.5,mood);
          float white=length(e/vec2(1.,max(open_,.1)))-(.084+.022*wide);
          f*=1.-.35*cover(white-.018);
          f=mix(f,vec3(.97,.96,.93)*min(lamp,1.),cover(white));
          vec2 o=e-gaze*.036;
          f=mix(f,vec3(.03,.025,.04),cover(max(length(o)-.05+.012*wide,white)));
          f+=cover(length(o-vec2(-.018,.02))-.014)*step(.5,open_);
          // Brows: down in the middle for a stern look, up in a fright.
          vec2 w=e-vec2(0.,.105+.035*wide);
          float stern=(1.-abs(mood))*.3;
          f=mix(f,skin*.28,cover(pill(w,vec2(-.055,.055*side*-stern*2.-.01*side),vec2(.055,.055*side*stern*2.+.01*side),.013))*.85*(1.-.6*step(.5,mood)));
        }
        f=mix(f,skin*vec3(1.1,.72,.66),cover(length((n-vec2(0.,-.075))/vec2(1.,.8))-.042)*.9);
        // The mouth.
        vec2 y=n-vec2(0.,-.185);
        float smile=max(abs(length(y-vec2(0.,.1))-.13)-.013,y.y+.005);
        float line=pill(y,vec2(-.055,0.),vec2(.055,0.),.012);
        float gasp=length(y*vec2(1.15,.9))-.042;
        float mouth=mood>.5?smile:mood>-.5?line:gasp;
        f=mix(f,vec3(.3,.05,.06),cover(mouth)*.9);
        c=mix(c,f,cover(face));
        // The hat: a dome with a ribbed brim and a bobble.
        vec2 g=n-vec2(0.,.12);
        float dome=max(length(g/vec2(.4,.47))-1.,-g.y*2.);
        float band=step(.5,fract(g.y*5.5+.2))*step(.45,h2);
        vec3 knitted=mix(hat,trim,band)*stitch(vec2(asin(clamp(g.x/.42,-1.,1.))*.42,g.y))*shade*(1.-.4*sq(g.x/.42));
        c=mix(c,knitted,cover(dome*.4));
        float brim=length(max(abs(g-vec2(0.,.055+.05*sq(g.x/.4)))-vec2(.35,.03),0.))-.055;
        float rib=mix(1.,.7+.4*abs(sin(g.x*55.)),ramp(.05,.02,px));
        c=mix(c,trim*rib*shade*(1.-.3*sq(g.x/.42)),cover(brim));
        vec2 q2=g-vec2(.02,.53);
        float fuzz=.028*sin(atan(q2.y,q2.x)*17.)*ramp(.06,.02,px);
        c=mix(c,mix(trim,vec3(.95)*lamp,.35)*(.65+.5*sat(.5+2.6*(q2.y-q2.x*hand)))*mix(1.,.72+.5*noise(g*60.),ramp(.03,.012,px)),cover(length(q2)-.125-fuzz));
      }
      vec3 coated(vec2 b,float h,vec3 lamp){
        // A quilted coat, with the light of the masts on its shoulders.
        float quilt=.84+.16*abs(sin(b.y*11.+.6*b.x*b.x));
        vec3 dye=mix(wool(h),vec3(luma(wool(h))),.15);
        return dye*lamp*(.5+.5*ramp(-1.1,.0,b.y))*(1.-.5*sq(b.x/.85))*quilt*(1.-.5*cover(abs(b.x)-.012));
      }
      float beating(float r){
        float hop=0.;
        for(int i=0;i<3;i++)hop+=.1*ramp(0.,.2,beats[i])*exp(-2.6*beats[i])*gauss((r-2.6*beats[i])*3.2);
        // They cheer when the last card has turned.
        float cheer=now-${late.toFixed(2)}-.45-.16*r;
        return hop+.2*step(0.,cheer)*exp(-2.2*cheer)*abs(sin(9.*cheer));
      }
      vec3 lights(vec2 cell){
        // The masts are white. From afar only the picture counts.
        return mix(vec3(1.42,1.36,1.24),.6+1.2*willSoft((cell+.5)/grid,4.6),min(1.,.2+.6*afar));
      }
      // Between two cards there is always one more, without a card.
      void bystander(vec2 cell,vec2 p,inout vec3 c){
        float side=p.x>0.?1.:0.;
        vec2 id=vec2(cell.x+side,cell.y);
        p.x-=(2.*side-1.)*shape.x;
        if(cell.y<0.||cell.y>grid-1.)return;
        float h1=hash21(id*1.7+salt+3.),h2=hash21(id+salt+77.),h3=hash21(id+salt+91.);
        vec2 away=id-.5-home;
        float r=length((away/size/grid)*aspect*2.);
        p.y-=.8*beating(r)+.03*sin(now*(1.5+h2)+9.*h1);
        p/=.88;
        vec3 lamp=lights(cell)*.86;
        vec2 b=p-vec2(0.,.05);
        c=mix(c,coated(b,h2,lamp),cover(length(max(vec2(abs(b.x)-.36,b.y+.3),0.))-.32));
        float stare=(1.-smoothstep(3.,5.,length(away)))*ramp(3.,3.3,now+.3*h2)*(1.-ramp(4.75,5.1,now+.3*h2));
        vec2 gaze=mix(vec2(sin(now*.8+20.*h1),.1)*.7,-away/max(length(away),.1),stare);
        head(p-vec2(.06*(h3-.5),.27),h1,h2,h3,gaze,0.,1.-stare,lamp,c);
      }
      // One of them, over what is already there. p is in half heights of a place.
      void person(vec2 cell,vec2 p,inout vec3 c){
        if(cell.x<0.||cell.y<0.||cell.x>grid-1.||cell.y>grid-1.)return;
        vec2 away=cell-home;
        bool him=dot(away,away)<.25;
        float h1=hash21(cell+salt),h2=hash21(cell+salt+31.),h3=hash21(cell+salt+57.);
        // The wave comes from the side. Everybody rises, and turns the card.
        float mine=him?${late.toFixed(2)}:${wave.toFixed(2)}+.1*(away.x*hand+.3*away.y)+.12*(h1-.5);
        float w=sat((now-mine)/(him?.42:.6)),turned=pi*smoothstep(0.,1.,w);
        vec2 mid=(away/size/grid)*aspect*2.;
        // The cards go up from the middle of the stand outward.
        float held=open*(1.-ramp(0.,1.,1.7*lift-.5*sat(.8*length(mid))-.2*h2));
        float hop=sin(pi*w)*(him?.3:.2)+beating(length(mid));
        // Those around the late one turn to him.
        float near=1.-smoothstep(3.,5.,length(away));
        float stare=him?0.:near*ramp(3.,3.3,now+.3*h2)*(1.-ramp(4.75,5.1,now+.3*h2));
        vec2 gaze=vec2(sin(now*.8+20.*h1),.2)*.6;
        gaze=mix(gaze,-away/max(length(away),.1),stare);
        float wide=0.,mood=1.-stare,lower=0.;
        if(him){
          // He looks one way, the other way, at his card, and is mortified.
          gaze=vec2(mix(mix(-1.,1.,ramp(3.42,3.5,now)),0.,ramp(3.86,3.94,now)),mix(.1,-1.,ramp(3.86,3.94,now)));
          wide=ramp(3.2,3.3,now)*(1.-ramp(4.8,5.,now));
          mood=wide>.5?-1.:1.;
          lower=.1*wide;
        }
        p.y-=hop*held;
        // The card is held before the chest, and later over the head.
        vec2 half_=shape*mix(1.,.7,held);
        float low=-.28*shape.y*held-lower*held,brow=low+half_.y;
        float seat=brow+mix(-1.25,0.,held)+lower;
        vec3 lamp=lights(cell);
        vec2 b=p-vec2(0.,seat+.17);
        c=mix(c,coated(b,h2,lamp),cover(length(max(vec2(abs(b.x)-.42,b.y+.36),0.))-.38));
        head(p-vec2(.07*(h3-.5),seat+.3+.03*stare+.02*sin(now*(1.5+h2)+9.*h1)),h1,h2,h3,gaze,wide,mood,lamp,c);
        float ch=cos(turned),sh=sin(turned);
        vec2 v=p-vec2(0.,low);
        // Where the two edges of the card are on the screen.
        vec2 ends=.02+half_.x*abs(ch)*3.6/(3.6-vec2(-1.,1.)*sign(ch)*half_.x*sh);
        float grip=ramp(.5,.9,abs(ch))*ramp(.3,.6,held);
        vec3 trim=wool(fract(h1+.37+.3*h3))*lamp;
        for(int i=0;i<2;i++){
          float side=i==0?-1.:1.;
          float span=i==0?ends.x:ends.y;
          vec2 m=vec2(v.x*side-span,v.y);
          // The sleeve, from the shoulder round the edge of the card.
          vec2 hand_=vec2(span+.03,low-.05),elbow=vec2(max(.72,span+.09),seat-.36);
          vec2 o=vec2(p.x*side,p.y);
          float arm=min(pill(o,vec2(.6,seat-.06),elbow,.17),pill(o,elbow,hand_,.15));
          c=mix(c,mix(wool(h2),vec3(luma(wool(h2))),.15)*lamp*(.4+.6*sat(.1-arm*6.))*(.88+.12*sin((o.x+o.y)*30.)),cover(arm)*ramp(.05,.2,held));
          vec3 glove=trim*stitch(m)*(.8+.7*sat(m.y+.35));
          c=mix(c,glove,cover(pill(m,vec2(.03,-.08),vec2(.03,.08),.12))*ramp(.05,.2,held));
        }
        float bend=3.6*ch+v.x*sh,u=abs(bend)<.05?9.:v.x*3.6/bend;
        vec2 at=vec2(u,v.y*(3.6-u*sh)/3.6);
        vec2 e=half_-abs(at);
        float edge=min(e.x*max(abs(ch),.06),e.y);
        c*=1.-.45*exp(-max(-edge,0.)*11.)*held;
        // Edge to edge there is no line between two of them.
        float on=smoothstep(-px,px,edge+2.*px*(1.-ramp(0.,.06,held)));
        if(on>0.){
          bool fresh=turned>.5*pi;
          if(fresh)at.x=-at.x;
          vec4 crop=fresh?texelFetch(backs,ivec2(cell),0):texelFetch(fronts,ivec2(cell),0);
          vec2 f=.5+.5*at/half_,uv=cropped(f,crop);
          float tile=height*aspect.x/(grid*size);
          float lod=log2(${albumSize}.*crop.z/tile);
          float broad=log2(${albumSize}.*crop.z)-.6;
          vec2 spot_=(cell+.5)/grid;
          vec3 ink=fresh?willAt(uv,lod):wasAt(uv,lod);
          vec3 mean=fresh?willSoft(crop.xy,broad):wasSoft(crop.xy,broad);
          vec3 goal=fresh?willSoft(spot_,4.8):wasSoft(spot_,4.8);
          // Near by the cards are pictures. From afar each is one color of the
          // great one, and then its own small piece of it.
          float tuned=him&&!fresh?0.:mix(.16,1.,afar),sharp=ramp(.35,1.,afar);
          vec3 piece=fresh?mix(goal,willAt((cell+f)/grid,3.*(1.-sharp)),sharp):goal;
          ink=mix(ink,piece+(ink-mean)*reach(luma(mean),luma(goal))*mix(1.,.17,ramp(0.,.75,afar)),tuned);
          float lit=1.-.3*sh+.4*sh*gauss(at.x-.8*cos(turned*1.5));
          ink*=mix(1.,lit*(1.+.07*(at.y/half_.y)),held);
          // A white margin, as on a print.
          float rim=.05*held;
          ink=mix(ink,(.45+.55*sqrt(max(goal,0.)))*vec3(.98,.95,.89)*lit,(1.-smoothstep(rim-px,rim+px,edge/max(abs(ch),.06)))*ramp(.002,.02,rim));
          c=mix(c,ink,on);
        }
        for(int i=0;i<2;i++){
          float side=i==0?-1.:1.;
          float span=i==0?ends.x:ends.y;
          vec2 m=vec2(v.x*side-span,v.y);
          float thumb=pill(m,vec2(.04,.0),vec2(-.13,.09),.062);
          c*=1.-.35*exp(-max(thumb,0.)*22.)*grip*step(-.25,m.y)*(1.-smoothstep(.1,.3,abs(m.x)));
          c=mix(c,trim*stitch(m)*(.85+2.*sat(m.y+.02)),cover(thumb)*grip);
        }
      }
      void main(){
        shape=aspect/min(aspect.x,aspect.y);
        home=floor(texelFetch(spot,ivec2(0),0).xy+.5);center=home/(grid-1.);
        // One unbroken zoom about the point that never moves.
        vec2 off=(st-center)*aspect*2.;
        vec2 at=center+rot(bank)*off*size*.5/aspect;
        vec2 g=at*grid,cell=clamp(floor(g),0.,grid-1.),p=((g-cell)*2.-1.)*shape;
        px=1.4*grid*size/height;
        // The stand itself: steps, in the light of the masts.
        vec3 air=mix(wasSoft(vec2(.5),8.),willSoft(at,5.),ramp(${wave.toFixed(2)}-.5,${wave.toFixed(2)}+.8,now));
        vec3 c=(vec3(.17,.2,.3)+air*.34)*(.55+.45*ramp(-shape.y,shape.y,p.y));
        c*=1.+.5*ramp(.1,.0,abs(p.y+.5*shape.y));
        // Those in front hide those behind, one row above.
        vec2 front=cell-vec2(0.,1.),down=p+vec2(0.,2.*shape.y);
        if(lift<1.)bystander(cell,p,c);
        person(cell,p,c);
        if(lift<1.&&down.y<1.8)bystander(front,down,c);
        person(front,down,c);
        // The follow spot finds the late one.
        float found=ramp(3.05,3.3,now)*(1.-ramp(4.6,5.1,now));
        vec2 to=(g-home-.5)*2.*shape-vec2(0.,.1);
        c*=1.+found*(.06-.26*ramp(-.08,.35,length(to*vec2(.66,.8))-1.05));
        c=mix(c,will(at),whole*whole);
        gl_FragColor=vec4(land(c),1.);
      }`,
      own,
    );
    return ({ prev, next, pass, target, first }) => {
      const { q } = pass;
      pages.update(prev, next);
      pulse.listen(pass, first);
      // Choose once. The cards then keep their crops while the scenes move on.
      if (first) {
        find(spot);
        kind.value = 0;
        choose(fronts);
        kind.value = 1;
        choose(backs);
      }
      const during = (from, to) => glide(clamp((q - from) / (to - from)));
      // How many cards stand side by side in the frame.
      const [few, more] = [2.55, 3.3].map(Math.log);
      const seen =
        few * during(0, 0.27) +
        (more - few) * smooth(0.25, 0.6, q) +
        (Math.log(across) - more) * during(0.57, 0.93);
      own.size.value = q >= 0.93 ? 1 : Math.exp(seen) / across;
      own.bank.value = pass.hand * 0.07 * smooth(0.02, 0.3, q) * (1 - smooth(0.55, 0.85, q));

      own.now.value = q * seconds;
      own.whole.value = smooth(0.82, 0.96, q);
      own.afar.value = smooth(mix(more, Math.log(across), 0.25), mix(more, Math.log(across), 0.94), seen);
      own.open.value = smooth(0.004, 0.13, q);
      own.lift.value = clamp((q - 0.63) / 0.13);
      draw(target);
    };
  },
};
