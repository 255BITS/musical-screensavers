import * as T from 'three';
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
  const vertex = `${landGLSL}${furGLSL} varying vec3 out_;varying vec4 kin;`;
  const pixel = `${landGLSL} uniform vec4 foxInfo[2];varying vec3 out_;varying vec4 kin;${coat}`;
  // It condenses out of the light, cloud by cloud.
  const thin =
    'if(beyond(at))discard;float mist=.62*noise(at.xy*vec2(4.7,.5)+7.)+.38*noise(at.xy*vec2(17.,1.1)),edge=foxInfo[1].w*1.05-mist;if(edge<0.)discard;';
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
            float comb=noise(vec2(kin.y*13.+turn_*2.,turn_*19.))*.55+noise(vec2(kin.y*31.+turn_*4.,turn_*47.))*.45;
            float nose=kin.x<.5?smoothstep(.965,.975,kin.y):0.;
            gl_FragColor=vec4(spirit(at,n,comb)*mark(fur(int(kin.x+.5),kin.y,kin.z,comb))*(.35+1.15*comb)*(1.-.9*nose)+vec3(.002,.01,.02)+aurora(0.)*exp(-19.*edge)*(1.-foxInfo[1].w),1.);`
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
      if(chain>1)x=x*.86+.02;else if(chain==0)x=x*.95;
      hold(${big},chain,x);
      float size=foxInfo[${big}].x,t=st.y;
      vec3 n,root=hideAt(chain,x,a,n);
      float flow=chain==0?-1.:1.;
      float long_=chain==0?mix(.05,.074,bell((x-.52)*6.)):chain==1?.045+.1*sin(pi*sat(x*.95)):mix(.045,.012,smoothstep(.1,.5,x));
      if(chain==0)long_*=mix(1.,.2,smoothstep(.66,.8,x))*mix(1.,.45,smoothstep(.8,.95,x));
      if(chain==0)long_+=.028*bell((x-.7)*22.)*smoothstep(.3,-.5,cos(a));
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
    vec4 a=texelFetch(strip,ivec2(col,0),0),b=texelFetch(strip,ivec2(col,1),0);
    float age=now-a.w,k=float(col),t=st.y;
    // Folds belong to the place, so that they stand still while it runs on.
    float place_=a.w*3.4;
    float open=smoothstep(.1,4.6,age),go=smoothstep(.2,5.2,age);
    float fold=sin(.62*place_+.31*swift+1.3*layer)+.55*sin(1.37*place_-.4*swift+2.*layer);
    vec4 n1=fieldAt(neuralA,field1,16,vec2(.11*place_+.02*swift,layer*2.+.05*swift));
    p=a.xyz;
    p.y+=go*(3.1+.55*fold+.5*n1.x+.35*layer+1.5*b.x*mass.x);
    p.z-=go*(13.+2.4*layer+1.5*sin(.9*place_+.2*swift));
    // So far away, the whole valley is under one sky.
    p.x=mix(p.x,home+(p.x-home)*.6+13.,go);
    p.x+=go*(1.15*sin(.83*place_+.27*swift+layer)+.5*n1.y);
    float high=mix(.045,5.5*(.72+.34*n1.z+.3*lightBand(int(mod(floor(place_*.6),12.)))),open*open)*(1.+.12*layer);
    high*=b.x*weave.z;
    // Then every ray finds its place along the back of the great fox.
    float q=k/${strokes - 1}.,at_=q<.36?1.-q/.36:(q-.36)/.64;
    float g=smoothstep(0.,1.,weave.x*1.7-.35*(1.+sin(17.*q+layer)));
    if(g>0.){
      hold(1,q<.36?1:0,at_*.97);
      vec3 goal=mid+upward*thick.x*.8;
      goal.z-=.05*layer;
      // On its way it is drawn into a thread.
      vec3 lift_=vec3(.0,2.*sin(pi*g),0.);
      p=mix(p,goal,g)+lift_;
      high=mix(high,foxInfo[1].x*(.07+.15*fract(k*.618)*(.6+mass.x))*(.6+.5*layer),g);
    }
    p.x+=.16*t*high*(sin(.5*place_+layer)*.5+.2)*(1.-g)-.25*g*t*high;
    p.y+=high*t;
    // What has sunk out of sight has no image in the lake.
    float seen_=under?smoothstep(-.5,.8,p.y):1.;
    if(under){p.y=-1.1-max(p.y,0.)*.86;p.x+=.13*sin(9.*p.y+2.*swift);}
    float ends=smoothstep(0.,.03,q)*smoothstep(1.,.93,q);
    float here=step(-900.,a.w)*b.x*mix(smoothstep(${(strokes / 30).toFixed(1)},${(strokes / 30 - 5).toFixed(1)},age),ends,max(g,min(1.,weave.x*4.)))*weave.y*smoothstep(0.,40.,weave.w-k);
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
      code: `${landGLSL}${furGLSL} uniform highp sampler2D strip;uniform vec4 weave;uniform float now,home;varying vec4 kin;`,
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
      vec3 c=aurora(clamp(s*1.15+.12*(r1-.5)+.16*wash.x+.08*kin.y,0.,1.));
      vec3 o=c*ray*body*(1.+.45*tone.x)+aurora(0.)*hem*(.3+.8*r2);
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
  return { cells, picture };
}
