import * as T from 'three';
import { backdrop, batch, sheet } from './stage.js';

// A terrace of wet marble over the sea, at the hour when the sun is low.
export const ground = -3.8;
export const airGLSL = /* glsl */ `
  uniform vec4 sun;
  uniform vec3 sunHue,airs[3];
  // The sky without its clouds, as everything here reflects it.
  vec3 air(vec3 d,float soft){
    float up=max(d.y,0.),to=sat(dot(d,sun.xyz));
    vec3 c=mix(airs[2],airs[1],smoothstep(0.,.24+.2*soft,up));
    c=mix(c,airs[0],smoothstep(.10,.62,up));
    float near=exp(-9.*(1.-to));
    c+=sunHue*(.26*near+.5*exp(-90.*(1.-to)/(1.+30.*soft)));
    // Behind us are the house and the garden, still in the light.
    float behind=smoothstep(-.2,.9,d.z);
    c=mix(c,mix(airs[1],vec3(1.,.80,.60),.55)*.75,behind*smoothstep(.75,.1,up)*.8);
    vec3 low=mix(airs[0]*.45,vec3(.42,.27,.22)*.8,smoothstep(.1,-.5,d.y))+sunHue*.16*near;
    return mix(c,low,smoothstep(.03+soft,-.03-soft,d.y));
  }
  // What comes from everywhere.
  vec3 fill(vec3 n){return .62*mix(mix(vec3(.50,.36,.30),airs[1],.35),mix(airs[0],airs[1],.55)+.12,.5+.5*n.y)+.16*sunHue*sat(.4-.6*n.z);}
  const vec3 keyWay=vec3(-.42,.70,.58);
`;

export function terrace(w, hall, vary, twice, floorCode) {
  backdrop(
    w,
    airGLSL +
      /* glsl */ `
    float cloud(vec2 p){return fbm(p)+.5*(fbm(p*2.3+7.)-.5);}
    vec3 heaven(vec3 ray){
      vec3 c=air(ray,0.);
      float y=max(ray.y,.0);
      // Long banks of cloud, lit from below.
      vec2 p=ray.xz/(y+.17)*vec2(.62,1.15)+vec2(.02*clock+salt,salt*.37);
      vec4 lay=fieldAt(neuralB,field2,8,p*.4);
      p+=.2*lay.xy;
      float d=cloud(p),below=cloud(p+vec2(sun.x-ray.x,sun.z-ray.z)*.45);
      float thick=smoothstep(.50,.80,d+.05*bell((y-.25)*5.))*smoothstep(.02,.12,y);
      float lit=sat(.55+2.4*(d-below));
      vec3 shade=mix(airs[1],airs[0],.45)*.82,glow=mix(airs[2],sunHue,.45)*1.05;
      c=mix(c,mix(shade,glow,lit*(.45+.55*exp(-2.6*length(ray-sun.xyz)))),thick*.86);
      return c;
    }
    vec3 sky(vec3 ray,vec2 xy){
      vec3 c;
      float side=ray.x/max(.05,-ray.z);
      if(ray.y>0.){
        c=heaven(ray);
        float far=acos(clamp(dot(ray,sun.xyz),-1.,1.));
        float px=fwidth(far)*1.3;
        float disc=smoothstep(sun.w+px,sun.w-px,far);
        vec2 at=(ray.xy-sun.xy)/sun.w;
        c=mix(c,mix(sunHue*1.25,vec3(1.65,1.32,.72),smoothstep(-1.,.5,at.y)),disc);
        c+=sunHue*.55*exp(-9.*max(0.,far-sun.w)/sun.w*.35)*(1.-disc);
      }else{
        // The sea: rows of small waves which show the sky and the sun.
        float t=2.4/max(-ray.y,.004);
        vec2 q=vec2(ray.x,ray.z)*t;
        float fade=exp(-.02*t);
        float swell=fbm(q*vec2(.35,.9)+vec2(.1,.35)*clock)-.5,fine=noise(q*vec2(1.5,5.)+vec2(.3,1.1)*clock)-.5;
        vec3 n=normalize(vec3(.22*swell*fade,1.,(.35*swell+.25*fine)*fade));
        vec3 r=reflect(ray,n);r.y=abs(r.y);
        c=mix(airs[0]*.42+vec3(0.,.035,.05),air(r,.04)*.92,.26+.6*pow(1.-sat(-ray.y),6.));
        float path=exp(-sq((side-sun.x/max(.05,-sun.z))/(.035+.6*-ray.y))*1.6);
        float spark=noise(vec2(side*90.,-90.*log(max(-ray.y,.002))*.4+1.7*clock));
        c+=sunHue*path*(.28+1.6*smoothstep(.56,.85,spark))*(.7+.3*sat(1.-sun.y*2.));
      }
      // Headlands with a small white town.
      for(int i=0;i<2;i++){
        float k=float(i),az=atan(ray.x,-ray.z);
        float x=az*(3.4+k)+k*5.3+salt*.01;
        float where=i==0?smoothstep(-.18,-.62,az)*smoothstep(-2.,-1.2,az):smoothstep(.40,.8,az)*smoothstep(2.1,1.3,az);
        float high=where*(.055+.06*k+.075*fbm(vec2(x*1.3,k*7.))+.007*noise(vec2(x*22.,1.)));
        float edge=ray.y-high;
        if(edge<0.&&ray.y>-.004){
          vec3 land=mix(mix(airs[0],vec3(.16,.20,.17),.5)*.62,airs[2],.34-.1*k+.35*exp(-60.*max(ray.y,0.)));
          vec2 g=vec2(az*70.,(ray.y-.35*high)*96.);vec2 cell=floor(g);
          float home=step(1.02,hash21(cell+k*31.)+noise(vec2(cell.x*.11+k*5.,cell.y*.3)))*step(ray.y,high*.72)*step(.003,ray.y)*step(.35,where);
          vec2 f=fract(g);
          vec3 wall=mix(vec3(.93,.80,.68),airs[2],.25)*(.55+.4*f.x);
          wall=mix(wall,vec3(1.,.72,.3)*1.3,step(.6,hash21(cell+4.))*step(abs(f.x-.5),.18)*step(abs(f.y-.45),.22));
          wall=mix(wall,vec3(.66,.27,.18),step(.62,f.y));
          land=mix(land,wall*.92,home*step(.08,f.x)*step(f.y,.75+.25*hash21(cell+9.)));
          c=mix(c,land,smoothstep(0.,-.0015,edge)*smoothstep(-.004,-.002,ray.y));
        }
      }
      return c;
    }
  `,
  );
  floor(w, hall, vary, floorCode);

  const stone = /* glsl */ `
    vec3 pos=at,v=eyeFor(pos),n=normalize(face);
    float grain=fbm(pos.xy*2.2+pos.z)*.6+.4*noise(pos.xy*13.+pos.z*9.);
    vec3 base=mix(vec3(.80,.72,.64),vec3(.60,.50,.46),smoothstep(.45,.75,grain));
    vec3 c=base*(fill(n)*open.x+vec3(1.,.93,.84)*.42*sat(dot(n,keyWay)))*(.9+.25*grain);
    c+=sunHue*base*.9*pow(1.-sat(dot(n,v)),3.)*sat(.5-n.z)*open.x;
    gl_FragColor=vec4(c,1.);
  `;
  const wall = -6.7,
    count = 39;
  twice(
    batch(
      w,
      new T.CylinderGeometry(1, 1, 1, 20, 26, true),
      count,
      /* glsl */ `
      float v=uv.y,a=uv.x*tau;
      #define VASE(v) (v<.08?.2:v<.14?.13:v<.62?.105+.115*sin(pi*pow((v-.14)/.48,.72)):v<.72?.1:v<.8?.17:v<.9?.115:.19)
      float r=VASE(v),slope=(VASE(min(1.,v+.03))-VASE(max(0.,v-.03)))/.08;
      p=vec3((id-${(count - 1) / 2}.)*.74+cos(a)*r,GROUND+.22+1.02*v,${wall}+sin(a)*r);
      // Where a post stands there is no baluster.
      if(mod(id+.5,8.)<1.)p.y=-99.;
      face=normalize(vec3(cos(a),-slope*.6,sin(a)));
      open=vec2(.55+.45*smoothstep(0.,.3,v)*smoothstep(1.,.75,v),1.);
      lie=vec4(0.);
      if(glass>.5)p.y=2.*GROUND-p.y;
    `,
      { order: 1, code: hall + vary, fragmentCode: hall + vary, fragment: stone },
    ),
  );
  // Rails and posts: boxes.
  const blocks = /* glsl */ `
    vec3 size=vec3(40.,.11,.27),mid=vec3(0.,GROUND+1.33,${wall});
    if(id>.5&&id<1.5){size=vec3(40.,.11,.24);mid.y=GROUND+.11;}
    if(id>1.5){float k=id-2.;size=vec3(.34,.80,.34);mid=vec3((k*8.-19.5+4.)*.74,GROUND+.80,${wall});if(k>4.5){size=vec3(.43,.09,.43);mid=vec3(((k-5.)*8.-15.5)*.74,GROUND+1.66,${wall});}}
  `;
  twice(
    batch(
      w,
      new T.BoxGeometry(2, 2, 2),
      12,
      blocks +
        /* glsl */ `
      p=mid+p*size;
      face=normal;
      open=vec2(.75+.25*step(.5,face.y),1.);
      lie=vec4(0.);
      if(glass>.5)p.y=2.*GROUND-p.y;
    `,
      { order: 1, code: hall + vary, fragmentCode: hall + vary, fragment: stone },
    ),
  );
  // Orange trees in pots, clipped to balls.
  const trees = `vec3 tree(float k){return vec3((k*8.-15.5)*.74,GROUND+1.75,${wall});}`;
  twice(
    batch(
      w,
      new T.SphereGeometry(1, 56, 40),
      5,
      /* glsl */ `
      vec3 n=p;
      float leaf=noise(n.xy*9.+n.z*7.+id*5.)+.6*noise(n.yz*17.+n.x*11.);
      float r=.80*(.90+.16*leaf);
      p=tree(id)+vec3(.03*sin(clock+id),1.42,0.)+n*r;
      face=normalize(n+.35*(vec3(noise(n.xy*14.+id),noise(n.yz*14.+3.),noise(n.zx*14.+6.))-.5));
      lie=vec4(n,leaf);
      open=vec2(.35+.5*leaf,1.);
      if(glass>.5)p.y=2.*GROUND-p.y;
    `,
      {
        order: 2,
        code: hall + vary + trees,
        fragmentCode: hall + vary,
        fragment: /* glsl */ `
      vec3 pos=at,v=eyeFor(pos);
      vec2 g=vec2(atan(lie.z,lie.x)*3.2,asin(clamp(lie.y,-1.,1.))*3.6)+.5*vec2(noise(lie.xy*5.),noise(lie.yz*5.));
      // Single leaves, each with its own slant.
      float dark=0.;vec3 n=normalize(face);
      for(int i=0;i<2;i++){
        vec2 q=turn(.6+float(i))*g*(2.1+float(i)*1.3)+float(i)*3.7,c=floor(q),f=fract(q)-.5;
        f=turn(6.3*hash21(c))*f;
        float leaf=smoothstep(.0,.12,.42-length(f*vec2(1.,2.1)));
        n+=leaf*.5*vec3(f.x,f.y,.3)*(1.-.4*float(i));
        dark=max(dark,leaf*(.6+.4*hash21(c+5.)));
      }
      n=normalize(n);
      vec3 base=mix(vec3(.035,.085,.045),vec3(.15,.29,.10),dark);
      vec3 c=base*(fill(n)*1.2*open.x+vec3(1.,.93,.84)*.6*sat(dot(n,keyWay)));
      c+=sunHue*vec3(.45,.5,.12)*pow(1.-sat(dot(normalize(face),v)),2.)*dark*.55*sat(.6-n.z);
      vec2 o=vec2(atan(lie.z,lie.x)*1.15,lie.y*1.7+.5);
      vec2 cell=floor(o),d=fract(o)-.5-.3*(vec2(hash21(cell),hash21(cell+9.))-.5);
      d.x*=sqrt(max(.05,1.-lie.y*lie.y));
      float fruit=length(d)-.15;
      if(fruit<0.&&hash21(cell+3.)>.35){
        vec3 m=normalize(vec3(d*6.2,.45));
        c=vec3(.98,.42,.06)*(.45*fill(m)+.75*sat(dot(m,keyWay))+.12)+vec3(.5)*pow(sat(dot(m,normalize(v+keyWay))),30.);
      }
      gl_FragColor=vec4(c,1.);
    `,
      },
    ),
  );
  twice(
    batch(
      w,
      new T.CylinderGeometry(1, 1, 1, 28, 20, true),
      10,
      /* glsl */ `
      float k=floor(id*.5),v=uv.y,a=uv.x*tau;
      bool pot=mod(id,2.)<.5;
      float r=pot?(v<.78?.27+.15*v:.44)*step(.001,1.-v)+.3*(1.-step(.001,1.-v)):.055;
      p=tree(k)+vec3(cos(a)*r,(pot?0.:.35)+v*(pot?.52:.7),sin(a)*r);
      face=vec3(cos(a),pot?-.2:0.,sin(a));
      lie=vec4(pot?1.:0.,v,0.,0.);
      open=vec2(.9,1.);
      if(glass>.5)p.y=2.*GROUND-p.y;
    `,
      {
        order: 2,
        code: hall + vary + trees,
        fragmentCode: hall + vary,
        fragment: /* glsl */ `
      vec3 n=normalize(face);
      vec3 base=lie.x>.5?vec3(.62,.27,.16)*(.85+.3*noise(at.xy*9.)):vec3(.20,.13,.08);
      if(lie.x>.5&&lie.y>.76&&lie.y<.80)base*=.5;
      vec3 c=base*(fill(n)+vec3(1.,.93,.84)*.7*sat(dot(n,keyWay)));
      gl_FragColor=vec4(c+sunHue*base*pow(1.-abs(n.z),3.)*.6,1.);
    `,
      },
    ),
  );
}

// Slabs of pale and red marble, still wet. The light of the sun comes through
// the enamel of the cat and lies on them in its colors.
function floor(w, hall, vary, code) {
  sheet(
    w,
    1,
    90,
    60,
    /* glsl */ `
    p=vec3((st.x-.5)*60.,GROUND,mix(9.5,-6.9,st.y));
    p.x*=.2+.8*sq(2.*st.x-1.);
    vec3 way=normalize(vec3(sun.x*.8,.52,sun.z));
    float dark=0.;
    for(int i=0;i<64;i++){
      vec4 k=cell(i*8,0);
      vec3 d=k.xyz-p;
      vec2 off=d.xz-way.xz/way.y*d.y;
      dark+=.24*k.w*exp(-dot(off,off)/(.05+k.w*k.w*.4+.02*d.y));
    }
    open=vec2(1.-exp(-1.5*dark),0.);
    face=way;
  `,
    {
      order: -10,
      code: hall + vary,
      fragmentCode: hall + vary + code,
      material: { transparent: true, depthWrite: true },
      fragment: /* glsl */ `
    vec3 v=normalize(cameraPosition-at);
    vec2 g=turn(.7854)*at.xz*.62,c0=floor(g),f=abs(fract(g)-.5);
    float px=fwidth(g.x)+fwidth(g.y);
    float joint=smoothstep(.5-.012-px,.5,max(f.x,f.y))*(1.-smoothstep(.2,.6,px));
    float odd=mod(c0.x+c0.y,2.),own=hash21(c0+3.);
    vec4 vein=fieldAt(neuralB,field2,8,g*.8+own*9.);
    float line=1.-abs(2.*fbm(g*3.+vein.xy*.5+own*17.)-1.);
    vec3 pale=mix(vec3(.82,.76,.69),vec3(.62,.55,.53),smoothstep(.80,.98,line)),
      red=mix(vec3(.45,.17,.13),vec3(.72,.42,.33),smoothstep(.84,.99,line));
    vec3 base=mix(red,pale,mix(odd,.6,smoothstep(.3,.8,px)))*(.88+.24*own);
    base*=1.-.6*joint;
    // Puddles are mirrors, the rest only shines.
    float wet=smoothstep(.40,.62,fbm(at.xz*.38+salt)+.12*(noise(at.xz*3.)-.5));
    vec3 n=normalize(vec3(.02*(1.-wet)*(vein.x),1.,.02*(1.-wet)*vein.y));
    vec3 r=reflect(-v,n);
    float mirror=(.04+.96*pow(1.-sat(v.y),4.2))*mix(.62,1.,wet)+.10*wet;
    float gone=open.x;
    vec3 c=base*(fill(vec3(0.,1.,0.))*(1.-.45*gone)+sunHue*.52*(1.-.9*gone));
    c=mix(c,c*.72,wet);
    ${code ? 'c+=base*thrown(at,normalize(face))*(1.-gone);' : ''}
    c+=dye[0]*.10*punch.x*bell(2.2*(length(at.xz)-1.-6.*fract(.5*clock)))*exp(-.1*length(at.xz));
    vec3 far=air(r,.03+.12*(1.-wet));
    // What is drawn below shows through by as much as the marble reflects.
    gl_FragColor=vec4(c+far*mirror*.45,1.-mirror*.72);
  `,
    },
  );
}
