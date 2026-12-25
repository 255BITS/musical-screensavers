import * as T from 'three';
import { mix, smooth } from '../random.js';
import { uniform } from '../world.js';
import { sheet, additive } from './stage.js';
import { landGLSL } from './polar-land.js';
import { chains, furGLSL, links } from './polar-fox.js';
import { curtainWords } from './polar-words.js';

export const strokes = 640;
const hairs = { small: 11000, big: 20000 };

const coat = /* glsl */ `
// c: 1 on the back, -1 under the belly.
vec3 fur(int chain,float u,float c,float h){
  // Black, with ash in the long hairs.
  vec3 red=mix(vec3(.012,.012,.018),vec3(.085,.085,.105),h*h),snow=vec3(.13,.125,.13)*(.5+.7*h),soot=vec3(.008,.007,.01);
  if(chain==1){
    vec3 o=mix(red,red*.42,.5*bell((u-.45)*3.)*(.4+h));
    return mix(o,snow*1.1,smoothstep(.7,.79,u+.05*(h-.5)));
  }
  if(chain>1)return mix(red*.9,soot,smoothstep(.36,.56,u+.08*(h-.5)));
  float line=mix(-.5,-.28,smoothstep(.3,.5,u));
  line=mix(line,.02,smoothstep(.66,.74,u));
  line=mix(line,.42,smoothstep(.8,.9,u));
  vec3 o=mix(snow,red,smoothstep(line-.14,line+.14,c+.12*(h-.5)));
  return mix(o,red*.6,.5*smoothstep(.55,1.,c)*smoothstep(.7,.3,u));
}
// Pale where a fox is pale, dark where it is dark.
float mark(vec3 c){return .3+7.*dot(c,vec3(.2,.5,.3));}
vec3 shine(vec3 c,vec3 n,vec3 p){
  vec3 v=normalize(cameraPosition-p);
  float rim=pow(1.-sat(dot(n,v)),2.6);
  vec3 o=c*(mix(vec3(.13,.15,.24),vec3(.34,.38,.5),.5+.5*n.y)+vec3(.95,.9,.86)*sq(sat(.3+.75*dot(n,normalize(vec3(-.35,.62,.7)))))*.72);
  o+=(c*.7+.12)*sheen.rgb*sheen.w*(.8*sat(n.y)+1.6*rim);
  vec3 l=brush.xyz-p;
  o+=(c+.06)*aurora(.12)*brush.w*sat(.3+dot(n,normalize(l)))/(.22+3.2*dot(l,l));
  return o+rim*vec3(.05,.075,.13);
}
// The one in the sky is made of the same light as the curtains.
vec3 spirit(vec3 p,vec3 n,float h){
  vec3 v=normalize(cameraPosition-p);
  float rim=pow(1.-abs(dot(n,v)),1.7);
  float ray=noise(vec2(p.x*7.+.4*p.y,.5*swift))*.6+.5*noise(vec2(p.x*23.-p.y,.8*swift+7.));
  float up=sat((p.y-foxInfo[1].y)/(foxInfo[1].x*.85));
  vec3 c=aurora(.02+.72*up*up+.2*(h-.5)+.1*(ray-.5));
  return c*(.24+.6*ray*ray+1.*rim*(.5+ray)+.3*sat(n.y))*(1.+.5*mass.y);
}
`;

export function foxes(w) {
  const u = w.uniforms;
  const cells = new Float32Array(links * 4 * chains * 4),
    picture = new T.DataTexture(cells, links, chains * 4, T.RGBAFormat, T.FloatType);
  u.foxes = uniform(picture);
  // Size, ground, ear, presence.
  u.foxInfo = uniform([new T.Vector4(1, 0, 0, 1), new T.Vector4(7, 0, 0, 0)]);
  const { dispose } = w;
  w.dispose = () => {
    picture.dispose();
    dispose?.call(w);
  };
  // The height the lake mirrors about.
  u.pool = uniform(-1.1);
  // How far the great one lies on its elbows.
  u.kneel = uniform(0);
  const vertex = `${landGLSL}${furGLSL} uniform float pool,kneel;varying vec3 out_;varying vec4 kin;`;
  const pixel = `${landGLSL} uniform float kneel;uniform vec4 foxInfo[2];varying vec3 out_;varying vec4 kin;${coat}`;
  // It condenses out of the light, cloud by cloud.
  const thin =
    'if(beyond(at))discard;float mist=.62*noise(at.xy*vec2(4.7,.5)+7.)+.38*noise(at.xy*vec2(17.,1.1)),edge=foxInfo[1].w*1.05-mist;if(edge<0.)discard;';
  // The great one's image in the lake: the same body upside down, pulled about
  // and torn by the ripples. The bank hides it when it comes ashore.
  const image = /* glsl */ `
    float over_=p.y-pool,away=distance(cameraPosition.xz,p.xz);
    p.y=pool-over_;
    float slope=(p.y-cameraPosition.y)/away;
    p.x+=away*(.0012+.03*sat(-slope))*(.055*sin(330.*slope+2.1*swift)+.04*sin(790.*slope-3.3*swift+.3*p.x));
    paint.xy=vec2(slope,smoothstep(-2.6,-5.,p.z)*smoothstep(-.02,.1,over_));
  `;
  const torn = /* glsl */ `
    if(beyond(vec3(at.x,2.*pool-at.y,at.z)))discard;
    float wave=noise(vec2(at.x*.5+.4*swift,paint.x*420.+1.7*swift)),fine=noise(vec2(at.x*1.7-.3*swift,paint.x*1100.));
    float seen_=paint.y*smoothstep(.18,.62,wave+.35*(fine-.5))*exp(5.*paint.x)*foxInfo[1].w;
  `;
  for (const big of [0, 1]) {
    const gone = big ? 'if(foxInfo[1].w<=0.)p=vec3(0.,-90.,0.);' : '';
    sheet(
      w,
      chains,
      22,
      78,
      /* glsl */ `
      float x=st.y,a=(st.x-.5)*tau;
      hold(${big},idx,x);
      vec3 n;
      p=hideAt(idx,x,a,n);
      out_=n;
      kin=vec4(id,x,cos(a),sin(a));
      ${gone}
    `,
      {
        code: vertex,
        fragmentCode: pixel,
        fragment: big
          ? `${thin} vec3 n=normalize(out_);float turn_=atan(kin.w,kin.z);
            // A leg grows out of the flank, hair by hair.
            float grown=kin.x<3.5?mix(.3,.41,kneel):.13;
            if(kin.x>1.5&&noise(vec2(turn_*mix(13.,31.,kneel),kin.y*17.))*.85+.1>kin.y/grown)discard;
            float comb=noise(vec2(kin.y*5.,turn_*21.+kin.y*17.))*.4+noise(vec2(kin.y*8.+3.,turn_*39.-kin.y*22.))*.33+noise(vec2(kin.y*17.,turn_*83.+kin.y*31.))*.27;comb=sat(.5+1.5*(comb-.5));
            float nose=kin.x<.5?smoothstep(.965,.975,kin.y):0.;
            gl_FragColor=vec4(spirit(at,n,comb)*mark(fur(int(kin.x+.5),kin.y,kin.z,comb))*(kin.x>1.5?(1.+.9*smoothstep(.5,.12,kin.y))*mix(1.,.5+.85*sat(.45+.65*n.y),smoothstep(.3,.5,kin.y)):1.)*(.35+1.15*comb)*(1.-.9*nose)+vec3(.002,.01,.02)+aurora(0.)*exp(-19.*edge)*(1.-foxInfo[1].w),1.);`
          : /* glsl */ `
        int chain=int(kin.x+.5);
        vec3 n=normalize(out_),c=fur(chain,kin.y,kin.z,noise(vec2(kin.y*90.,kin.w*7.)));
        if(chain==0)c=mix(c,vec3(.012),smoothstep(.972,.982,kin.y));
        if(chain==1)c+=0.;
        gl_FragColor=vec4(shine(c*.72,n,at)+(chain==0&&kin.y>.97?vec3(.25)*pow(sat(dot(n,normalize(vec3(-.3,.8,.6)))),20.):vec3(0.)),1.);
        if(chain==1)gl_FragColor.rgb+=aurora(.1)*foxInfo[0].w*smoothstep(.7,.9,kin.y)*1.3;
      `,
      },
    );
    // Hair by hair, combed from the nose to the tail.
    sheet(
      w,
      big ? hairs.big : hairs.small,
      1,
      3,
      /* glsl */ `
      int part=idx%16,chain=part<7?0:part<13?1:2+idx/16%4;
      float h=hash21(vec2(id,1.7)),x=hash21(vec2(4.1,id)),a=tau*hash21(vec2(id*.37,id));
      if(chain>1)x=x*${big ? '.96' : '.86'}+.02;else if(chain==0)x=x*.95;
      hold(${big},chain,x);
      float size=foxInfo[${big}].x,t=st.y;
      vec3 n,root=hideAt(chain,x,a,n);
      float flow=chain==0?-1.:1.;
      float long_=chain==0?mix(.05,.074,bell((x-.52)*6.)):chain==1?.045+.1*sin(pi*sat(x*.95)):mix(.042,.01,smoothstep(.08,.36,x));
      if(chain==0)long_*=mix(1.,.2,smoothstep(.66,.8,x))*mix(1.,.45,smoothstep(.8,.95,x));
      if(chain==0)long_+=.028*bell((x-.7)*22.)*smoothstep(.3,-.5,cos(a));
${big ? 'if(chain>1&&chain<4)long_+=.034*smoothstep(.34,.43,x)*smoothstep(.72,.46,x)*smoothstep(.35,-.5,cos(a));if(chain>1&&chain<4)long_*=mix(1.,smoothstep(.2,.34,x+.08*h),kneel);' : ''}
      long_*=size*(.55+.8*h);
      vec3 way=normalize(along*flow*1.15+n*(chain==1?.62:.42)+vec3(0.,-.12,0.)+.16*(vec3(fract(id*.317),fract(id*.471),fract(id*.913))-.5));
      ${big ? 'float free=chain==0?smoothstep(.72,.5,x)*smoothstep(-.3,.6,cos(a)):chain==1?.6:0.;way=normalize(way+vec3(.12*sin(2.*swift+root.x),.95,0.)*(.35+.65*h)*free);long_*=.75+free*(.9+1.4*h*(1.+mass.x));' : ''}
      vec3 tip=root+way*long_*t+vec3(0.,-.1,0.)*long_*t*t;
      vec3 view=normalize(cameraPosition-tip),across=normalize(cross(way,view)+vec3(1e-6));
      float far=distance(cameraPosition,tip);
      float broad=max(${big ? '.0026' : '.0042'}*size,far*.00042);
      p=tip+across*(st.x-.5)*2.*broad*(1.-t*.92);
      // Hairs that would point through the skin at us from behind stay short.
      out_=normalize(mix(n,way,.18*t));
      kin=vec4(float(chain),x,cos(a),h);
      paint=vec3(t);
      ${gone}
    `,
      {
        code: vertex,
        fragmentCode: pixel,
        ...(big ? { order: 4, material: { ...additive } } : {}),
        fragment: big
          ? 'if(beyond(at))discard;vec3 n=normalize(out_);gl_FragColor=vec4(spirit(at,n,kin.w)*(1.-paint.x)*.6*foxInfo[1].w*mark(fur(int(kin.x+.5),kin.y,kin.z,kin.w)),1.);'
          : /* glsl */ `
        int chain=int(kin.x+.5);
        vec3 c=fur(chain,kin.y,kin.z,kin.w)*(.62+.62*paint.x);
        gl_FragColor=vec4(shine(c,normalize(out_),at),1.);
        if(chain==1)gl_FragColor.rgb+=aurora(.05+.25*paint.x)*foxInfo[0].w*smoothstep(.68,.9,kin.y)*(1.+1.4*paint.x);
      `,
      },
    );
    // Paws: four toes with a claw each, spread on the ground, and the pads
    // behind them. They hang on the last joints of each leg.
    sheet(
      w,
      4 * 9,
      9,
      7,
      /* glsl */ `
      int leg=idx/9,part=idx%9;
      float size=foxInfo[${big}].x*${big ? '(1.38+.2*kneel)' : '1.'},k=float(part%4)-1.5,mid_=1.-.42*abs(k);
      hold(${big},2+leg,.95);
      vec3 heel=mid,n;
      vec3 q=orbit(st.yx),fwd=normalize(along+vec3(0.,.12,0.)),up_=normalize(upward-fwd*dot(upward,fwd)),wide=cross(fwd,up_);
      if(part==8){
        p=heel+(fwd*(q.x*.027-.004)+up_*(q.z*.0145+.001)+wide*q.y*.022)*size;
        n=normalize(fwd*q.x*.5+up_*q.z+wide*q.y*.7);
      }else if(part<4){
        // The two in the middle stand further out.
        vec3 seat=heel+(fwd*(.017+.017*mid_)+wide*k*.0118-up_*.004)*size;
        vec3 point=normalize(fwd+wide*k*.16);
        p=seat+(point*q.x*.0185+up_*(q.z*.0115+.003*(1.-q.x*q.x))+wide*q.y*.0076)*size;
        n=normalize(point*q.x*.5+up_*q.z+wide*q.y*1.3);
      }else{
        vec3 seat=heel+(fwd*(.034+.017*mid_)+wide*k*.0148-up_*.004)*size;
        float t=st.y,a=st.x*tau;
        p=seat+(fwd*t*.019-up_*t*t*.009+(wide*cos(a)+up_*sin(a))*.0032*(1.-t))*size;
        n=wide*cos(a)+up_*sin(a);
      }
      out_=n;
      kin=vec4(float(2+leg),part==8?.8:part<4?.95:2.,q.z,q.y);
      paint=q;
      ${gone}
    `,
      {
        code: `${vertex} vec3 orbit(vec2 uv){float a=tau*uv.y,b=pi*(uv.x-.5);return vec3(cos(a)*cos(b),sin(a)*cos(b),sin(b));}`,
        fragmentCode: pixel,
        fragment: big
          ? `${thin} vec3 n=normalize(out_);float gap=smoothstep(-.9,.5,kin.z)*mix(1.,.45,smoothstep(.55,1.,abs(kin.w)));
            // Short fur over the knuckles, and no seam where the wrist goes in.
            float nap=.55*noise(vec2(kin.w*8.+paint.x*2.,kin.x*9.+paint.x*3.5))+.45*noise(vec2(kin.w*21.-paint.x*3.,paint.x*7.+kin.x));
            if(kin.y<.9&&paint.x<-.75+.9*nap)discard;
            gl_FragColor=vec4(kin.y>1.5?vec3(.01,.03,.05)+aurora(.05)*.25*pow(sat(n.y),3.):spirit(at,n,.4)*(.1+(.3+.75*sat(n.y))*gap*sat(.1+1.5*nap*nap+.25*nap)),1.);`
          : 'vec3 c=kin.y>1.5?vec3(.03):vec3(.011,.01,.013)*(1.+.8*sat(kin.z));gl_FragColor=vec4(shine(c,normalize(out_),at),1.);',
      },
    );
    // Ears: a black back, a pale inside.
    sheet(
      w,
      2,
      10,
      14,
      /* glsl */ `
      float s=2.*id-1.,size=foxInfo[${big}].x,t=st.y,b=(st.x-.5)*2.;
      hold(${big},0,.705);
      vec3 n,foot=hideAt(0,.705,s*.68,n);
      float twitch=foxInfo[${big}].z*(idx==1?1.:-.3);
      vec3 way=normalize(upward*1.02-along*(.3+.5*twitch)+sideways*s*.36);
      vec3 across=normalize(along*.75+sideways*s*.62+way*.1);
      across=normalize(across-way*dot(across,way));
      vec3 face=cross(across,way)*s;
      float broad=.057*(1.-pow(t,1.7))*(1.-.25*bell(t*4.));
      size*=clamp(thick.x/(.0885*size),1.,1.3);
      p=foot-upward*.018*size+(way*t*.158+across*b*broad-face*(1.-b*b)*.018*(1.-t))*size;
      out_=normalize(-face+across*b*.9);
      kin=vec4(t,b,s,dot(face,cameraPosition-p));
      ${gone}
    `,
      {
        code: vertex,
        fragmentCode: pixel,
        fragment: big
          ? `${thin} gl_FragColor=vec4(spirit(at,normalize(out_),kin.x)*1.1,1.);`
          : /* glsl */ `
        vec3 v=cameraPosition-at,n=normalize(out_);
        bool back=dot(n,v)>0.;
        float streak=noise(vec2(kin.y*13.,kin.x*5.));
        vec3 c=back?mix(vec3(.05,.05,.06),vec3(.012,.011,.015),smoothstep(.3,.62,kin.x+.2*streak)):mix(vec3(.12,.11,.11),vec3(.05,.02,.02),smoothstep(.75,.1,abs(kin.y))*.75)*(.6+.5*streak);
        gl_FragColor=vec4(shine(c,back?n:-n,at),1.);
      `,
      },
    );
    sheet(
      w,
      2,
      16,
      12,
      /* glsl */ `
      float s=2.*id-1.,size=foxInfo[${big}].x;
      hold(${big},0,.792);
      vec3 n,q=orbit(st),seat=hideAt(0,.792,s*1.02,n);
      size*=clamp(thick.x/(.0705*size),1.,1.35);
      vec3 e1=normalize(along-n*dot(along,n)),e2=cross(n,e1)*s;
      p=seat+(e1*q.x*.0185+e2*q.y*.0125+n*(q.z*.009+.002))*size;
      ${big ? 'p-=e2*q.y*.0125*size*(.25+.6*foxInfo[1].z)+e2*(1.-q.x*q.x)*.007*size*foxInfo[1].z;' : ''}
      out_=normalize(n*q.z+e1*q.x+e2*q.y);
      kin=vec4(q,s);
      ${gone}
    `,
      {
        code: `${vertex} vec3 orbit(vec2 uv){float a=tau*uv.x,b=pi*(uv.y-.5);return vec3(cos(a)*cos(b),sin(a)*cos(b),sin(b));}`,
        fragmentCode: `${pixel} uniform float lids;`,
        fragment: big
          ? `${thin} float r=length(kin.xy*vec2(3.2,.75));vec3 c=mix(vec3(1.9,.6,.08),vec3(.02,.06,.1),smoothstep(.62,.45,r)*(1.-foxInfo[1].z));c=mix(c,vec3(.01,.05,.09),foxInfo[1].z);gl_FragColor=vec4(mix(c,vec3(.02,.07,.12),smoothstep(.66,.8,length(kin.xy))),1.);`
          : /* glsl */ `
        float r=length(kin.xy*vec2(1.,1.));
        vec3 iris=mix(vec3(3.2,1.1,.12),vec3(1.5,.22,.01),smoothstep(.2,.75,r));
        vec3 c=mix(vec3(.004),iris,smoothstep(.26,.34,length(kin.xy*vec2(2.4,.7))));
        c=mix(c,vec3(.012,.008,.01),smoothstep(.62,.74,r));
        c=mix(c,vec3(.012,.01,.014),step(lids,abs(kin.y)));
        c+=sheen.rgb*sheen.w*.5*smoothstep(.5,.2,length(kin.xy+vec2(.2,.2)));
        gl_FragColor=vec4(c,1.);
      `,
      },
    );
  }
  // The image: skin, and a thinner fall of hair.
  sheet(
    w,
    chains,
    16,
    56,
    /* glsl */ `
    float x=st.y,a=(st.x-.5)*tau;
    hold(1,idx,x);
    vec3 n;
    p=hideAt(idx,x,a,n);
    out_=n;
    kin=vec4(id,x,cos(a),sin(a));
    ${image}
    if(foxInfo[1].w<=0.)p=vec3(0.,-90.,0.);
  `,
    {
      order: 1,
      material: { transparent: true },
      code: vertex,
      fragmentCode: `${pixel} uniform float pool;`,
      fragment: `${torn} if(seen_<.01)discard;
        vec3 n=normalize(out_);float hair=noise(vec2(kin.y*13.,atan(kin.w,kin.z)*19.));
        gl_FragColor=vec4(spirit(vec3(at.x,2.*pool-at.y,at.z),n,hair)*mark(fur(int(kin.x+.5),kin.y,kin.z,hair))*(.9+1.3*hair),.95*seen_);`,
    },
  );
  sheet(
    w,
    5000,
    1,
    2,
    /* glsl */ `
    int part=idx%16,chain=part<8?0:part<13?1:2+idx/16%4;
    float h=hash21(vec2(id,1.7)),x=.95*hash21(vec2(4.1,id)),a=tau*hash21(vec2(id*.37,id)),t=st.y;
    hold(1,chain,x);
    vec3 n,root=hideAt(chain,x,a,n);
    float size=foxInfo[1].x,long_=size*(chain<2?.06:.02)*(.6+.8*h);
    vec3 way=normalize(along*(chain==0?-1.:1.)+n*.5+vec3(0.,.8*float(chain<2),0.));
    p=root+way*long_*t+vec3(st.x-.5,0.,0.)*.007*size*(1.-.8*t);
    out_=n;kin=vec4(float(chain),x,cos(a),h);
    ${image}
    paint.z=t;
    if(foxInfo[1].w<=0.)p=vec3(0.,-90.,0.);
  `,
    {
      order: 2,
      material: { ...additive },
      code: vertex,
      fragmentCode: `${pixel} uniform float pool;`,
      fragment: `${torn} if(seen_<.01)discard;
        gl_FragColor=vec4(spirit(vec3(at.x,2.*pool-at.y,at.z),normalize(out_),kin.w)*mark(fur(int(kin.x+.5),kin.y,kin.z,kin.w))*(1.-paint.z)*.8*seen_,1.);`,
    },
  );
  u.lids = uniform(1);
  return { cells, picture };
}

// One long curtain. It leaves the tail as a thin bright line, climbs, falls
// back towards the mountains and unfolds until it fills the sky.
export function curtain(w) {
  const u = w.uniforms;
  const cells = new Float32Array(strokes * 4 * 2);
  for (let i = 0; i < strokes; i++) cells[4 * i + 3] = -999;
  const picture = new T.DataTexture(cells, strokes, 2, T.RGBAFormat, T.FloatType);
  u.strip = uniform(picture);
  // How far it has gone over into the great fox, and how much is left of it.
  u.weave = uniform(new T.Vector4(0, 1, 0, 0));
  // Its left and right side in the sky, folds aside.
  u.reach = uniform(new T.Vector2(0, 1));
  const measure = (time, home, held) => {
    let left = 1e9,
      right = -1e9;
    for (let k = 0; k < Math.min(strokes, held); k += 6) {
      const age = time - cells[4 * k + 3];
      if (age > strokes / 30 - 1) break;
      const go = smooth(0.2, 5.2, age);
      if (go < 0.55) continue;
      const x = cells[4 * k],
        at = mix(x, home + (x - home) * 0.6 + 13, go);
      left = Math.min(left, at);
      right = Math.max(right, at);
    }
    if (right < left) left = right = home + 13;
    u.reach.value.set(left - 1, right + 1);
  };
  const { dispose } = w;
  w.dispose = () => {
    picture.dispose();
    dispose?.call(w);
  };
  sheet(
    w,
    5,
    strokes - 1,
    9,
    /* glsl */ `
    // Three folds of cloth, and the image of two of them in the lake.
    bool under=idx>2;
    float layer=float(under?idx-3:idx);
    int col=int(st.x*${strokes - 1}.+.5);
    vec4 a=texelFetch(strip,ivec2(col,0),0),b=texelFetch(strip,ivec2(col,1),0),n1;
    float age=now-a.w,k=float(col),t=st.y,q=k/${strokes - 1}.;
    float place_=a.w*3.4,open=smoothstep(.1,4.6,age),go,g;
    p=ray_(col,layer,go,g,n1);
    // How deep this ray hangs inside the whole curtain. Both sides of it fade
    // over a few arm spans of sky, ray by ray, wherever its folds end up.
    float wide_=min(5.5,.4*(reach.y-reach.x))+.01,rag=1.6*(noise(vec2(2.3*place_,layer))-.5);
    float deep_=min(p.x-reach.x,reach.y-p.x);
    float inside=smoothstep(-.4,1.,(p.x+rag-reach.x)/wide_)*smoothstep(-.4,1.,(reach.y-p.x+rag)/wide_);
    float high=mix(.045,5.5*(.72+.34*n1.z+.3*lightBand(int(mod(floor(place_*.6),12.)))),open*open)*(1.+.12*layer);
    high*=b.x*weave.z;
    if(g>0.)high=mix(high,foxInfo[1].x*(.07+.15*fract(k*.618)*(.6+mass.x))*(.6+.5*layer),g);
    // Where the cloth turns back on itself many rays stand in one line. Inside
    // the curtain that is a fold; at its side, or while all of it is drawn over
    // into the fox, it would be a wall: there the turn thins out to nothing.
    float g_,go_;vec4 n_;
    vec3 before=ray_(max(col-3,0),layer,go_,g_,n_),after=ray_(min(col+3,${strokes - 1}),layer,go_,g_,n_);
    float turn=abs(side_(after)-side_(before))/6.;
    float drawn=smoothstep(0.,.2,g);
    float loose_=max(go*smoothstep(9.,4.,deep_),drawn)*(1.-smoothstep(.7,1.,g));
    float cut=mix(1.,smoothstep(.0003,mix(.0065,.013+.03*fract(k*.618),drawn),turn)*mix(1.2,1.7,drawn),loose_)*mix(1.,smoothstep(0.,.0016,turn),go*(1.-g));
    p.x+=.16*t*high*(sin(.5*place_+layer)*.5+.2)*(1.-g)-.25*g*t*high;
    p.y+=high*t;
    // What has sunk out of sight has no image in the lake.
    float seen_=under?smoothstep(-.5,.8,p.y):1.;
    if(under){p.y=-1.1-max(p.y,0.)*.86;p.x+=.13*sin(9.*p.y+2.*swift);}
    float ends=smoothstep(0.,mix(.12,.03,g),q)*smoothstep(1.,mix(.82,.93,g),q);
    float here=step(-900.,a.w)*b.x*mix(smoothstep(${(strokes / 30).toFixed(1)},${(strokes / 30 - 10).toFixed(1)},age),ends,max(g,min(1.,weave.x*4.)))*weave.y*smoothstep(0.,40.,weave.w-k);
    // Neither end is an edge: over some hundred rays the light thins out, and
    // the last of them stand alone. (A tail that is held still lays many rays
    // in one place, and those were the bright cut.)
    float old=weave.w-k,rest_=mix(1.,.25+1.5*fract(k*.618),.6);
    // While the brush still paints, its end of the light is whole.
    float dry=smoothstep(.3,3.5,now-texelFetch(strip,ivec2(0),0).w);
    float loose=smoothstep(0.,min(110.,.3*weave.w)*rest_,old)*mix(1.,smoothstep(0.,120.*rest_,k),dry);
    here*=mix(1.,loose,min(1.,3.*go)*(1.-g))*cut;
    here*=mix(1.,inside,smoothstep(.3,.75,go)*(1.-g));
    high*=mix(1.,.45+.55*loose*inside,go*(1.-g))*mix(.4,1.,min(cut,1.));
    if(layer>.5)here*=smoothstep(.8,2.8,age)*mix(.62,.5,g);
    paint=vec3(place_,t,age);
    alpha=here*(under?.3*seen_:1.);
    kin=vec4(b.y,layer,g,high);
    // A jump in the line is not a curtain.
    vec4 next=texelFetch(strip,ivec2(min(col+1,${strokes - 1}),0),0);
    if(distance(next.xyz,a.xyz)>2.5&&g<.5)alpha=0.;
  `,
    {
      order: 3,
      material: { ...additive },
      code: `${landGLSL}${furGLSL} uniform highp sampler2D strip;uniform vec4 weave;uniform vec2 reach;uniform float now,home;varying vec4 kin;
      float side_(vec3 p){return (p.x-cameraPosition.x)/max(1.,cameraPosition.z-p.z);}
      // Where one ray of the light stands: laid by the tail, risen into the sky,
      // and at last on the back of the great fox.
      vec3 ray_(int col,float layer,out float go,out float g,out vec4 n1){
        vec4 a=texelFetch(strip,ivec2(col,0),0),b=texelFetch(strip,ivec2(col,1),0);
        float age=now-a.w,k=float(col);
        // Folds belong to the place, so that they stand still while it runs on.
        float place_=a.w*3.4;
        go=smoothstep(.2,5.2,age);
        float fold=sin(.62*place_+.31*swift+1.3*layer)+.55*sin(1.37*place_-.4*swift+2.*layer);
        n1=fieldAt(neuralA,field1,16,vec2(.11*place_+.02*swift,layer*2.+.05*swift));
        vec3 p=a.xyz;
        // What it laid while it stood still is spread out, and thins to nothing.
        p.x-=go*(5.+layer)*smoothstep(150.,420.,weave.w)*sq(max(0.,1.-(weave.w-k)/170.));
        p.y+=go*(3.1+.55*fold+.5*n1.x+.35*layer+1.5*b.x*mass.x);
        p.z-=go*(13.+2.4*layer+1.5*sin(.9*place_+.2*swift));
        // So far away, the whole valley is under one sky.
        p.x=mix(p.x,home+(p.x-home)*.6+13.,go);
        p.x+=go*(1.15*sin(.83*place_+.27*swift+layer)+.5*n1.y);
        // Then every ray finds its place along the back of the great fox.
        float q=k/${strokes - 1}.,at_=q<.36?1.-q/.36:(q-.36)/.64;
        g=smoothstep(0.,1.,weave.x*1.7-.35*(1.+sin(17.*q+layer)));
        if(g>0.){
          hold(1,q<.36?1:0,at_*.97);
          vec3 goal=mid+upward*thick.x*.8;
          goal.z-=.05*layer;
          // On its way it is drawn into a thread.
          p=mix(p,goal,g)+vec3(0.,2.*sin(pi*g),0.);
        }
        return p;
      }`,
      fragmentCode: `${landGLSL} ${curtainWords} varying vec4 kin;`,
      fragment: /* glsl */ `
      if(alpha<=.001)discard;
      // Its reflection goes when it goes.
      if(kin.z>.5&&beyond(vec3(at.x,at.y<-1.1?(-1.1-at.y)/.86:at.y,at.z)))discard;
      float s=paint.y,x=paint.x,age=paint.z,open=smoothstep(.3,3.6,age)*(1.-kin.z);
      float r1=noise(vec2(x*5.1+.5*sin(.4*swift+x),.55*swift+kin.y*7.)),r2=noise(vec2(x*17.+.2*s,.9*swift+kin.y*3.)),r3=noise(vec2(x*47.,1.3*swift));
      float ray=.22+.95*r1*r1+.42*r2*r2+.22*r3*s;
      float reach=.35+.75*r1;
      float body=exp(-s/reach*2.7)*smoothstep(1.,.72,s);
      float hem=exp(-s*s*900.)*.6+exp(-s*26.)*.8;
      // Where the cloth turns away from the eye its edge would be a drawn line.
      float steep=fwidth(x)/max(1e-5,fwidth(at.y));
      ray*=mix(1.,smoothstep(9.5,2.6,steep),.92*open);
      vec3 c=aurora(clamp(s*1.15+.12*(r1-.5)+.16*wash.x+.08*kin.y,0.,1.));
      vec3 o=c*ray*body*(1.+.45*tone.x)+aurora(0.)*hem*(.3+.8*r2)*smoothstep(18.,4.,steep);
      // New, it is one stroke of a wet brush.
      vec3 young=(aurora(.03)*1.5+.35)*exp(-sq((s-.4)*3.4));
      o=mix(young*exp(-.35*age)*1.4,o*.62,open);
      o=mix(o,c*(.35+ray)*exp(-s*2.4)*.85,kin.z);
      // It gathers into the writing, and leaves the sky round it dark.
      vec3 way=at-cameraPosition;
      vec2 q=way.xy/max(.3,-way.z);
      q.x+=.0075*cameraPosition.x;
      if(q.y<0.)q.y*=-.37;
      gl_FragColor=vec4(o*alpha*(1.-.82*wordsNear(q)),1.);
    `,
    },
  );
  return { cells, picture, measure };
}
