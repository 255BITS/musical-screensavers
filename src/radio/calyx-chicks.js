import * as T from 'three';
import { sheet } from './stage.js';
import { laid, shade } from './calyx-nest.js';

// Two chicks, side by side as we see them. A frame for the body and one for
// the head: f is where the beak points, u the crown, r the right ear.
const frames = /* glsl */ `
  ${laid}
  uniform vec4 chicks_,omen;
  struct Chick{vec3 body,head,f,u,r;float out_,gape,size;};
  Chick chickAt(float hand){
    Chick c;
    float seat=chicks_.y,hungry=.5+.5*sin(1.9*clock+hand*1.4);
    c.out_=smoothstep(.36,.82,chicks_.z-.06*(hand*.5+.5));
    c.size=mix(.55,1.,c.out_);
    vec3 toUs=vec3(cos(seat),0.,sin(seat)),side=vec3(-sin(seat),0.,cos(seat));
    c.body=side*hand*.245+toUs*.03+vec3(0.,mix(-.3,-.02,c.out_),0.);
    // Once in a while they try their stumps and get off the ground.
    float fly=omen.x;
    c.body.y+=fly*(.76+.09*sin(2.3*clock+hand*1.7)+.03*sin(19.*clock+hand));
    c.body+=side*fly*hand*(.2+.05*sin(1.1*clock));
    // They stretch and shake when they are hungry, which is always.
    c.head=c.body+vec3(0.,.235*c.size+.05*hungry*c.out_,0.)+toUs*.045
      +side*.02*sin(4.7*clock+hand)*hungry;
    float yaw=chicks_.x+hand*-.16+.3*sin(.7*clock+hand*2.);
    float up=.42+.22*hungry;
    c.f=vec3(cos(yaw)*cos(up),sin(up),sin(yaw)*cos(up));
    c.r=normalize(vec3(-sin(yaw),.13*sin(1.3*clock+hand*3.),cos(yaw)));
    c.u=normalize(cross(c.r,c.f));
    if(c.u.y<0.)c.u=-c.u;
    c.gape=(.25+.75*hungry+.25*chicks_.w)*smoothstep(.6,.9,chicks_.z);
    return c;
  }
  const float skull=.172;
`;

// The down: soft tufts, lit as the round body they stand on.
const down = /* glsl */ `
  uniform vec3 dressB[3];
  vec3 downy(float t,float seed){
    vec3 base=mix(dressB[1],vec3(1.,.72,.25),.22);
    return mix(base*.62,mix(base,dressB[2],.62),t)*(.9+.25*seed);
  }
  vec3 soft(vec3 c,vec3 n){
    float key=sat(dot(n,normalize(vec3(-.43,.92,.36)))*.6+.4);
    return c*(.4+.86*key)+c*vec3(.3,.2,.08)*sat(-n.y*.6+.3);
  }
`;

export function chicks(w) {
  eggs(w);
  // What the down grows on: head, body and two stumps of wings.
  const parts = /* glsl */ `
    // kind 0 head, 1 body, 2 and 3 wings.
    vec3 partOf(Chick c,int kind,vec3 e,float hand,out vec3 n){
      vec3 size=kind==0?vec3(skull,skull*.96,skull):kind==1?vec3(.205,.185,.215):vec3(.05,.1,.125)*(1.+.7*omen.x);
      vec3 at_=e*size;n=e/size;
      mat3 m;
      if(kind==0)m=mat3(c.r,c.u,c.f);
      else{
        float s=chicks_.y;
        m=mat3(vec3(-sin(s),0.,cos(s)),vec3(0.,1.,0.),vec3(cos(s),0.,sin(s)));
      }
      vec3 o=kind==0?c.head:c.body;
      if(kind>1){
        float g=kind==2?1.:-1.,flap=.25+.55*max(0.,sin(9.*clock+hand))*smoothstep(.3,1.,c.gape)+omen.x*(.35+.75*sin(41.*clock+hand));
        mat2 lift=turn(-g*flap);
        at_.xy=lift*at_.xy;n.xy=lift*n.xy;
        o+=m*vec3(g*.185,.01,.03);
      }
      n=normalize(m*n);
      return o+m*at_*c.size;
    }
  `;
  sheet(
    w,
    8,
    28,
    20,
    /* glsl */ `
    float hand=idx<4?1.:-1.;
    Chick c=chickAt(hand);
    float a=tau*st.x,b=pi*(st.y-.5);
    vec3 n;
    p=laid(partOf(c,idx%4,vec3(cos(a)*cos(b),sin(b),sin(a)*cos(b)),hand,n));
    paint=n;
    if(chicks_.z<.3)p=vec3(0.,-99.,0.);
  `,
    {
      code: frames + parts,
      fragmentCode: down,
      fragment: 'gl_FragColor=vec4(soft(downy(.12,.5),normalize(paint)),1.);',
    },
  );
  const tufts = 8400;
  sheet(
    w,
    tufts,
    1,
    3,
    /* glsl */ `
    float hand=idx%2==0?1.:-1.;
    Chick c=chickAt(hand);
    int m=(idx/2)%16,kind=m<8?0:m<13?1:m<15?2:3;
    // An even spread over the ball.
    float k=float(idx/2),z=1.-2.*fract(k*.7548777+.13),turn_=tau*fract(k*.5698403);
    float ring=sqrt(max(0.,1.-z*z));
    vec3 e=vec3(ring*cos(turn_),z,ring*sin(turn_)),n;
    vec3 foot=partOf(c,kind,e,hand,n);
    float seed=fract(k*.6180340);
    vec3 jitter=vec3(fract(k*.137),fract(k*.391),fract(k*.713))-.5;
    vec3 dir=normalize(n+.95*jitter+vec3(0.,kind==0?.12:-.35,0.));
    float long_=(kind==0?.05:.062)*(.65+.7*seed);
    if(kind==0){
      // Bare round the beak and thin round the eyes, tousled on the crown.
      long_*=1.-.92*smoothstep(.8,.92,e.z);
      long_*=.45+.55*smoothstep(.05,.3,length(vec3(abs(e.x),e.y,e.z)-normalize(vec3(.66,.24,.66))));
      long_*=1.+1.1*smoothstep(.75,.97,e.y);
      // Flat under the hat.
      if(hand>0.)long_*=1.-.97*smoothstep(.12,.3,e.y-.25*e.z);
    }
    float t=st.y;
    vec3 q=foot+(dir*t+vec3(0.,-.22,0.)*t*t+.05*vec3(sin(3.*clock+k),0.,cos(2.7*clock+k))*t*t)*long_*c.size;
    q=laid(q);
    vec3 wide=normalize(cross(dir,cameraPosition-q));
    q+=wide*(st.x-.5)*.012*(1.-t*t);
    p=q;
    paint=n;
    st=vec2(t,seed);
    if(chicks_.z<.3)p=vec3(0.,-99.,0.);
  `,
    {
      code: frames + parts,
      material: { side: T.DoubleSide },
      fragmentCode: down,
      fragment: 'gl_FragColor=vec4(soft(downy(st.x,st.y),normalize(paint)),1.);',
    },
  );
  // Two thin legs with toes, seen when they hang in the air.
  sheet(
    w,
    16,
    8,
    6,
    /* glsl */ `
    float hand=idx<8?1.:-1.,leg=(idx/4)%2==0?1.:-1.;
    int toe=idx%4;
    Chick c=chickAt(hand);
    float s=chicks_.y,a=tau*st.x,t=st.y;
    vec3 side=vec3(-sin(s),0.,cos(s)),us=vec3(cos(s),0.,sin(s));
    vec3 knee=c.body+side*leg*.075-vec3(0.,.15,0.);
    vec3 foot=knee+side*.02*sin(7.*clock+leg+hand)-vec3(0.,.13,0.)+us*(.03+.03*sin(6.*clock+leg*1.5));
    vec3 from=toe==0?knee:foot,to=toe==0?foot:foot+us*.055+side*.035*float(toe-2)-vec3(0.,.025,0.);
    p=laid(mix(from,to,t)+(side*cos(a)+normalize(us+vec3(0.,1.,0.))*sin(a))*.011*(toe==0?1.:1.1-.6*t));
    if(omen.x<.02)p=vec3(0.,-99.,0.);
  `,
    { code: frames, fragment: 'gl_FragColor=vec4(vec3(1.,.42,.06)*(.6+.4*st.y),1.);' },
  );
  // Round black eyes that blink.
  sheet(
    w,
    4,
    24,
    16,
    /* glsl */ `
    float hand=idx<2?1.:-1.,ear=idx%2==0?1.:-1.;
    Chick c=chickAt(hand);
    float a=tau*st.x,b=pi*(st.y-.5);
    vec3 e=vec3(cos(a)*cos(b),sin(b),sin(a)*cos(b));
    vec3 out_=normalize(c.f*.68+c.r*.66*ear+c.u*.24);
    float shut=bell((fract(.23*clock+.31*hand)-.5)*40.);
    vec3 q=e*.043;
    q.y*=1.-.86*shut;
    p=laid(c.head+(out_*skull*.98+c.r*q.x+c.u*q.y+c.f*q.z)*c.size);
    paint=c.r*e.x+c.u*e.y+c.f*e.z;
    if(chicks_.z<.36)p=vec3(0.,-99.,0.);
  `,
    {
      code: frames,
      fragment: /* glsl */ `
      vec3 n=normalize(paint),eye=normalize(cameraPosition-at);
      float rim=1.-sat(dot(n,eye));
      vec3 right=normalize(cross(vec3(0.,1.,0.),eye)),up=cross(eye,right);
      vec2 o=vec2(dot(n,right),dot(n,up));
      vec3 c=vec3(.012,.007,.012)+vec3(.16,.09,.05)*smoothstep(.45,.95,rim);
      c+=vec3(1.)*smoothstep(.26,.18,length(o-vec2(-.32,.42)));
      c+=vec3(.5,.45,.5)*smoothstep(.14,.08,length(o-vec2(.3,-.32)));
      gl_FragColor=vec4(c,1.);
    `,
    },
  );
  // The beak: two short scoops on a hinge, red inside with a yellow rim.
  sheet(
    w,
    6,
    20,
    24,
    /* glsl */ `
    float hand=idx<3?1.:-1.;
    int part_=idx%3;
    Chick c=chickAt(hand);
    float s=st.x,v=tau*st.y,jaw=part_==0?1.:-1.;
    vec3 q;
    if(part_==2){
      // The throat, where the two halves meet.
      float b=pi*(s-.5);
      q=vec3(cos(v)*cos(b)*.07,sin(b)*.05*(.3+c.gape),sin(v)*cos(b)*.05-.015);
    }else{
      float w_=.088*pow(max(0.,1.-pow(s,2.2)),.6),up=sin(v)*jaw;
      q=vec3(w_*cos(v),up>0.?jaw*.045*up*(1.-s*s):jaw*.012*up*(1.-s),.15*s);
      q.yz=turn(-jaw*(.03+.5*c.gape)*(part_==0?1.:.8))*q.yz;
    }
    vec3 hinge=c.head+(c.f*skull*.93-c.u*.02)*c.size;
    p=laid(hinge+(c.r*q.x+c.u*q.y+c.f*q.z)*c.size);
    paint=vec3(s,part_==2?-1.:sin(v)*jaw,abs(cos(v)));
    if(chicks_.z<.36)p=vec3(0.,-99.,0.);
  `,
    {
      code: frames,
      material: { side: T.DoubleSide },
      fragmentCode: shade,
      fragment: /* glsl */ `
      vec3 horn=mix(vec3(1.,.5,.06),vec3(1.,.72,.2),paint.x);
      vec3 mouth=mix(vec3(.5,.02,.03),vec3(1.,.24,.09),smoothstep(.0,.8,paint.x));
      mouth=mix(mouth,vec3(1.,.74,.16),smoothstep(.84,.95,max(paint.x,paint.z)));
      vec3 c=mix(mouth,horn,step(0.,paint.y));
      gl_FragColor=vec4(dayLight(c,faceNormal(at),at),1.);
    `,
    },
  );
}

// Eggs crack along a zigzag. One chick keeps the top of its egg for a hat.
function eggs(w) {
  sheet(
    w,
    4,
    64,
    40,
    /* glsl */ `
    float hand=idx<2?1.:-1.;
    bool top=idx%2==0;
    Chick c=chickAt(hand);
    float a=tau*st.x,b=pi*(st.y-.5),h=chicks_.z-.06*(hand*.5+.5);
    vec3 e=vec3(cos(a)*cos(b),sin(b),sin(a)*cos(b));
    // Hollow once it is broken.
    vec3 q=e*vec3(.178*(1.-.1*e.y),.228,.178*(1.-.1*e.y));
    float seat=chicks_.y,awake=smoothstep(.02,.2,h);
    vec3 side=vec3(-sin(seat),0.,cos(seat)),us=vec3(cos(seat),0.,sin(seat));
    vec3 spot=side*hand*.215+vec3(0.,-.06,0.);
    float shiver=.09*sin(29.*clock+hand)*bell(7.*(h-.2));
    float lean=mix(1.15,0.,awake)*hand+shiver;
    q.xy=turn(lean)*q.xy;
    vec3 whole=spot+side*q.x+vec3(0.,q.y,0.)+us*q.z;
    float broken=smoothstep(.34,.4,h);
    if(top){
      vec3 k=e*vec3(.178,.2,.178);
      if(hand>0.){
        vec3 hat=c.head+(c.r*k.x+c.u*(k.y*.95+.035)+(c.f*.96+c.u*.25)*k.z)*c.size*1.02-c.f*.02;
        whole=mix(whole,hat,broken);
      }else{
        // The other half pops off and rolls into the leaves.
        float t=sat((h-.38)/.3);
        k.xy=turn(5.2*t)*k.xy;
        vec3 away=spot-side*(1.*t)+us*.5*t+vec3(0.,.1+2.*t-2.35*t*t,0.);
        whole=mix(whole,away+side*k.x+vec3(0.,k.y,0.)+us*k.z,broken);
        whole.y-=9.*step(.999,t);
      }
    }else whole.y-=.13*smoothstep(.4,.8,h);
    p=laid(whole);
    paint=e;
    alpha=top?1.:-1.;
  `,
    {
      code: frames,
      material: { side: T.DoubleSide },
      fragmentCode: shade + 'uniform vec4 chicks_;',
      fragment: /* glsl */ `
      float a=atan(paint.z,paint.x),teeth=abs(fract(a*1.4324)-.5)*.42-.02+.05*sin(3.*a);
      float seam=paint.y-teeth,h=chicks_.z;
      if(seam*alpha<0.)discard;
      float speck=smoothstep(.68,.76,noise(paint.xy*11.+paint.z*9.));
      vec3 c=mix(vec3(.95,.92,.85),vec3(.45,.62,.68),.45*speck);
      c=dayLight(c,faceNormal(at),at)*.95;
      c*=.62+.38*smoothstep(-.8,.3,paint.y);
      // The crack runs round before it opens.
      float run=smoothstep(.16,.34,h)*3.3;
      c*=1.-.8*smoothstep(.03,.008,abs(seam))*step(abs(a),run)*step(.16,h)*step(h,.45);
      gl_FragColor=vec4(c,1.);
    `,
    },
  );
}
