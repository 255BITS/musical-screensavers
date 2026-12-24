import { BEATS_GLSL } from '../fliers-gl.js';
import { sheet } from '../stage.js';
import { yearGLSL } from './solstice-year.js';

// Whatever lives in both worlds, or passes from one to the other.
const shapes = /* glsl */ `
  // A snow crystal: six arms with side branches.
  float crystal(vec2 p,float seed){
    float a=atan(p.y,p.x),r=length(p);
    a=abs(mod(a+pi/6.,pi/3.)-pi/6.);
    vec2 v=r*vec2(cos(a),sin(a));
    float d=abs(v.y)-.055;
    float k=mix(.24,.34,seed);
    for(int i=1;i<4;i++){
      vec2 b=v-vec2(k*float(i)-.02,0.);
      b=turn(-pi/3.)*b;
      d=min(d,max(abs(b.y)-.045,max(-b.x,b.x-(.36-.08*float(i)))));
    }
    d=min(d,abs(r-.17)-.045);
    return max(d,r-.98);
  }
  float leafEdge(vec2 p){return abs(p.y)-.44*(1.-sq(p.x))*(1.-.35*p.x);}
  float petalEdge(vec2 p){return length(p*vec2(1.,1.25)-vec2(.0,0.))-.85+.25*bell(5.*p.y)*step(.4,p.x);}
  float mapleEdge(vec2 p){
    float a=atan(p.y,p.x),r=length(p);
    float lobe=1.-2.*abs(fract(a*5./tau+.5)-.5);
    return r-mix(.36,1.,pow(lobe,.8))*(.74+.26*cos(a));
  }
`;

const travelerFragment = /* glsl */ `
      vec2 p=st*2.-1.;
      float px=1.5*fwidth(p.x)+.01,d;
      vec3 c;
      if(kind<-.5){
        d=abs(length(p)-.9)-.035-.5*px;
        c=vec3(.8,.9,1.2);
      }else if(kind<.5){
        d=crystal(p,fract(paint.x*.618));
        c=vec3(.86,.96,1.2);
      }else if(kind<1.5){
        d=petalEdge(p);
        c=mix(vec3(.6,.04,.55),vec3(.8,.4,1.1),length(p));
      }else if(kind<2.5){
        d=leafEdge(p);
        c=mix(vec3(.06,.1,.03),vec3(1.05,.4,.08),.5+.5*p.x)*(.8+.3*smoothstep(0.,.05,p.y));
        c+=vec3(.5,.45,.1)*bell(22.*p.y);
      }else{
        d=mapleEdge(p);
        c=mix(vec3(1.2,.5,.05),vec3(.95,.12,.02),length(p));
        c+=vec3(.4,.2,.03)*bell(9.*abs(fract(atan(p.y,p.x)*5./tau+.5)-.5));
      }
      // The one that opens the summer is a dry, dark red leaf.
      c=mix(c,vec3(.42,.06,.02)*(1.2-.4*length(p)),paint.z);
      c*=1.+2.*paint.y;
      gl_FragColor=vec4(c,alpha*(1.-smoothstep(-px,0.,d)));
  `;

export function flights(w, guests) {
  const code = yearGLSL + `uniform vec4 cross[${guests}];`;
  const material = { transparent: true, depthWrite: false };
  // The travelers. A leaf rises out of the reflection, touches the surface and
  // goes on as a snowflake. A flake comes down and is gone in a ring.
  sheet(
    w,
    guests,
    1,
    1,
    /* glsl */ `
    vec4 c=cross[idx];
    // Which world it came in above is kept: it rides round with that one.
    int dry=int(abs(c.w))-1,wet=1-dry;
    float t=c.z,up=c.w<0.?1.:0.;
    float e,size=.036+.006*D.x;
    float wave=sin(2.1*swift+id*2.4);
    float far=max(0.,-t);
    // From beyond the top or the bottom edge of the picture.
    float reach=far<1.?far*(1.15-.15*far):1.+.85*(far-1.);
    if(t<=0.)e=(up>.5?-(1.22-c.y):1.22+c.y)*reach+.004*wave*max(0.,1.-far);
    else e=up>.5?.1*t+.035*t*t:0.;
    float through=smoothstep(0.,.5,t);
    vec2 q=vec2(c.x,-c.y+e);
    q.x+=.05*sin(7.*far+id)*far*(1.+.4*A.x)+up*step(0.,t)*.07*(sin(1.3*t+id)-sin(id));
    int home=up>.5?(t<=0.?wet:dry):dry;
    float m=arrived(vec2(q.x,abs(q.y)),home);
    kind=m<.5?turning[home].x:turning[home].y;
    size*=up>.5?1.-.75*bell((t-.12)*9.)*step(0.,t):1.-through;
    size*=1.+.6*bell((t-.5)*3.)*up;
    // Close to the surface it lies flat.
    float flat_=1.-smoothstep(0.,.16,far);
    if(t>0.)flat_=(1.-through)*step(0.,t);
    float a=(1.-flat_)*(2.6*far+(up>.5?1.4*max(0.,t):0.)+.5*wave)+id;
    vec2 v=turn(a)*(position.xy*2.);
    v.y*=mix(1.,.36,flat_);
    p=onScreen(q,dry)+vec3(turn(stage.z)*(v*size*stage.y*(dry==1?-1.:1.)),.02);
    float alive=up>.5?1.:1.-step(.5,t);
    alpha=alive*glass(q);
    paint=vec3(id,.6*bell((t-.25)*5.)*step(0.,t)+.25*glintHit.z,0.);
  `,
    {
      order: 7,
      code: code + 'varying float kind;',
      material,
      fragmentCode: shapes + 'varying float kind;',
      fragment: travelerFragment,
    },
  );
  // What rings the lake: it falls from above the picture, strikes, lies flat
  // and is drawn under.
  sheet(
    w,
    16,
    1,
    1,
    /* glsl */ `
    vec4 c=drop[idx%8];
    int dry=int(mod(floor(c.w/10.+.01),10.));
    float big=step(99.5,c.w);
    float kind_=mod(c.w,10.),p_=min(c.z,1.),lain=max(0.,c.z-1.);
    float loose=1.-p_;
    vec2 q=vec2(c.x+.05*sin(5.*loose+id)*loose,mix(-c.y,1.2,1.-pow(p_,1.35)));
    float under=smoothstep(.12,.45,lain);
    float flat_=smoothstep(.86,1.,p_);
    float size=(.033+.007*D.x)*(1.+.25*c.y)*(1.+.3*big)*(1.-.35*under)*step(c.z,1.45);
    float a=id+mix(5.*loose+.6*sin(9.*p_),0.,flat_);
    vec2 v=turn(a)*(position.xy*2.);
    v.y*=mix(1.,.34*(1.-under),flat_);
    p=onScreen(q,dry)+vec3(turn(stage.z)*(v*size*stage.y*(dry==1?-1.:1.)),.021);
    alpha=glass(q);
    kind=kind_;
    paint=vec3(id,.3*bell(lain*7.),big);
    // The leaf that opens the summer spreads a ring of its own where it lands.
    if(idx>=8){
      float age=lain;
      vec2 r=(position.xy*2.)*(.05+.2*sat(age))*vec2(1.,.28);
      p=onScreen(vec2(c.x,-c.y),dry)+vec3(turn(stage.z)*(r*stage.y*(dry==1?-1.:1.)),.02);
      alpha*=.75*big*step(1e-4,age)*(1.-smoothstep(.25,1.,age));
      kind=-1.;
      paint=vec3(0.);
    }
  `,
    {
      order: 7,
      code: yearGLSL + 'uniform vec4 drop[8];varying float kind;',
      material,
      fragmentCode: shapes + 'varying float kind;',
      fragment: travelerFragment,
    },
  );
  // Where a flake went in, a flower opens on the other side of the surface.
  sheet(
    w,
    guests,
    1,
    1,
    /* glsl */ `
    vec4 c=cross[idx];
    int wet=2-int(abs(c.w));
    float t=c.w>0.?c.z:0.;
    // It shuts before the two years turn over.
    float open=smoothstep(.15,2.4,t)*(1.-smoothstep(6.4,8.2,t))*smoothstep(.55,1.,stage.w);
    float m=arrived(vec2(c.x,c.y),wet);
    paint=vec3(open,m<.5?turning[wet].x:turning[wet].y,id);
    float size=.13*sqrt(open)*(1.+.12*D.y);
    vec2 v=vec2(position.x*2.,position.y+.36);
    v.x+=.05*sin(1.4*swift+id)*v.y;
    p=onScreen(vec2(c.x,c.y)+v*size,wet)+vec3(0.,0.,.015);
    alpha=step(.002,open)*glass(c.xy);
  `,
    {
      order: 6,
      code,
      material,
      fragment: /* glsl */ `
      vec2 q=vec2(st.x*2.-1.,st.y-.14);
      float open=paint.x;
      vec3 root=vec3(1.1,.7,.2),tip=vec3(1.1,.2,.3);
      if(paint.y<.5){root=vec3(.5,.75,1.2);tip=vec3(.95,1.05,1.2);}
      else if(paint.y<1.5){root=vec3(1.,.7,1.);tip=vec3(.8,.1,.75);}
      else if(paint.y>2.5){root=vec3(1.2,.62,.1);tip=vec3(.95,.09,.04);}
      vec4 sum=vec4(0.);
      float px=1.2*fwidth(q.y);
      // The leaf it floats on, then petals from the outside in.
      float pad=length(q*vec2(1.,7.))-.72*open;
      sum=mix(sum,vec4(mix(vec3(.01,.04,.04),vec3(.05,.12,.09),st.x),1.),1.-smoothstep(-px*5.,0.,pad));
      for(int i=0;i<13;i++){
        float k=float(i);
        float row=i<6?0.:i<10?1.:2.;
        float n=i<6?6.:i<10?4.:3.,j=i<6?k:i<10?k-6.:k-10.;
        float a=(j/(n-1.)*2.-1.)*mix(.1,1.38-.34*row,open);
        vec2 v=turn(a)*(q-vec2(.05*sin(a),0.));
        float tall=.56+.07*row,x=v.y/tall;
        float wide=.125*sqrt(max(0.,x*(1.-x)))*(1.5+x)*1.25;
        float d=abs(v.x)-wide;
        float cover=(1.-smoothstep(-px,0.,d))*step(0.,x)*step(x,1.);
        vec3 c=mix(root,tip,smoothstep(.05,.8,x))*(.55+.17*row+.22*x);
        c*=.86+.25*smoothstep(-.03,.03,v.x);
        c*=1.-.35*smoothstep(-.03,0.,d);
        sum=mix(sum,vec4(c,1.),cover);
      }
      sum.rgb+=root*.55*bell(9.*length(q-vec2(0.,.12)))*open;
      gl_FragColor=vec4(sum.rgb,sum.a*alpha);
    `,
    },
  );
  // A flock leaves the crown. Every bird has a reflection in the same place,
  // and it is never the same animal: crows over blue butterflies, swallows
  // over owls.
  sheet(
    w,
    14 * 6,
    10,
    6,
    /* glsl */ `
    int bird=idx/6,part=idx%3;
    int side=(idx/3)%2;
    readFields(bird*97+int(flock.y)*31);
    float k=float(bird);
    vec4 X=A,Y=B;
    float wait=.09*k+.25*abs(X.w);
    float t=max(0.,flock.x-wait);
    // They come from beyond one edge of the picture, rise through the crown and
    // leave by the other: none sits, and none is made or unmade in view.
    float go_=mod(flock.y,2.)<.5?-1.:1.;
    float run=-2.25-.3*abs(X.z)+.66*t;
    float over=sat((run+1.2)/2.4);
    vec2 q=vec2(stage.x+go_*run,.3+.34*Y.x+.22*sin(pi*over)+.06*(X.y)+.05*sin(1.7*t+k));
    vec2 way=normalize(vec2(go_,.22*pi*cos(pi*over)*step(.001,over)*step(over,.999)/2.4+.085*cos(1.7*t+k)/.66));
    // While a title is up they fly low, under its letters.
    if(q.y>.3)q.y=mix(q.y,.3+(q.y-.3)*sat((roost.y-.3)/.65),roost.x);
    float m=arrived(q,side);
    kind=m<.5?turning[side].x:turning[side].y;
    bool butterfly=kind>1.5&&kind<2.5,owl=kind>2.5;
    float size=butterfly?.034+.012*Y.w:owl?.06:.043+.008*Y.w;
    if(owl&&bird%4!=0)size=0.;
    // Strokes painted from recorded fliers: a butterfly, a small bird for the
    // crows and swallows, a dove for the owls. The body rises and falls with them.
    int row=butterfly?0:owl?2:1;
    float rate=butterfly?1.43:owl?.73:2.07;
    vec3 beat_=beatOf(row,rate*t+fract(.618*k));
    // now and then the birds hold their wings out and glide
    float go=butterfly?1.:owl?.8:.55+.45*sin(1.3*t+k);
    vec2 stroke=mix(vec2(.15),beat_.xy*(butterfly?1.:owl?.65:.6),go);
    float span=part==0?1.:-1.;
    vec2 dir=normalize(way+vec2(.11*cos(2.3*t+2.*k),.15*cos(1.7*t+k)));
    // Local frame: x along the body, y up, z to the side.
    vec3 v;
    float along=st.x,chord=st.y*2.-1.;
    if(part<2){
      float reach=along*(butterfly?1.15:1.35);
      float a=mix(stroke.x,stroke.y,along);
      v=vec3(chord*(butterfly?1.:.62)-(butterfly?0.:.38*along*along),reach*sin(a),reach*cos(a)*span);
    }else v=vec3((along-.5)*(butterfly?1.1:2.1),0.,chord*(butterfly?.09:owl?.36:.44));
    // Seen from above, so that both wings are always there and the head leads:
    // a raised wing shows shorter and a little swept back.
    vec2 flat2=(v.x-.3*abs(v.y))*dir+v.z*vec2(-dir.y,dir.x);
    q.y+=.55*size*beat_.z*go;
    q+=flat2*size;
    p=onScreen(q,side)+vec3(0.,0.,.03+.001*k+(part==2?.0005:0.));
    alpha=glass(q);
    paint=vec3(float(part),k,sin(stroke.x));
  `,
    {
      order: 8,
      code: yearGLSL + BEATS_GLSL + 'uniform vec4 flock;uniform vec2 roost;varying float kind;',
      material,
      fragmentCode: 'varying float kind;',
      fragment: /* glsl */ `
      float u=st.x,v=st.y*2.-1.;
      float px=1.3*fwidth(v)+.004;
      vec3 c;
      float d;
      bool body=paint.x>1.5;
      if(kind>1.5&&kind<2.5){
        // A blue morpho: two lobes to a wing, black at the rim.
        vec2 p=vec2(u,v);
        float fore=length((p-vec2(.5,.36))*mat2(.86,.5,-.5,.86)*vec2(1.,1.75))-.56;
        float hind=length((p-vec2(.34,-.42))*vec2(1.25,1.3))-.44;
        d=min(fore,hind);
        c=mix(vec3(.04,.3,1.15),vec3(.25,.85,1.5),smoothstep(.0,.7,u+.25*v))*(.75+.5*paint.z);
        float vein=abs(sin(9.*atan(v,u+.12)));
        c*=.62+.38*smoothstep(0.,.25,vein);
        float rim=smoothstep(-.17,-.07,d);
        c=mix(c,vec3(.012,.012,.03),rim);
        c+=vec3(1.)*step(.6,rim)*smoothstep(.8,.95,abs(cos(13.*atan(v,u))))*.6;
        if(body){d=length(vec2((u-.5)*2.,v))-.95;c=vec3(.02,.015,.02);}
      }else if(kind>2.5){
        // An owl in the light of the harvest moon.
        float edge=.92*pow(max(0.,1.-u),.33);
        float finger=.1*abs(sin(u*20.))*smoothstep(.25,.9,u);
        d=max(-v-edge*(.72+.3*u)+finger,v-.62*edge);
        c=mix(vec3(.34,.2,.12),vec3(.95,.72,.5),.5+.5*sin(v*13.+3.*u));
        if(body){
          vec2 p=vec2((u-.5)*2.,v);
          d=min(length((p-vec2(-.1,0.))*vec2(1.2,1.))-.8,length((p-vec2(.62,.15))*vec2(2.1,1.))-.8);
          c=mix(vec3(.9,.68,.48),vec3(.35,.2,.12),smoothstep(-.6,.7,v+.3*sin(p.x*30.)));
          c=mix(c,vec3(1.6,1.,.2),1.-smoothstep(.1,.16,length((p-vec2(.74,.3))*vec2(2.1,1.))));
        }
      }else{
        // Crows in winter, swallows in spring.
        float swallow=step(.5,kind);
        float edge=pow(max(0.,1.-u),mix(.42,.8,swallow));
        float finger=mix(.16,.05,swallow)*abs(sin(u*17.))*smoothstep(.3,1.,u);
        d=max(-v-edge*.95+finger,v-.5*edge);
        c=mix(vec3(.012,.014,.03),mix(vec3(.02,.06,.22),vec3(.5,.42,.4),smoothstep(.1,-.5,v)*.4),swallow);
        c+=vec3(.07,.1,.2)*bell(9.*(v-.4*edge))*(1.+paint.z);
        if(body){
          vec2 p=vec2((u-.5)*2.,v);
          float tail=mix(.42,.95,swallow*step(.25,abs(v)));
          d=min(length((p-vec2(.12,0.))*vec2(1.25,1.))-.72,max(abs(v)-.2-.6*sat(-p.x-.4),max(p.x,-p.x-tail)));
          d=min(d,max(abs(v-.08)-.25*(1.-p.x),max(.72-p.x,p.x-.99)));
          c=mix(c,vec3(.75,.4,.3),swallow*smoothstep(0.,-.5,v)*.8);
        }
      }
      gl_FragColor=vec4(c,alpha*(1.-smoothstep(-px,px*.3,d)));
    `,
    },
  );
}
