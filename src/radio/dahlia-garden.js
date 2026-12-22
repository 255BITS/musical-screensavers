import * as T from 'three';
import { batch, backdrop } from './stage.js';
import { ground } from './dahlia-tale.js';

// The garden behind the dahlia: a clipped hedge with the evening sun behind it, a
// lawn and a path of flagstones. It repeats every 36.9 units, so the bird can walk
// along it for ever.
export const around = 36.9;
const leaves = 9600,
  hung = 7600;

const hedgeGLSL = /* glsl */ `
  uniform vec4 evening;   // side of the sun
  uniform vec4 stage;     // where the bird stands and how dark its shadow is, where the feather is
  const vec3 sunset=vec3(1.,.62,.34);
  float hedgeTop(float x){
    float a=tau*x/${around};
    return 1.55+.2*sin(3.*a+salt)+.1*sin(8.*a+2.*salt);
  }
  // Clipped balls stand on the hedge.
  vec3 ballAt(float k){
    float x=(k+.5)*${(around / 6).toFixed(2)};
    return vec3(x,hedgeTop(x)+.62,.86+.12*sin(k*2.6+salt));
  }
  // How much of the low sun comes over the hedge to a place in the garden. x goes
  // with the garden.
  float sunlit(vec3 p){
    float far=max(0.,p.z+9.3),y=p.y+far*.46,x=p.x+far*.4*evening.x;
    float soft=.1+.05*far,k=floor(mod(x,${around})/${(around / 6).toFixed(2)});
    vec3 b=ballAt(k);
    float open=smoothstep(-.3,1.,(y-hedgeTop(x)-.1*sin(x*7.)-.06*sin(x*17.))/soft);
    return open*smoothstep(-.3,1.,(length(vec2(mod(x,${around})-b.x,y-b.y))-b.z)/soft);
  }
`;

export function garden(w) {
  backdrop(
    w,
    /* glsl */ `
    ${hedgeGLSL}
    uniform vec4 beatAt;
    vec3 sky(vec3 ray,vec2 xy){
      vec3 o=cameraPosition;
      float down=(${ground.toFixed(2)}-o.y)/min(-1e-3,ray.y);
      float wall=(-9.4-o.z)/min(-1e-3,ray.z);
      vec3 far=o+ray*wall;
      float x=far.x+beatAt.z;
      vec3 sun=normalize(vec3(.4*evening.x,.2,-1.));
      if(ray.y>-1e-3||down>wall){
        // Evening air, with long clouds that two learned fields comb.
        float up=sat((ray.y-.02)/.42),near=max(0.,dot(ray,sun));
        vec3 high=mix(vec3(.05,.09,.3),dye[1]*.22,.35),low=mix(vec3(.85,.4,.24),dye[2]*.7,.22);
        vec3 c=mix(low,mix(vec3(.32,.24,.42),high,smoothstep(.25,1.,up)),smoothstep(0.,.6,up));
        vec4 comb=fieldAt(neuralA,field2,8,ray.xy*vec2(5.,12.)+vec2(.012*clock,salt));
        float band=noise(vec2(ray.x*3.+.02*clock,ray.y*26.+comb.x)+salt)*.6+.4*noise(vec2(ray.x*9.,ray.y*70.+2.*comb.y));
        c=mix(c,mix(sunset*1.05,dye[0]*.7,.3)*(.5+.7*near),.5*smoothstep(.5,.85,band)*(1.-.5*up));
        c+=sunset*(.45*pow(near,9.)+1.1*pow(near,160.));
        // A park beyond, one row of trees behind the other, each in more haze.
        float row=far.x*.35+beatAt.z*.25;
        vec3 hazy=mix(low*.5,vec3(.3,.25,.42),.65);
        for(int i=0;i<3;i++){
          float k=float(i),z=row*(.7+.35*k)+k*9.;
          float wood=3.15-.42*k+1.1*(noise(vec2(z*.9,2.+k))-.5)+.62*sqrt(noise(vec2(z*2.7,5.)))+.2*noise(vec2(z*8.,8.))+.05*noise(vec2(z*26.,3.));
          // Cypresses stand among them.
          float cell=floor(z*1.1),h=hash21(vec2(cell,k+3.)),u=(fract(z*1.1)-.3-.4*h)/(.1+.05*h);
          if(h>.5)wood=max(wood,2.5-.42*k+(1.5+h)*pow(max(0.,1.-u*u),.4));
          vec3 leaf=mix(vec3(.13,.15,.2),vec3(.025,.075,.04),.2+.4*k);
          vec3 tree=mix(leaf,hazy+sunset*.5*pow(near,6.),.62-.25*k);
          tree*=mix(1.,.55+.9*noise(vec2(z*17.,far.y*6.+k))*(.5+noise(vec2(z*47.,far.y*17.))),.25+.3*k);
          // Mist lies between them, and the sun gilds their crowns.
          tree=mix(tree,hazy*1.25+sunset*.3*pow(near,3.),.5*smoothstep(1.2,.0,far.y-1.3+.3*k));
          tree+=sunset*.4*smoothstep(.13,0.,wood-far.y)*(.02+pow(near,6.))*noise(vec2(z*21.,far.y*15.));
          c=mix(c,tree,smoothstep(.05,-.05,far.y-wood));
        }
        // The hedge itself, dark between its leaves.
        float in_=smoothstep(.05,-.05,far.y-hedgeTop(x));
        for(int i=0;i<3;i++){
          float k=floor(x/${(around / 6).toFixed(2)})+float(i)-1.;
          vec3 b=ballAt(mod(k,6.));
          b.x+=${around}*floor(k/6.);
          if(abs(far.x)<17.6)in_=max(in_,smoothstep(.05,-.05,length(vec2(x-b.x,far.y-b.y))-b.z*.95));
        }
        // Where no leaves are drawn any more it is painted.
        float leafy=smoothstep(16.8,18.2,abs(far.x));
        vec3 dim=vec3(.006,.022,.017)*(1.+.5*sat(far.y*.4+1.));
        dim=mix(dim,vec3(.024,.08,.03)*(.4+1.2*noise(vec2(x,far.y)*4.)*(.5+noise(vec2(x,far.y)*11.))),leafy);
        // The air before it is full of light too.
        dim+=sunset*.05*pow(near,3.);
        return mix(c,dim,in_);
      }
      vec3 g=o+ray*down;
      float gx=g.x+beatAt.z;
      vec3 warm=sunset*vec3(1.5,1.25,.95);
      float lit=sunlit(vec3(gx,g.y,g.z)),over=smoothstep(-8.6,-2.,g.z);
      // Mown stripes. Every blade leans, so the light runs along the stripes.
      float stripe=smoothstep(.35,.65,.5+.5*sin(gx*tau/${(around / 12).toFixed(3)}));
      float turf=noise(vec2(gx*9.,g.z*5.))*.4+.6*noise(vec2(gx*41.+.3*g.z,g.z*13.));
      float fine=noise(vec2(gx*110.,g.z*30.))*(1.-smoothstep(.3,1.,fwidth(g.z)*30.));
      vec3 grass=mix(vec3(.02,.085,.03),vec3(.05,.145,.035),stripe)*(.5+.7*turf+.35*fine);
      vec3 cool=vec3(.5,.62,.8)*(.6+.4*over);
      vec3 c=grass*(cool+lit*warm*vec3(2.3,1.75,.9)*(.7+.5*turf));
      // Flagstones, no two alike, with moss in the joints.
      float path=smoothstep(2.32,2.2,abs(g.z+.3+.05*sin(gx*tau*5./${around})+.06*(noise(vec2(gx,g.z)*9.)-.5)));
      if(path>0.){
        vec2 slab=vec2(gx*${(24 / around).toFixed(5)},(g.z+2.5)*.68);
        slab.x+=.5*mod(floor(slab.y),2.)+.3*hash21(vec2(floor(slab.y),7.));
        vec2 cell=floor(slab),e=fract(slab)-.5;
        cell.x=mod(cell.x,24.);
        float tone=hash21(cell+4.),half_=hash21(cell+9.);
        // Some are cut in two.
        if(half_>.6){e.x=(fract(e.x*2.+1.)-.5)*.5;tone=fract(tone*7.+floor((fract(slab.x))*2.)*.37);}
        float chip=.03*(noise(slab*vec2(9.,7.))-.5);
        vec2 room=vec2(half_>.6?.25:.5,.5),d=room-abs(e)+chip;
        d.x*=1.5;
        float rim=min(d.x,d.y),seam=smoothstep(.018,.05,rim);
        float grit=noise(vec2(gx,g.z)*31.),wear=noise(vec2(gx,g.z)*6.+tone*9.);
        vec3 stone=mix(vec3(.13,.115,.14),vec3(.27,.215,.18),tone)*(.62+.45*wear)*(.8+.3*grit);
        // The far edge of a slab stands against the sun, the near one lies in shade.
        float bevel=smoothstep(.13,.03,rim)*(d.y<d.x?-sign(e.y):-.4*sign(e.x)*evening.x);
        vec3 shone=stone*(cool*1.05+lit*warm*(1.55+1.3*max(0.,bevel)))*(1.+.35*bevel);
        c=mix(c,mix(grass*.8*(cool+lit*warm),shone,seam),path);
        // The low sun glides over the worn places.
        vec3 mirror=reflect(ray,normalize(vec3(.05*(wear-.5),1.,.12*(grit-.5)+.1*(wear-.5))));
        c+=path*seam*sunset*(.1+1.1*lit)*pow(max(0.,dot(normalize(mirror*vec3(1.,.7,1.)),sun)),20.)*(.4+.9*wear);
      }
      // A bed of dark soil along the hedge.
      c=mix(c,vec3(.03,.022,.022)*(.6+.8*turf),smoothstep(-7.35,-7.6,g.z+.12*noise(vec2(gx*4.,1.))));
      vec2 s=vec2(g.x-stage.x,g.z);
      c+=dye[0]*.05*stage.y*bell(.3*length(s));
      // Fallen petals.
      vec2 q=vec2(gx,g.z)*1.95,at=floor(q);
      float r=hash21(vec2(mod(at.x,72.),at.y)+salt);
      vec2 f=turn(r*40.)*(fract(q)-.3-.4*vec2(r,fract(r*7.)));
      float petal=smoothstep(.02,-.02,length(f*vec2(1.,1.9))-.16)*step(.86,r);
      c=mix(c,mix(dye[0],dye[2],fract(r*31.))*(.25+.4*f.x+.5*lit),petal);
      // Shadows come toward us.
      c*=1.-.72*stage.y*bell(.62*length((s-vec2(0.,.35))*vec2(1.,1.35)));
      float along_=s.y+.2;
      c*=1.-.5*stage.y*bell((s.x+.4*evening.x*along_)/(.8+.45*along_))*smoothstep(-.2,.8,along_)*exp(-.16*max(0.,along_));
      c*=1.-.5*bell(2.6*length(vec2(g.x-stage.z,g.z-.45)))*stage.w;
      // Haze over the far lawn.
      return mix(c,mix(vec3(.3,.2,.24),sunset,.35),.1*smoothstep(-1.,-9.,g.z));
    }
  `,
  );
  batch(
    w,
    new T.PlaneGeometry(1, 1, 3, 2),
    leaves,
    /* glsl */ `
    float r=hash21(vec2(id,1.7)),k=hash21(vec2(id,5.3)),q=hash21(vec2(id,9.1));
    vec3 c,n;
    float high;
    if(gl_InstanceID<${hung}){
      float x=r*${around},top=hedgeTop(x);
      high=pow(k,.8);
      c=vec3(x,mix(${ground.toFixed(2)},top+.05,high),-9.2+.35*q);
      n=normalize(vec3(.8*(q-.5),.35+.9*smoothstep(.9,1.,high),1.));
      high*=.85;
    }else{
      vec3 b=ballAt(mod(id,6.));
      float a=q*tau,y=2.*k-1.,e=sqrt(1.-y*y);
      n=vec3(e*cos(a),y,abs(e*sin(a)));
      c=vec3(b.xy,-9.4)+n*b.z;
      high=1.+.3*y;
    }
    c.x=mod(c.x-beatAt.z+${around / 2},${around})-${around / 2};
    float x=st.x,y=st.y*2.-1.,size=.24+.17*r;
    vec3 way=normalize(cross(n,vec3(sin(id),cos(id*1.7),.3)));
    way.y-=.5;
    way=normalize(way);
    vec3 side=normalize(cross(n,way));
    float breeze=.09*sin(1.3*swift+c.x*.8+q*6.)+.12*pluck[idx%12]*q;
    p=c+way*size*(x-.3)+side*size*.36*y*pow(max(0.,sin(pi*min(.98,x*.94+.03))),.7)
      +n*size*(.22*abs(y)-.5*x*x*.4+breeze*x);
    // Lit through where it stands against the evening.
    float warm=smoothstep(.72,1.15,high)+.25*bell(.25*(c.x-7.*evening.x));
    paint=mix(vec3(.012,.055,.03),vec3(.05,.17,.055),r*.6+.4*high)*(.5+.8*high);
    paint=mix(paint,vec3(.42,.36,.07),.5*warm*q)*(1.+.4*A.x);
    alpha=y;
  `,
    {
      order: -5,
      code: `${hedgeGLSL}uniform vec4 beatAt;`,
      fragment: /* glsl */ `
      vec3 n=normalize(cross(dFdx(at),dFdy(at)));
      if(n.z<0.)n=-n;
      float key=.3+.8*sat(dot(n,normalize(vec3(.3,.8,.55))));
      vec3 c=paint*key*(1.-.35*bell(alpha*14.))*(.8+.4*st.x)*(.45+.55*smoothstep(-3.,1.2,at.y));
      gl_FragColor=vec4(c,1.);`,
    },
  );
  border(w);
}

// How the sun and the sky light a leaf.
export const leafLight = /* glsl */ `
    vec3 n=normalize(cross(dFdx(at),dFdy(at))),eye=normalize(cameraPosition-at);
    if(dot(n,eye)<0.)n=-n;
    float thin=1.-sat(dot(n,eye));
    vec3 c=paint*(.3+.85*sat(dot(n,normalize(vec3(.5,.65,.5)))))+vec3(.5,.42,.12)*.4*thin*thin;`;

// Lavender at the foot of the hedge, and grass that makes the edges soft.
function border(w) {
  const code = `${hedgeGLSL}uniform vec4 beatAt;
    float wrap_(float x){return mod(x-beatAt.z+${around / 2},${around})-${around / 2};}`;
  batch(
    w,
    new T.PlaneGeometry(1, 1, 1, 7),
    1500,
    /* glsl */ `
    float r=hash21(vec2(id,2.3)),k=hash21(vec2(id,6.1)),q=hash21(vec2(id,4.7)),s=uv.y;
    float x=(floor(r*46.)+.5+.75*(hash21(vec2(id,8.8))-.5))*${(around / 46).toFixed(4)},cx=wrap_(x);
    float tall=(.55+.5*q)*(1.+.12*A.x)*(.8+.35*sin(x*1.7+salt));
    float lean=(fract(r*46.)-.5)*.5+.1*sin(1.2*swift+x)+.1*pluck[idx%12]*q;
    float spike=smoothstep(.42,.5,s)*pow(max(0.,sin(pi*(1.-s)*.9+.2)),.6);
    p=vec3(cx+lean*tall*s*s+(uv.x-.5)*(.02+.085*spike*(.75+.25*sin(s*46.+id))),${ground.toFixed(2)}+tall*s,-8.1+.75*k);
    paint=mix(vec3(.05,.12,.05)*(.4+.8*s),mix(vec3(.26,.16,.5),mix(dye[1],vec3(.5,.3,.65),.5),q)*(.55+.5*sin(s*46.+id)*.5+.4*s),step(.44,s));
    paint*=.55+.5*bell(.2*(cx-7.*evening.x));
    alpha=1.-smoothstep(17.,18.3,abs(cx));`,
    { order: -2, code, fragment: 'gl_FragColor=vec4(paint*alpha,1.);' },
  );
  batch(
    w,
    new T.PlaneGeometry(1, 1, 1, 2),
    13000,
    /* glsl */ `
    float r=hash21(vec2(id,1.3)),k=hash21(vec2(id,7.1)),q=hash21(vec2(id,3.9)),s=uv.y;
    // Along both sides of the path, and over the lawn behind it and before it.
    float z=id<3000.?-2.62-.25*k*k:id<5200.?1.92+.3*k*k:id<7400.?mix(-7.4,-2.6,k):mix(2.,5.2,k);
    float x=r*${around},cx=wrap_(x);
    z-=.05*sin(x*tau*5./${around});
    float tall=(.07+.1*q)*(1.+.2*A.x),bend=(q-.5)*.9+.16*sin(1.3*swift+x*1.3+z);
    p=vec3(cx+tall*bend*s*s+(uv.x-.5)*.017*(1.-.8*s),${ground.toFixed(2)}-.01+tall*s,z);
    float light=sunlit(vec3(x,p.y,z));
    paint=mix(vec3(.022,.09,.03),vec3(.07,.17,.04),q)*(.7+.6*s)*(vec3(.5,.62,.8)+light*vec3(2.2,1.6,.7)*(.6+.6*s));
    if(abs(cx)>13.)p=vec3(0.,0.,99.);`,
    { order: -2, code, fragment: 'gl_FragColor=vec4(paint,1.);' },
  );
}

// What carries the flower: a stalk with leaves. It goes as the bird gets its legs.
export function stalk(w, extras) {
  const uniforms = `${extras}${hedgeGLSL}`;
  const light = leafLight;
  batch(
    w,
    new T.CylinderGeometry(1, 1, 1, 10, 24, true),
    1,
    /* glsl */ `
    float s=position.y+.5,grown=sprout.y;
    vec3 foot=vec3(.25,${ground.toFixed(2)}-.1,-.9),head=vec3(0.,sprout.z-.1,-.35);
    head=mix(foot,head,smoothstep(0.,.8,grown));
    p=mix(foot,head,s)+vec3(.28*sin(pi*s),0.,-.35*sin(pi*s))*grown;
    p.xz+=position.xz*mix(.15,.1,s)*smoothstep(0.,.3,grown);
    paint=mix(vec3(.05,.16,.06),vec3(.12,.24,.07),s);
    if(grown<.01)p=vec3(0.,0.,99.);`,
    { order: 0, code: uniforms, fragment: `${light}gl_FragColor=vec4(c,1.);` },
  );
  batch(
    w,
    new T.PlaneGeometry(1, 1, 14, 8),
    7,
    /* glsl */ `
    float grown=smoothstep(0.,1.,sprout.y*1.5-.07*id),s=.1+.115*id,x=st.x,y=st.y*2.-1.;
    float a=2.4*id+.5,size=(1.75-.13*id)*grown;
    vec3 foot=vec3(.25,${ground.toFixed(2)}-.1,-.9),head=vec3(0.,sprout.z-.1,-.35);
    vec3 root=mix(foot,head,s*sprout.y)+vec3(.28*sin(pi*s),0.,-.35*sin(pi*s));
    vec3 out_=vec3(cos(a),0.,.75*sin(a)+.2);
    out_=normalize(out_);
    vec3 side=vec3(-out_.z,0.,out_.x);
    float wide=pow(max(0.,sin(pi*pow(x,.75))),.85)*(.34+.02*sin(x*46.));
    p=root+out_*size*x+vec3(0.,size*(.55*x-.75*x*x+.05*sin(1.1*swift+id)*x+.16*y*y*wide*2.),0.)+side*size*wide*y;
    p.y=max(p.y,${ground.toFixed(2)}+.03);
    paint=mix(vec3(.03,.12,.05),vec3(.1,.24,.07),x*.6+.15*C.x);
    alpha=y;
    if(grown<.01)p=vec3(0.,0.,99.);`,
    {
      order: 0,
      code: uniforms,
      fragment: `${light}
      float rib=bell(alpha*18.)+.5*bell((abs(fract(st.x*7.-abs(alpha)*2.)-.5)-.5)*9.);
      gl_FragColor=vec4(c*(1.+.45*rib),1.);`,
    },
  );
}

// The feather that falls, stands in the ground and takes root.
export function dropped(w, extras, silk) {
  batch(
    w,
    new T.PlaneGeometry(1, 1, 46, 16),
    1,
    /* glsl */ `
    float x=st.x,y=st.y*2.-1.,eye=max(0.,(x-.28)/.72);
    float wide=.014+.4*pow(max(0.,sin(pi*pow(eye,1.25))),.75)*step(.001,eye);
    p=vec3(x*2.,y*wide+.09*sin(2.6*x),.12*sin(3.*x)+.35*wide*y*y+.03*sin(2.*clock+4.*x));
    st=vec2(eye,uv.y);
    wave=0.;edgeLight=.5;
    eyespot=vec2(1.,1.);
    paint=x<.29?mix(vec3(.12,.24,.07),vec3(.8,.75,.6),sat(1.4-sprout.y*2.-stage.w)):ramp(.4+.3*eye);
    alpha=x<.29?0.:1.;
    p=(plume*vec4(p,1.)).xyz;
    if(sprout.w<.01)p=vec3(0.,0.,99.);`,
    {
      order: 2,
      code: `${extras}${hedgeGLSL}uniform mat4 plume;`,
      fragmentCode: silk,
      fragment: 'gl_FragColor=vec4(alpha<.5?paint*.8:silk(st,at,paint,1.),1.);',
    },
  );
}
