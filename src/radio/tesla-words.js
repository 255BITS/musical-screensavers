// The title is burnt into the boards beside the window. A spark leaps from the
// right coil and walks the strokes, leaving charred wood that goes on smouldering
// in its own cracks, with fine burnt branches creeping into the grain. When the
// song is over the embers die and the char flakes away.
import * as T from 'three';
import { uniform } from '../world.js';
import { sheet } from './stage.js';
import { stroke, glow, glowing, brightest } from './tesla-great.js';
import { inscribe, readable, wordsGLSL } from './words.js';

// The bare wall between the window and the belt of the big wheel.
const left = 2.8,
  right = 7.05,
  middle = 3.45,
  back = -6.6;

export const charGLSL = /* glsl */ `
  ${wordsGLSL}
  uniform vec4 writeAt; // left end, baseline of the middle, one em
  // The wood of the wall at q, lit by glow, with what has been burnt into it.
  vec3 burnt_(vec3 wood,vec2 q,vec3 glow){
    vec3 c=wood*glow*1.5;
    vec2 p=(q-writeAt.xy)/writeAt.z+vec2(0.,.32);
    float aa=fwidth(p.y);
    if(wordsTake.z<=0.||p.x<-.4||p.x>wordsBox.x+.4||abs(p.y-.32)>.5*wordsBox.y+.4)return c;
    // Fire runs along the grain: the edges are ragged, more up and down than across.
    vec2 torn=vec2(noise(q*vec2(29.,11.))-.5,noise(q*vec2(17.,23.)+5.)-.5);
    Words k=words(p+torn*vec2(.05,.09));
    float W=wordsTake.x*1.03,gone=wordsTake.y;
    float on=smoothstep(0.,.02,W-k.s)*wordsTake.z;
    // Cooling, it lets go in flakes.
    float stays=smoothstep(gone-.08,gone+.08,.12+.76*noise(q*9.+7.));
    float d=k.d+.022;
    float near=sq(smoothstep(-.25,.02,d))*on*stays;
    // What burns lights the wood round it, so the grain shows.
    c+=wood*vec3(3.4,1.35,.42)*near*.9*(1.-gone);
    float scorch=smoothstep(-.17,-.04,d)*on*stays;
    c=mix(c,vec3(.014,.006,.003),scorch*.92);
    // The stroke itself: char cracked like a fire that has sunk low.
    // Black fissures between cells of live coal, each cell breathing on its own.
    vec2 r=q*vec2(17.,13.)+.9*vec2(noise(q*23.),noise(q*19.+4.));
    float crack=abs(noise(r)-.5),open_=smoothstep(.02,.16,crack);
    float breathe=noise(q*7.+vec2(.2*clock,-.8*clock));
    float heat=.18+1.05*breathe+.3*punch.x-gone*1.3;
    // The rim of the groove glows hardest, where the air gets in.
    heat+=.3*(1.-smoothstep(0.,.055,d));
    vec3 ember_=mix(vec3(.42,.035,.004),vec3(1.3,.37,.025),sat(heat));
    ember_=mix(ember_,vec3(1.55,.86,.27),sat((heat-.9)*1.8));
    ember_=mix(vec3(.05,.01,.004),ember_,.18+.82*open_);
    ember_=mix(ember_,vec3(.16,.14,.12),sat(gone*1.8-.5));
    // The spark has only just left: white.
    float hot=exp(-30.*max(0.,W-k.s))*step(k.s,W)*(1.-smoothstep(.93,1.,wordsTake.x));
    ember_=mix(ember_,vec3(2.2,2.,1.7),hot);
    return mix(c,ember_,sat((d+.006)/max(aa,.001)+.5)*on*stays);
  }
`;

export function writing(w, busy) {
  const u = w.uniforms;
  u.writeAt = uniform(new T.Vector4(left, middle, 0.4, 0));
  const from = new T.Vector3(),
    to = new T.Vector3(),
    up = new T.Vector3();
  const words = inscribe(w, 'tesla', {
    rows: 2,
    seen() {
      // A cat as large as the room stands before the wall.
      if (busy()) return 0;
      const { x, y, z: em } = u.writeAt.value;
      from.set(x, y, back);
      to.set(x + words.box.x * em, y, back);
      return readable(w.camera, from, to, up.set(0, em, 0));
    },
  });
  w.updates.push(() => {
    const wide = Math.max(1, words.box.x);
    const em = Math.min(wide < 8 ? 0.56 : 0.46, (right - left) / wide);
    u.writeAt.value.set((left + right - wide * em) / 2, middle, em, 0);
  });
  arc(w);
  trees(w);
}

// The spark that writes: from the ball of the coil to where the letter is being
// burnt, and two short forks that bite beside it.
function arc(w) {
  const links = 26,
    forks = 3,
    short = 5;
  const mesh = sheet(
    w,
    links + forks * short,
    1,
    1,
    /* glsl */ `
    float W=wordsTake.x*1.03;
    vec4 home=wordsHome(int(sat(W)*2047.));
    vec3 tip=vec3(writeAt.xy+(home.xy-vec2(0.,.32))*writeAt.z,${(back + 0.04).toFixed(2)});
    vec3 ball=vec3(stage_.x,.34,.3),a,b;
    float tick=floor(clock*11.);
    core_=.011;warm_=0.;
    float live=smoothstep(0.,.04,wordsTake.x)*(1.-smoothstep(.96,1.,wordsTake.x))*wordsTake.z;
    if(idx<${links}){
      for(int e=0;e<2;e++){
        float t=float(idx+e)/${links}.;
        vec3 p_=mix(ball,tip,t);
        p_.y+=.9*sin(pi*t)*(.5+.5*t);
        vec2 off=vec2(noise(vec2(t*9.,tick*.7)),noise(vec2(t*11.+4.,tick*.9)))-.5;
        off+=.4*(vec2(noise(vec2(t*31.,tick*1.3)),noise(vec2(t*37.+8.,tick*1.1)))-.5);
        p_.xy+=off*.85*sin(pi*t);
        if(e==0)a=p_;else b=p_;
      }
      alpha=live*(.75+.4*punch.x);
    }else{
      int k=(idx-${links})/${short},j=(idx-${links})%${short};
      float f=float(k),way=tau*hash21(vec2(f,tick));
      a=tip;b=tip;
      for(int i=0;i<=j;i++){
        way+=1.6*(hash21(vec2(tick+float(i)*2.3,f*5.))-.5);
        a=b;
        b+=vec3(cos(way),sin(way),0.)*(.05+.07*hash21(vec2(f*3.,tick)));
      }
      core_=.008*(1.-.12*float(j));
      alpha=live*(1.-float(j)/${short}.);
    }
    lay(a,b,.13,uv,p);
    if(live<=0.)p=vec3(0.,0.,99.);
  `,
    {
      code: stroke + wordsGLSL + 'uniform vec4 writeAt,stage_;',
      fragmentCode: glowing,
      fragment: glow,
      order: 5,
      material: brightest,
    },
  );
  mesh.frustumCulled = false;
}

// Where the current got into the wood it ran on in the shape of lightning:
// fans at both ends of the line, small trees above and below the letters.
function trees(w) {
  const count = 34,
    trunk = 9,
    twig = 5,
    links = trunk + 3 * twig;
  const mesh = sheet(
    w,
    count * links,
    1,
    1,
    /* glsl */ `
    int k=idx/${links},j=idx%${links};
    float f=float(k),W=wordsTake.x*1.03,em=writeAt.z;
    bool first=k<5,last=k>=5&&k<10;
    vec4 home=wordsHome(first?0:last?2047:int(fract(f*.618)*2047.));
    float h=hash21(vec2(f,7.));
    float two=step(1.5,wordsBox.z),mid=.3;
    float way;
    vec2 from=home.xy;
    if(first){from=vec2(0.,.3+.5*(h-.5));way=pi+(f-2.)*.55+.3*(h-.5);}
    else if(last){from=vec2(wordsBox.x,.3+.5*(h-.5));way=(f-7.)*.55+.3*(h-.5);}
    else{
      float up_=mod(f,2.)<1.?1.:-1.;
      from.y=mid+up_*(.36+.53*two);
      way=up_*pi*.5+(h-.5)*1.5;
    }
    float len=(first||last?.2:.09)*(.6+.8*hash21(vec2(f,3.)));
    // The last trees still have time to grow out.
    float born=min(home.z,.84),grow=sat((W-born)*7.)*float(${trunk});
    int side=j<${trunk}?-1:(j-${trunk})/${twig},step_=j<${trunk}?j:(j-${trunk})%${twig};
    vec2 a=from,b=from;
    float angle=way,along=0.;
    int stem=side<0?step_+1:2+side*2+int(hash21(vec2(f,float(side)))*2.);
    for(int i=0;i<stem;i++){
      angle=mix(angle+1.3*(hash21(vec2(f*13.+float(i),5.))-.5),way,.3);
      a=b;
      b+=vec2(cos(angle),sin(angle))*len;
      along+=1.;
    }
    if(side>=0){
      angle+=(mod(float(side)+f,2.)<1.?1.:-1.)*(.75+.5*hash21(vec2(float(side),f)));
      for(int i=0;i<=step_;i++){
        angle+=1.5*(hash21(vec2(f*7.+float(i),float(side)*9.))-.5);
        a=b;
        b+=vec2(cos(angle),sin(angle))*len*.62;
        along+=1.;
      }
    }
    float tip=sat(along/float(${trunk + 1}));
    float wide=(first||last?.062:.046)*(1.-.75*tip)*(side<0?1.:.7);
    vec2 d=b-a,n=vec2(-d.y,d.x)/max(length(d),1e-4);
    vec2 at_=mix(a-d*.12,b+d*.12,uv.x)+n*(uv.y-.5)*wide*3.;
    p=vec3(writeAt.xy+(at_-vec2(0.,.32))*em,${(back + 0.02).toFixed(2)});
    st=vec2(uv.y*3.-1.5,tip);
    seed_=vec2(f,along);
    float room=step(f,10.+${count - 10}.*sat(wordsBox.x/15.));
    alpha=room*sat(grow-along+1.)*wordsTake.z*(1.-smoothstep(.2,.85,wordsTake.y+.3*tip));
    if(alpha<=0.)p=vec3(0.,0.,99.);
  `,
    {
      code: wordsGLSL + 'uniform vec4 writeAt;varying vec2 seed_;',
      fragmentCode: 'varying vec2 seed_;',
      order: 2,
      material: {
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        blending: T.CustomBlending,
        blendSrc: T.OneFactor,
        blendDst: T.OneMinusSrcAlphaFactor,
      },
      fragment: /* glsl */ `
    float x=abs(st.x),core=1.-smoothstep(.25,.6,x),char_=1.-smoothstep(.5,1.4,x);
    float live=(1.-.8*st.y)*(.35+.95*noise(vec2(seed_.y*.7-1.6*clock,seed_.x*3.)));
    vec3 c=mix(vec3(.3,.02,.003),vec3(1.15,.36,.03),sat(live))*core*(.25+.75*live);
    gl_FragColor=vec4(c*alpha,max(core,.8*char_)*alpha*.9);
  `,
    },
  );
  mesh.frustumCulled = false;
}
