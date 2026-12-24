import { sheet } from './stage.js';
import { actors, cargo, print } from './octopus-hold.js';

// Paint is thrown at the other pots in drops one can follow. Each pot gets five,
// and its picture starts where they strike. When the paint runs, three drips
// fall from each and pool on the sand, where the pool soaks away. Staging.
const thrown = 5,
  drips = 3,
  each = thrown + 2 * drips;

const timesGLSL = /* glsl */ `
// x: when drop k of pot j leaves, y: how long it flies.
vec2 flight(float j,int k){
  float h=hash21(vec2(j*3.1+float(k),7.3)),h2=hash21(vec2(float(k)*5.7,j+2.9));
  return vec2(.1*(j-1.)+.26*float(k)+.12*h,.8+.3*h2);
}
`;

// For the vertex shaders: where on the clay the drops of one pot are aimed.
// Three on arms of the painted picture, one on its body, one on its head.
export const splashGLSL = /* glsl */ `
uniform vec4 copies;varying float low;varying vec2 on_;
flat varying vec4 mkA,mkB;flat varying vec2 mkC;
vec2 aim(int k,float flip){
  if(k==3)return vec2(0.,${print.y}+.12);
  if(k==4)return vec2(0.,${print.y}+.52);
  vec2 q=row(24+(k==0?1:k==1?4:6),k==1?.55:.4).xy;
  q.x*=flip;
  return q;
}
`;

// For the fragment shaders: how much of the picture has been hit so far.
export const landedGLSL = /* glsl */ `
uniform vec4 copies;varying float low;varying vec2 on_;
flat varying vec4 mkA,mkB;flat varying vec2 mkC;
${timesGLSL}
float landed(vec2 p,float j){
  vec2 mk[5]=vec2[5](mkA.xy,mkA.zw,mkB.xy,mkB.zw,mkC);
  float ragged=.11*(noise(p*9.)-.5)+.05*(noise(p*27.)-.5),m=0.;
  for(int k=0;k<5;k++){
    vec2 f=flight(j,k);
    float age=copies.x-f.x-f.y;
    if(age<0.) continue;
    float r=.11+.3*smoothstep(0.,1.2,age)+.9*smoothstep(1.4,4.,age);
    m=max(m,1.-smoothstep(r-.025,r,length(p-mk[k])+ragged));
  }
  return m;
}
`;

export function drops(w, code, fragmentCode) {
  const n = cargo.length;
  sheet(
    w,
    n * each,
    1,
    1,
    /* glsl */ `
    int j=1+idx/${each},k=idx%${each};
    float fj=float(j),flip=j%2==0?1.:-1.;
    bool pool=k>=${thrown + drips};
    // A pool stays with the pot it ran from, also when the next one is painted.
    int block=pool?1+int(floor(stain.x-stage0+.5)):1;
    stand(${actors - 1}+j+${n}*max(block,0));
    vec3 way,head=vec3(0.,-60.,0.),tail=head;
    float wide=0.,h=hash21(vec2(fj*1.7,float(k)+.4));
    if(k<${thrown}){
      vec2 f=flight(fj,k);
      float s=(copies.x-f.x)/f.y;
      if(copies.x>0.&&s>0.&&s<1.){
        vec3 goal=seat(onClay(potKind,vec3(aim(k,flip),.05),way));
        float back=max(0.,s-.07-.04*h),up=1.+.9*h;
        head=mix(inkFrom,goal,s);head.y+=up*4.*s*(1.-s);
        tail=mix(inkFrom,goal,back);tail.y+=up*4.*back*(1.-back);
        wide=.05+.045*h*h+(k==3?.025:0.);
      }
    }else if(!pool){
      // It gathers, slides to the belly of the pot, lets go and drops.
      int i=k-${thrown};
      float s=(copies.z-.12-.16*float(i)-.08*h)/.5;
      if(copies.x>0.&&s>0.&&s<1.){
        vec2 q=aim(i,flip)+vec2(.14*(h-.5),-.25);
        float slide=min(1.,s/.6),fall=max(0.,s-.6)/.4;
        float y=mix(q.y,min(q.y,.8),slide*slide);
        head=seat(onClay(potKind,vec3(q.x,y,.05),way));
        tail=seat(onClay(potKind,vec3(q.x,y+.05+.2*slide,.05),way));
        if(fall>0.){
          head.y=mix(head.y,.03,fall*fall);
          tail=head+vec3(0.,.08+.2*fall,0.);
        }
        wide=.035+.025*h;
      }
    }
    if(!pool){
      // A blob with a short tail, never more than twice as long as it is wide.
      vec3 along=head-tail;
      float len=max(length(along),1e-4),drawn=min(len/max(wide,1e-4),2.);
      along/=len;
      vec3 side=normalize(cross(along,cameraPosition-head)+vec3(1e-6));
      float v=mix(-1.-drawn,1.,st.y);
      p=head+along*v*wide+side*(st.x-.5)*2.*wide;
      paint=vec3((st.x-.5)*2.,v,drawn);
      if(wide<=0.)p=vec3(0.,-60.,0.);
      kin=vec4(0.,h,float(potKind),0.);
    }else{
      int i=k-${thrown + drips};
      // It grows as the drips come down into it.
      float full=smoothstep(.45,.95,stain.y-.16*float(i))*(block<0?0.:1.);
      vec3 foot=seat(onClay(potKind,vec3(aim(i,flip).x+.14*(hash21(vec2(fj*1.7,float(${thrown}+i)+.4))-.5),.8,.05),way));
      float size=(.2+.18*h)*full*potPlace.w;
      p=vec3(foot.x,.014+.002*float(i),foot.z)+vec3(st.x-.5,0.,.5-st.y)*2.*vec3(size,0.,size*.75);
      paint=vec3((st-.5)*2.,h*40.);
      kin=vec4(1.,0.,float(potKind),0.);
      if(full<=0.||stain.z<=0.)p=vec3(0.,-60.,0.);
    }
    out_=vec3(0.,1.,0.);
  `,
    {
      code: `${code} ${splashGLSL} ${timesGLSL} uniform vec3 stain;uniform vec3 inkFrom;`,
      fragmentCode: `${fragmentCode} ${landedGLSL} uniform vec3 stain;`,
      fragment: /* glsl */ `
      int kind=int(kin.z+.5);
      // The color of the figures on that pot: red clay, cobalt, black slip.
      vec3 pigment=kind==0?vec3(.95,.42,.14):kind==1?vec3(.07,.2,.75):vec3(.3,.11,.035);
      if(kin.x>.5){
        // What soaks into the sand: ragged, speckled with the grain, and going.
        float r=length(paint.xy)+.45*(noise(paint.xy*3.+paint.z)-.5)+.3*(noise(at.xz*17.)-.5);
        float grain=.55+.45*noise(at.xz*31.);
        gl_FragColor=vec4(veil(pigment*.16,at),(1.-smoothstep(.45,.85,r))*grain*.8*stain.z);
      }else{
        // Round at the front, drawn out behind, soft at the edge.
        float u=paint.x,v=paint.y;
        float d=length(vec2(u,v>0.?v:v/(1.+paint.z)))+.22*(noise(vec2(u,v)*2.3+kin.y*37.)-.5);
        float shine=pow(sat(1.-length(vec2(u+.3,v-.3))*1.6),2.);
        gl_FragColor=vec4(veil(pigment*(.35+.3*sat(.6-.6*u))+vec3(.18)*shine,at),.85*(1.-smoothstep(.6,1.,d)));
      }
    `,
      material: { transparent: true, depthWrite: false },
      order: 6,
    },
  );
}
