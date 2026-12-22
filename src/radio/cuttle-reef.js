import { backdrop, sheet } from './stage.js';
import { uniform } from '../world.js';
import { random } from '../random.js';
import { normals } from './ocean.js';
import { cast } from './cuttle-skin.js';

// How far apart the grounds lie.
export const span = 14.5;
export const ground = -1.35;

// Four grounds in a row, for ever: a coral garden, the chequered floor of a
// sunken ballroom, its star tiles, and a bed of pebbles.
const grounds = /* glsl */ `
uniform vec4 plan,dent;
uniform vec4 places[${cast}],moods[${cast}],airs[${cast}];
const float SPAN=${span.toFixed(1)},GROUND=${ground.toFixed(2)};
int kindAt(float x){int n=int(floor(x/SPAN+.5))%4;return int(plan[(n+4)%4]+.5);}
vec3 deep(){return mix(vec3(.004,.05,.11),dye[0]*.06,.3);}
vec3 veil(vec3 c,vec3 p){
  float far=max(0.,distance(p,cameraPosition)-8.);
  float k=1.-exp(-.062*far-.0011*far*far);
  vec3 lit=deep()+vec3(.0,.1,.19)*smoothstep(-2.,9.,p.y+.2*far);
  return mix(c*mix(vec3(1.),vec3(.55,.9,1.),sat(.05*far)),lit,k);
}
float net(vec2 p){
  p+=.2*sin(p.yx*2.3+.4*swift);
  float a=1.-abs(sin(p.x*1.9+1.5*sin(p.y*1.3+.27*swift)));
  float b=1.-abs(sin(p.y*1.7+1.6*sin(p.x*1.2-.23*swift)+1.));
  return pow(a,6.)+pow(b,6.)+4.*pow(a*b,3.);
}
// The nearest seed: its cell, the way to it, and how close the next one is.
vec2 cellOf(vec2 p,out vec2 to,out float gap){
  vec2 n=floor(p),f=p-n,who=n;
  float one=9.,two=9.;
  to=vec2(0.);
  for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){
    vec2 g=vec2(float(i),float(j)),c=n+g;
    vec2 d=g+.15+.7*vec2(hash21(c+3.7),hash21(c.yx+71.3))-f;
    float q=dot(d,d);
    if(q<one){two=one;one=q;to=d;who=c;}else if(q<two)two=q;
  }
  gap=sqrt(two)-sqrt(one);
  return who;
}
// Folds of a brain coral.
float folds(vec2 p){
  p+=.35*vec2(noise(p*1.1),noise(p.yx*1.1+7.));
  float a=noise(p*2.1)*6.+noise(p*4.3+3.)*2.4;
  return .5+.5*sin(a*3.4+1.2*sin(p.x*3.+p.y));
}
vec3 coralDye(float k){
  k=fract(k);
  vec3 c=mix(vec3(.95,.22,.3),vec3(1.,.52,.14),smoothstep(.0,.25,k));
  c=mix(c,vec3(.55,.16,.72),smoothstep(.25,.5,k));
  c=mix(c,vec3(.1,.52,.5),smoothstep(.5,.75,k));
  c=mix(c,vec3(.85,.7,.25),smoothstep(.75,1.,k));
  return mix(c,dye[k<.4?1:2],.25);
}
// Color of the ground, how it leans, and how wet it shines.
vec3 bedAt(vec2 q,float soft,out vec2 lean,out float gloss,out vec3 glow){
  int kind=kindAt(q.x);
  lean=vec2(0.);gloss=.1;glow=vec3(0.);
  vec3 c;
  if(kind==0){
    vec2 to;float gap;
    vec2 bent=q+.55*(vec2(noise(q*.9+salt),noise(q.yx*.9+7.))-.5)+.16*vec2(noise(q*3.1),noise(q.yx*3.1));
    vec2 who=cellOf(bent*.74,to,gap);
    float h=hash21(who+salt),h2=hash21(who.yx+salt+9.);
    // Colonies of a kind grow together, with a stranger here and there.
    float hue=.5*noise(q*.16+salt)+.08*h+.3*step(.95,h2);
    float edge=smoothstep(.0,.22,gap);
    lean=-to*(1.7-.6*edge);
    // The garden is quiet: it is the stage, not the play.
    vec3 base=mix(mix(vec3(.52,.38,.52),vec3(.33,.3,.55),smoothstep(.05,.28,hue)),vec3(.12,.38,.42),smoothstep(.3,.5,hue));
    base=mix(base,vec3(.66,.5,.32),smoothstep(.56,.75,hue))*(.62+.26*h2);
    if(h<.36){
      float f=folds(q*1.35+who*3.);
      c=base*mix(.62,1.,smoothstep(.2,.75,f));
      c=mix(c,vec3(1.,.93,.75)*.6,.16*smoothstep(.75,1.,f)*soft);
      lean+=.5*soft*vec2(f-.5,.5-f);
    }else if(h<.66){
      vec2 t2;float g2;
      vec2 cup=cellOf(q*7.,t2,g2);
      float d=length(t2);
      float open=.5+.5*sin(.8*swift+6.*hash21(cup)+q.x);
      c=mix(base*.62,base,smoothstep(.05,.25,g2));
      c=mix(c,mix(vec3(1.,.95,.7),dye[2],.5),soft*bell((d-.2-.06*open)*14.)*.16);
      c=mix(c,base*.6,soft*smoothstep(.16,.06,d));
      lean+=.8*t2*soft;
    }else{
      // Anemones: fingers that lean with the swell, each with a light at its tip.
      vec2 swell=.3*vec2(sin(1.1*swift+1.3*q.x+q.y),cos(.9*swift+1.7*q.y));
      vec2 t2,t3;float g2,g3;
      cellOf(q*6.4,t2,g2);
      vec2 tip=cellOf(q*6.4+swell+vec2(.0,.35),t3,g3);
      c=base*mix(.3,.62,smoothstep(.0,.4,g2));
      float d=length(t3);
      vec3 hot=mix(mix(base*1.3,dye[2],.45),vec3(1.,.96,.85),.25);
      c=mix(c,base*.8,smoothstep(.46,.3,d)*soft);
      c=mix(c,mix(base*1.12,hot,.75*beat(int(12.*hash21(tip)))),smoothstep(.27,.16,d)*mix(.5,1.,soft));
      lean+=.7*t3*soft;
    }
    c*=mix(.3,1.,edge);
    gloss=.12;
  }else if(kind==1){
    vec2 t=q/.98+vec2(.5,.12),id=floor(t),f=fract(t)-.5;
    float dark=mod(id.x+id.y,2.);
    float h=hash21(id+salt);
    vec2 r=abs(f);
    float rim=max(r.x,r.y);
    float vein=fbm(q*1.3+h*31.);
    float line=bell((vein-.5-.04*h)*34.)+.6*bell((fbm(q*2.6+h*9.+4.)-.46)*40.);
    c=dark>.5?vec3(.035,.06,.085)+line*vec3(.09,.12,.14):vec3(.6,.57,.5)*(.84+.3*vein)-line*vec3(.2,.17,.1);
    lean=.11*(vec2(h,hash21(id.yx+4.))-.5);
    lean+=f/max(rim,.01)*smoothstep(.455,.5,rim)*.6*soft;
    c*=1.-.82*smoothstep(.474,.49,rim)*soft;
    // It was a dance floor once. The music still finds the tiles.
    float lane=floor(12.*hash21(id+salt+2.));
    float on=sat(1.7*(pluck[int(lane)]-.13))*step(.42,hash21(id.yx+7.));
    glow=ramp(lane/11.)*on*(.35+.65*smoothstep(.5,.1,rim))*(dark>.5?.55:.3);
    gloss=.75;
  }else if(kind==2){
    vec2 t=q/1.72,id=floor(t),f=fract(t)-.5;
    vec2 a=abs(f);
    float s1=max(a.x,a.y),s2=(a.x+a.y)*.7071;
    float star=min(s1,s2),ring=max(s1,s2);
    vec2 g=abs(fract(t+.5)-.5);
    float corner=max(min(max(g.x,g.y),(g.x+g.y)*.7071),0.);
    float h=hash21(id+salt);
    c=vec3(.86,.83,.72);
    if(star<.355)c=vec3(.02,.2,.3)+.12*dye[0];
    if(star<.27)c=mix(dye[1],vec3(.9,.5,.2),.3)*.85;
    if(star<.19)c=vec3(.9,.86,.74);
    if(ring<.13)c=dye[2]*.85;
    if(ring<.075)c=vec3(.03,.1,.2);
    if(corner<.13)c=dye[0]*.75+.03;
    if(corner<.075)c=vec3(.95,.72,.3);
    float cut=min(min(min(abs(star-.355),abs(star-.27)),min(abs(star-.19),abs(ring-.13))),min(abs(ring-.075),min(abs(corner-.13),abs(corner-.075))));
    float seam=1.-smoothstep(.006,.014,cut);
    c=mix(c,vec3(.95,.74,.36),seam*soft);
    c=mix(c,vec3(.45,.48,.46),.3)*(.6+.3*noise(q*3.+h*7.));
    // A ring of light runs outward through the stars with every low note.
    float run=bell(3.*(fract(length(q-places[0].xz)*.16-.34*travel)-.5));
    glow=mix(dye[2],vec3(1.,.8,.4),.4)*seam*soft*(.15+1.5*run*mass.x);
    lean=.08*(vec2(noise(q*2.),noise(q.yx*2.+5.))-.5);
    gloss=.85;
  }else{
    vec2 to;float gap;
    vec2 who=cellOf(q*1.75,to,gap);
    float h=hash21(who+salt),edge=smoothstep(.02,.2,gap);
    vec2 dir=vec2(cos(h*6.3),sin(h*6.3));
    float band=.5+.5*sin(dot(q,dir)*(9.+14.*h)+3.*noise(q*3.)+h*20.);
    vec3 stone=mix(vec3(.62,.55,.47),vec3(.12,.14,.2),step(.55,h));
    stone=mix(stone,mix(vec3(.3),coralDye(h*3.7),.5)*.6,step(.62,fract(h*7.)));
    c=mix(stone,stone*.35+.4*vec3(.8,.76,.66),step(.6,fract(h*13.))*smoothstep(.62,.75,band)*soft);
    c*=.78+.4*noise(q*22.+h*50.);
    lean=-to*2.3*smoothstep(.75,.0,gap);
    c*=mix(.2,.85,edge);
    gloss=.4;
  }
  // Sand lies where two grounds meet, and a little of it everywhere.
  float e=abs(q.x/SPAN-floor(q.x/SPAN+.5));
  vec4 drift=fieldAt(neuralA,field3,8,q*.45);
  float cover=smoothstep(.37,.46,e+.05*(fbm(q*1.1)-.5)*2.+.02*drift.x);
  cover=max(cover,.85*smoothstep(.55,.72,fbm(q*.8+11.+.2*drift.y)));
  // Bare sand where the great one lay.
  vec2 lay=q-dent.xy;lay.y+=.3*dent.w*lay.x;
  cover=max(cover,dent.z*smoothstep(1.12,.9,length(lay/vec2(5.4,1.9))+.25*(noise(q*1.7)-.5)));
  float rip=sin(9.*q.x+4.*noise(q*vec2(.8,1.6))+2.*q.y);
  vec3 sand=vec3(.66,.56,.42)*(.82+.13*rip*soft+.24*noise(q*40.)*soft);
  c=mix(c,sand,cover);
  glow*=1.-cover;
  lean=mix(lean,vec2(.24*rip*soft,.07),cover);
  gloss*=1.-cover;
  return c;
}
// Soft shadows of the animals that swim above it.
float shade(vec2 q){
  float s=1.;
  for(int i=0;i<${cast};i++){
    vec4 a=places[i];
    if(a.y<-9.)continue;
    float yaw=moods[i].w,high=a.y-GROUND;
    vec2 d=q-a.xz-vec2(.35,-.3)*high+.45*a.w*vec2(cos(yaw),-sin(yaw));
    d=vec2(cos(yaw)*d.x-sin(yaw)*d.y,sin(yaw)*d.x+cos(yaw)*d.y)/a.w;
    float r=length(d/vec2(2.7,1.25));
    s*=1.-(1.-moods[i].z)*.72*smoothstep(1.15,.35,r);
  }
  return s;
}
const vec3 KEY=vec3(-.42,.82,.38);
`;

export function seabed(w, bed, ensemble, seed) {
  // The coral garden or the ballroom comes first, never two alike in a row.
  const rng = random(seed ^ 0x51ab3);
  const order = [
    [0, 1, 3, 2],
    [1, 0, 2, 3],
    [0, 2, 3, 1],
  ][Math.floor(3 * rng())];
  w.uniforms.plan = uniform(order);
  const parent = bed;
  bed.add(
    backdrop(
      w,
      `${grounds}
      vec3 sky(vec3 ray,vec2 xy){
        vec3 o=cameraPosition;
        float t=(GROUND-o.y)/min(ray.y,-.0001);
        // Above the ground there is only water and light.
        vec3 c=deep()+vec3(.0,.1,.19)*smoothstep(-.35,.3,ray.y);
        if(ray.y<0.&&t<70.){
          vec3 p=o+ray*t;
          float soft=1.-smoothstep(9.,24.,t);
          vec2 lean;float gloss;vec3 glow;
          vec3 base=bedAt(p.xz,soft,lean,gloss,glow);
          vec3 n=normalize(vec3(lean.x,1.,lean.y));
          float light=sat(dot(n,normalize(KEY)));
          float wet=net(p.xz*.8)*smoothstep(26.,6.,t);
          vec2 mid=(p.xz-o.xz+vec2(0.,8.))*vec2(1.,.9);
          float pool=.12+1.3*exp(-.05*dot(mid,mid));
          c=base*(vec3(.1,.17,.24)+vec3(1.25,1.12,.9)*light*light*(.62+.55*wet)*shade(p.xz)*pool);
          vec3 h=normalize(normalize(KEY)-ray);
          c+=gloss*vec3(.75,.95,1.)*(.55*pow(sat(dot(n,h)),60.)+.1*pow(1.-sat(-dot(ray,n)),4.));
          c+=glow*.85;
          c=veil(c,p);
        }
        // Shafts lean in from the top left.
        float a=xy.x*.9+xy.y*.42;
        float s=noise(vec2(a*3.1+.06*o.x,.21*swift))*noise(vec2(a*8.3+.1*o.x,.33*swift+4.));
        c+=vec3(.1,.34,.4)*s*smoothstep(-.7,1.1,xy.y-.25*xy.x)*(.5+.4*lightLevel.y);
        return c;
      }`
    )
  );
  const near = `
    ${grounds}
    // One of an endless row of places, the nearest to the camera.
    float along(float step,float n){
      float x=step*id;
      return x+n*step*floor((cameraPosition.x-x)/(n*step)+.5);
    }
  `;
  const lit = `
    vec3 lightOn(vec3 c,vec3 n,float shine){
      vec3 v=normalize(cameraPosition-at);
      float d=sat(.25+.8*dot(n,normalize(KEY)));
      float wet=net(at.xz*.8+.5*at.y);
      float off=at.x-cameraPosition.x;
      c*=vec3(.07,.13,.2)+vec3(1.2,1.08,.9)*d*d*(.7+.45*wet)*(.45+.6*exp(-.025*off*off));
      c+=shine*pow(sat(dot(n,normalize(v+normalize(KEY)))),40.);
      return veil(c,at);
    }
  `;
  // Boulders of brain coral and tube sponges, where a garden grows.
  sheet(
    w,
    46,
    44,
    30,
    `
    float x=along(1.31,46.);
    float h=hash21(vec2(x,salt)),h2=hash21(vec2(salt,x)),h3=hash21(vec2(x+5.,salt));
    int kind=kindAt(x);
    float z=-7.6-7.*h2;
    x+=.8*(h-.5);
    float a=st.x*tau,k=st.y;
    float size=(kind==0?1.:.55)*(kind==0||kind==3?1.:0.);
    if(h<.6){
      // A boulder, a little lower than it is wide.
      float r=(.75+1.1*h2)*size;
      float b=.5*pi*k;
      p=r*vec3(sin(b)*cos(a),.82*cos(b),sin(b)*sin(a));
      p*=1.+.13*sin(3.*a+h*9.)*sin(b);
      paint=vec3(h*5.,0.,1.);
    }else{
      float r=(.17+.13*h2)*size,tall=(1.1+1.7*h2)*size;
      // Up the outside, over the lip and down the inside.
      float up=min(1.,k/.72),in1=smoothstep(.72,.8,k);
      float y=tall*(up-.55*smoothstep(.76,1.,k));
      float R=r*(.62+.75*up*up+.08*sin(9.*up+h*7.))*(1.-.3*in1);
      p=vec3(R*cos(a),y,R*sin(a));
      p.x+=.28*tall*(h3-.5)*up*up+.03*sin(swift+x)*up;
      paint=vec3(h*7.+.2,1.,1.-.93*in1);
    }
    p+=vec3(x,GROUND-.06,z);
    if(size==0.)p=vec3(0.,-60.,0.);
  `,
    {
      parent,
      code: near,
      fragmentCode: grounds + normals + lit,
      fragment: `
      vec3 n=viewNormal(at);
      vec3 c;
      if(paint.y<.5){
        float f=folds(vec2(at.x+at.y,at.z-.6*at.y)*1.5+paint.x);
        c=mix(vec3(.3),coralDye(paint.x),.7)*mix(.6,1.05,smoothstep(.2,.75,f));
      }else c=coralDye(paint.x)*(.78+.2*sin(st.x*tau*9.+2.*noise(st*vec2(9.,14.))))*paint.z;
      gl_FragColor=vec4(lightOn(c,n,.12),1.);
    `,
    }
  );
  // Sea fans stand across the current.
  sheet(
    w,
    22,
    18,
    18,
    `
    float x=along(2.7,22.);
    float h=hash21(vec2(x,salt+3.)),h2=hash21(vec2(salt+3.,x));
    int kind=kindAt(x);
    float size=(1.5+1.5*h2)*(kind==0?1.:kind==3?.8:0.);
    float a=(st.x-.5)*2.7,r=pow(st.y,.8);
    p=size*vec3(r*sin(a),r*cos(a)*.95+.02,.1*sin(3.*a+h*5.));
    p.z+=.16*r*r*sin(.8*swift+x+1.5*a);
    p+=vec3(x+h,GROUND-.05,-8.-6.*h2);
    paint=vec3(h*4.1,a,r);
    if(size==0.)p=vec3(0.,-60.,0.);
  `,
    {
      parent,
      code: near,
      fragmentCode: grounds + normals + lit,
      fragment: `
      float a=paint.y,r=paint.z;
      float rim=1.+.1*sin(9.*a+paint.x)+.05*sin(23.*a);
      if(r>.93*rim)discard;
      // Ribs that fork as they climb, and a fine lace between them.
      float n=9.*pow(2.,floor(1.+2.6*r));
      float rib=abs(fract(a*n/2.7+.4*noise(vec2(a*6.,r*7.)))-.5);
      float lace=min(abs(fract(r*24.+2.*noise(vec2(a*13.,r*9.)))-.5),rib);
      if(rib>.17&&lace>.13+.1*r)discard;
      vec3 c=coralDye(paint.x)*(rib<.17?1.2:.75);
      gl_FragColor=vec4(lightOn(c,viewNormal(at),.05),1.);
    `,
    }
  );
  // What is left of the ballroom: fluted columns, some of them broken.
  sheet(
    w,
    20,
    72,
    26,
    `
    float x=along(2.9,20.);
    float h=hash21(vec2(x,salt+8.));
    int kind=kindAt(x);
    float row=mod(id,2.);
    float a=st.x*tau,k=st.y;
    float tall=h>.42?9.:1.3+3.*h;
    float r=.52*(1.-.02*tall*k);
    r*=1.-.075*pow(abs(sin(a*8.)),.6)*step(.09,k)*step(k,.97);
    r+=.2*smoothstep(.09,.05,k)-.06*bell((k-.06)*60.);
    float y=tall*min(1.,k/.97);
    y+=(h>.42?0.:.3*sin(a+h*20.)+.12*sin(3.*a))*smoothstep(.3,1.,k);
    if(k>.98)r=0.;
    p=vec3(x+r*cos(a),GROUND+y-.05,-8.6-4.6*row+r*sin(a));
    paint=vec3(h,a,tall*k);
    if(kind!=1&&kind!=2)p=vec3(0.,-60.,0.);
  `,
    {
      parent,
      code: near,
      fragmentCode: grounds + normals + lit,
      fragment: `
      float grow=smoothstep(.45,.7,fbm(vec2(paint.y*2.4+paint.x*9.,paint.z*2.1)+.35*bell(paint.z*.8)));
      vec3 c=vec3(.7,.66,.56)*(.72+.4*fbm(vec2(paint.y*5.,paint.z*4.)));
      c=mix(c,mix(vec3(.1,.22,.12),coralDye(paint.x*3.),.35)*.6,.75*grow);
      gl_FragColor=vec4(lightOn(c,viewNormal(at),.1),1.);
    `,
    }
  );
}
