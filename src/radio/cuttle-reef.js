import { backdrop, batch, sheet } from './stage.js';
import { uniform } from '../world.js';
import { random } from '../random.js';
import { normals } from './ocean.js';
import { amphora, arch, column, fan, horns, pipes } from './cuttle-garden.js';
import { cast, shade } from './cuttle-skin.js';

// How far apart the grounds lie.
export const span = 14.5;

// Four grounds in a row, for ever: a coral garden, the chequered floor of a
// sunken ballroom, its star tiles, and a bed of pebbles.
const grounds = /* glsl */ `
uniform vec4 plan,dent;
${shade}
const float SPAN=${span.toFixed(1)};
int kindAt(float x){int n=int(floor(x/SPAN+.5))%4;return int(plan[(n+4)%4]+.5);}
// Clear water: turquoise far off, pale and warm where the sun stands.
vec3 water(vec3 ray){
  vec3 c=mix(vec3(.004,.06,.12),vec3(.008,.17,.28),smoothstep(-.5,-.02,ray.y));
  c=mix(c,vec3(.05,.42,.56),smoothstep(-.06,.34,ray.y));
  float sun=sat(dot(ray,normalize(vec3(-.5,.42,-1.))));
  c+=vec3(1.,.8,.45)*(.42*pow(sun,12.)+.05*pow(sun,3.));
  return mix(c,c*(.6+dye[0]),.12);
}
vec3 veil(vec3 c,vec3 p){
  vec3 d=p-cameraPosition;
  float reach=length(d),far=max(0.,reach-10.);
  float k=1.-exp(-.02*far-.0018*far*far);
  return mix(c*mix(vec3(1.),vec3(.8,.98,1.),sat(.05*far)),water(d/reach),k);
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
  return mix(c*c*1.25,dye[k<.4?1:2],.2);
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
    vec3 base=mix(mix(vec3(.62,.36,.5),vec3(.32,.3,.64),smoothstep(.05,.28,hue)),vec3(.08,.42,.46),smoothstep(.3,.5,hue));
    base=mix(base,vec3(.66,.5,.32),smoothstep(.56,.75,hue))*(.82+.4*h2);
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
  cover=max(cover,.5*smoothstep(.66,.8,fbm(q*.6+11.+.2*drift.y)));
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
const vec3 KEY=vec3(-.42,.82,.38);
`;

export function* seabed(w, bed, seed) {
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
        vec3 c=water(ray);
        if(ray.y<0.&&t<70.){
          vec3 p=o+ray*t;
          float soft=1.-smoothstep(12.,30.,t);
          vec2 lean;float gloss;vec3 glow;
          vec3 base=bedAt(p.xz,soft,lean,gloss,glow);
          vec3 n=normalize(vec3(lean.x,1.,lean.y));
          float light=sat(dot(n,normalize(KEY)));
          float wet=net(p.xz*.8)*smoothstep(34.,8.,t);
          vec2 mid=(p.xz-o.xz+vec2(1.,8.))*vec2(.8,.8);
          float pool=.5+.85*exp(-.045*dot(mid,mid));
          float dark=1.;
          for(int i=0;i<${cast};i++)dark*=shadeOf(i,p.xz);
          c=base*(vec3(.13,.22,.27)*(.4+.6*dark)+vec3(1.42,1.18,.84)*light*light*(.66+.6*wet)*dark*pool);
          vec3 h=normalize(normalize(KEY)-ray);
          c+=gloss*vec3(1.,.95,.8)*(.5*pow(sat(dot(n,h)),60.)+.1*pow(1.-sat(-dot(ray,n)),4.))*dark;
          c+=glow*.85;
          c=veil(c,p);
        }
        // Shafts of sun lean in from the top left.
        float a=xy.x*.9+xy.y*.42;
        float s=noise(vec2(a*3.1+.06*o.x,.21*swift))*noise(vec2(a*8.3+.1*o.x,.33*swift+4.));
        c+=vec3(.42,.44,.3)*s*smoothstep(-.7,1.1,xy.y-.45*xy.x)*(.45+.4*lightLevel.y);
        return c;
      }`,
    ),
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
    varying vec3 norm;
    vec3 lightOn(vec3 c,vec3 n,float shine){
      vec3 v=normalize(cameraPosition-at);
      float d=sat(.18+.86*dot(n,normalize(KEY)));
      float wet=net(at.xz*.8+.5*at.y);
      // It is darker down where the things stand.
      float foot=mix(.4,1.,smoothstep(0.,1.1,at.y-GROUND));
      c*=(vec3(.12,.2,.27)*(.75+.25*n.y)+vec3(1.6,1.24,.82)*d*d*(.72+.5*wet))*foot;
      c+=vec3(1.,.95,.8)*shine*pow(sat(dot(n,normalize(v+normalize(KEY)))),36.);
      c+=vec3(.1,.5,.55)*.35*pow(1.-sat(dot(n,v)),3.);
      return veil(c,at);
    }
  `;
  const code = near + 'varying vec3 norm;';
  const look = { parent, code, fragmentCode: grounds + normals + lit };
  // What is common to all that grows: where it stands, how large it is and
  // which way it faces.
  const stand = (step, n, from, depth, seed) => `
    float x=along(${step},${n}.);
    float h=hash21(vec2(x+${seed}.,salt)),h2=hash21(vec2(salt,x+${seed}.)),h3=hash21(vec2(x+${seed + 5}.,salt));
    int kind=kindAt(x);
    x+=${(step * 0.5).toFixed(2)}*(h3-.5);
    float z=-${from}-${depth}*h2;
    float garden=kind==0?1.:kind==3?.85:0.;
  `;
  // Boulders of brain coral.
  sheet(
    w,
    30,
    44,
    26,
    `
    ${stand(1.93, 30, 7.2, '6.5', 1)}
    float a=st.x*tau,b=.5*pi*st.y;
    float r=(.6+.95*h*h)*garden;
    vec3 q=vec3(sin(b)*cos(a),cos(b),sin(b)*sin(a));
    p=r*q*vec3(1.1,.82,1.)*(1.+.1*sin(3.*a+h*9.)*sin(b));
    norm=normalize(q*vec3(1.,1.2,1.));
    paint=vec3(h*5.+h2,r,0.);
    p+=vec3(x,GROUND-.08,z);
    if(garden==0.)p=vec3(0.,-60.,0.);
  `,
    {
      ...look,
      fragment: `
      vec2 q=vec2(at.x+.6*at.y,at.z-.8*at.y)*1.9+paint.x;
      float f=folds(q);
      vec3 n=normalize(norm+.55*vec3(folds(q+vec2(.04,0.))-f,0.,folds(q+vec2(0.,.04))-f)*3.);
      vec3 c=mix(coralDye(paint.x),vec3(.7,.55,.35),.25);
      c*=mix(.42,1.12,smoothstep(.15,.7,f));
      gl_FragColor=vec4(lightOn(c,n,.12),1.);
    `,
    },
  );
  // Stag's horns, sea fans and tube sponges. Two shapes of each, turned and
  // scaled, so that no two seem alike.
  const grown = (base, n, body, fragment) => batch(w, base, n, body, { ...look, fragment });
  for (const k of [0, 1]) {
    yield;
    grown(
      horns(seed + 11 * k),
      9,
      `
      ${stand(5.1, 9, 6.6, '4.6', 20 + k)}
      x+=${(2.5 * k).toFixed(1)};
      float size=(1.15+.8*h)*max(garden,step(.45,h3)*.55);
      mat2 r=turn(h*tau);
      p.xz=r*p.xz;norm=normal;norm.xz=r*norm.xz;
      p*=size;
      p.x+=.02*sin(1.1*swift+x)*uv.x;
      p+=vec3(x,GROUND,z);
      paint=vec3(h*3.3+h2,uv);
      if(size==0.)p=vec3(0.,-60.,0.);
    `,
      `
      vec3 c=coralDye(paint.x)*(.6+.4*noise(st*vec2(26.,9.)+at.xy*9.));
      // Little cups all over, and pale tips where it grows.
      c*=.8+.35*smoothstep(.3,.7,noise(at.xy*21.+at.z*17.));
      c=mix(c,vec3(1.,.9,.72),smoothstep(.72,1.,paint.y)*.85);
      gl_FragColor=vec4(lightOn(c,normalize(norm),.1),1.);
    `,
    );
    grown(
      yield* fan(seed + 5 + 7 * k),
      5,
      `
      ${stand(6.4, 5, 8.2, '5.', 40 + k)}
      x+=${(3.2 * k).toFixed(1)};
      float size=(1.9+1.5*h)*garden;
      float way=h3>.5?1.:-1.;
      p.x*=way;norm=normal*vec3(way,1.,1.);
      p.z+=.13*p.x*p.x+.06*uv.x*uv.x*sin(.8*swift+x+1.6*p.x);
      mat2 r=turn(.7*(h-.5));
      p.xz=r*p.xz;norm.xz=r*norm.xz;
      p*=size;
      p+=vec3(x,GROUND,z);
      paint=vec3(h*4.1+h2,uv);
      if(size==0.)p=vec3(0.,-60.,0.);
    `,
      `
      vec3 c=mix(coralDye(paint.x)*.62,coralDye(paint.x+.05)*1.2,smoothstep(.1,.9,paint.y));
      // Light comes through the outer twigs.
      c+=coralDye(paint.x)*.3*smoothstep(.5,1.,paint.y);
      gl_FragColor=vec4(lightOn(c,normalize(norm),.05),1.);
    `,
    );
    grown(
      pipes(seed + 3 + 13 * k),
      6,
      `
      ${stand(7.7, 6, 6.9, '4.', 60 + k)}
      x+=${(3.8 * k).toFixed(1)};
      float size=(1.1+.9*h)*garden;
      mat2 r=turn(h*tau);
      p.xz=r*p.xz;norm=normal;norm.xz=r*norm.xz;
      p.x+=.16*p.y*p.y*(h3-.5)+.012*sin(swift+x)*p.y;
      p*=size;
      p+=vec3(x,GROUND,z);
      paint=vec3(h*2.7+.1,uv);
      if(size==0.)p=vec3(0.,-60.,0.);
    `,
      `
      float rib=.5+.5*sin(st.x*52.+3.*noise(at.xy*4.));
      vec3 c=mix(coralDye(paint.x+.04*paint.z),vec3(1.,.72,.24),.4)*(.72+.35*rib*noise(at.xy*13.));
      gl_FragColor=vec4(lightOn(c,normalize(norm),.12),1.);
    `,
    );
  }
  // What is left of the ballroom: an arcade three rows deep. Some columns are
  // broken, and an arch stands only where something still holds it.
  const arcade = `
    const float STEP=${(span / 4).toFixed(4)};
    float rowOf(){return mod(id,3.);}
    float lineOf(float row){return -8.8-4.6*row;}
    // The columns stand half a step off, so that an arch frames the middle.
    float post(){float x=STEP*floor(id/3.);return x+12.*STEP*floor((cameraPosition.x-x)/(12.*STEP)+.5)+.5*STEP;}
    float whole(float x,float row){
      int kind=kindAt(x);
      if(kind!=1&&kind!=2)return 0.;
      float h=hash21(vec2(floor(x/STEP+.1),salt+row*7.));
      return h>.3?1.:.18+1.1*h;
    }
    const float THICK=.46,TALL=7.4;
  `;
  const stone = `
    vec3 marble(vec3 q){
      vec3 c=mix(vec3(.86,.76,.6),vec3(.62,.57,.5),smoothstep(.35,.7,fbm(q.xy*1.7+q.z)));
      c*=.8+.34*noise(q.xy*vec2(9.,5.)+q.z*7.);
      // Weed on whatever looks up, and streaks below it.
      float grow=smoothstep(.5,.72,fbm(q.xy*2.3+q.z*1.7+4.)+.22*max(0.,norm.y));
      return mix(c,mix(vec3(.12,.3,.17),coralDye(q.z*.31+.2*q.x),.3)*.62,.7*grow);
    }
  `;
  yield;
  batch(
    w,
    column(),
    36,
    `
    float row=rowOf(),x=post(),fit=whole(x,row);
    float top=.6+5.5*fit;
    norm=normal;
    if(fit<1.&&p.y>top-.4){
      float over=(p.y-top)/2.;
      float jag=top+.35*sin(atan(p.z,p.x)+x)+.16*sin(3.*atan(p.z,p.x)+2.*x);
      if(p.y>jag){p.xz*=sat(1.-over);p.y=jag-.25*sat(over);norm=vec3(0.,1.,0.);}
    }
    paint=vec3(uv.y,p.y,fit);
    p*=THICK;
    p+=vec3(x,GROUND-.06,lineOf(row));
    if(fit==0.)p=vec3(0.,-60.,0.);
  `,
    {
      ...look,
      code: code + arcade,
      fragmentCode: look.fragmentCode + stone,
      fragment: `
      vec3 n=normalize(norm);
      vec3 c=marble(at);
      float shaft=smoothstep(.62,.72,paint.y)*smoothstep(6.15,6.05,paint.y)*step(abs(n.y),.5);
      float leaf=smoothstep(6.3,6.4,paint.y)*smoothstep(7.05,7.,paint.y);
      // Flutes on the shaft and leaves on the bell. The angle follows the
      // outward side of the stone.
      float a=atan(n.z,n.x);
      vec3 side=vec3(-n.z,0.,n.x);
      float g=fract(a*20./tau)-.5;
      c*=1.-shaft*(.5*bell(g*3.4));
      n=normalize(n-shaft*side*g*1.5);
      float l=fract(a*8./tau)-.5,up=(paint.y-6.3)/.75;
      float tip=abs(l)-.46*sqrt(sat(1.-up*up*.8));
      c*=mix(1.,mix(1.15,.45,smoothstep(-.06,.02,tip))*(1.-.35*bell(l*22.)),leaf);
      n=normalize(n-leaf*side*l*1.4);
      // Joints between the drums.
      c*=1.-shaft*.5*bell((fract(paint.y/1.37)-.5)*60.);
      gl_FragColor=vec4(lightOn(c,n,.1),1.);
    `,
    },
  );
  batch(
    w,
    arch(),
    36,
    `
    float row=rowOf(),x0=post(),x1=x0+STEP;
    float left=whole(x0,row),right=whole(x1,row);
    float h=hash21(vec2(floor(x0/STEP+.1),salt+row*3.+2.));
    float from=0.,to=1.;
    if(left<1.&&right<1.)to=0.;
    else if(right<1.)to=.2+.2*h;
    else if(left<1.)from=.62+.2*h;
    else if(h<.25)to=.3+h;
    // The last rings close the broken end.
    float k=mix(from,to,clamp(uv.x*1.1-.05,0.,1.)),shut=step(uv.x,.001)+step(.999,uv.x);
    float t=tau*(uv.y+.125);
    vec2 box=vec2(cos(t),sin(t));
    box*=1./max(abs(box.x),abs(box.y));
    float jag=.02*sin(4.*t+x0*3.)*step(.001,abs(k-step(.5,k)));
    float a=pi*(1.-k-jag),R=.5*STEP;
    vec2 e=vec2(cos(a),sin(a));
    float out1=R-.02+(.2*box.y+.02)*(1.-shut);
    p=vec3(.5*(x0+x1)+out1*e.x,GROUND-.06+TALL*THICK+out1*e.y,lineOf(row)+.29*box.x*(1.-shut));
    vec2 face=abs(box.x)>abs(box.y)?vec2(sign(box.x),0.):vec2(0.,sign(box.y));
    norm=vec3(face.y*e,face.x);
    paint=vec3(k,box);
    if(to<=from)p=vec3(0.,-60.,0.);
  `,
    {
      ...look,
      code: code + arcade,
      fragmentCode: look.fragmentCode + stone,
      fragment: `
      vec3 n=normalize(viewNormal(at)+.6*norm);
      vec3 c=marble(at);
      // Wedges of stone, and a molding along the face.
      float g=fract(paint.x*15.)-.5;
      c*=1.-.55*bell((abs(g)-.5)*26.);
      c*=1.-.4*bell((paint.z-.45)*16.)-.3*bell((paint.z+.6)*18.);
      gl_FragColor=vec4(lightOn(c,n,.08),1.);
    `,
    },
  );
  // The guests left their wine behind.
  batch(
    w,
    amphora(),
    7,
    `
    ${stand(4.9, 7, 5.6, '1.9', 80)}
    float size=(kind==1||kind==2)&&h2>.3?.95+.35*h:0.;
    norm=normal;
    paint=vec3(uv.x,h,p.y);
    // Most have fallen over.
    float lie=h3>.3?1.45:.12;
    p.xy=turn(lie)*p.xy;norm.xy=turn(lie)*norm.xy;
    mat2 r=turn(h2*tau);
    p.xz=r*p.xz;norm.xz=r*norm.xz;
    p=size*p+vec3(x,GROUND+(lie>1.?.3:-.05)*size,z);
    if(size==0.)p=vec3(0.,-60.,0.);
  `,
    {
      ...look,
      fragment: `
      vec3 c=vec3(.78,.36,.17)*(.75+.4*fbm(at.xy*4.+at.z*3.));
      float y=paint.z;
      float belt=smoothstep(.5,.51,y)*smoothstep(.72,.71,y);
      c=mix(c,vec3(.05,.045,.05),belt*max(step(.93,fract((y-.5)*4.6)),step(.3,abs(sin(y*52.)))*.8));
      c=mix(c,vec3(.05,.045,.05),step(.94,y)*step(y,1.2)*.8+smoothstep(.13,.12,y)*.8);
      c=mix(c,vec3(.5,.6,.45),.35*smoothstep(.5,.75,fbm(at.zy*5.)));
      gl_FragColor=vec4(lightOn(c,normalize(norm),.3),1.);
    `,
    },
  );
}
