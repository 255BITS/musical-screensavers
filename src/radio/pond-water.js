import * as T from 'three';
import { batch, scatter, sheet } from './stage.js';
import { normals } from './ocean.js';
import { land } from './pond-tale.js';
import { writtenGLSL } from './pond-words.js';

const { half, lip, rise, step } = land;
const f = (x) => x.toFixed(3);

// Two ponds, one above the other, and the stream and the falls between them.
export const placeGLSL = /* glsl */ `
uniform vec4 mark,scene;
uniform vec4 drops[10],crash[2];
const float R=${f(half)},LIP=${f(lip)},RISE=${f(rise)},STEP=${f(step)};
// mark: angle, how closed, handedness, now. scene: hour, moon, level, trigrams.
float surf(float y){return y>LIP?RISE:0.;}
vec2 home(vec2 p){return vec2(p.x,p.y>LIP?p.y-STEP:p.y);}
vec2 track(vec2 p){return vec2(p.x,p.y+scene.z*STEP)+salt;}
float bank(float y){float n=y/7.1;return mix(3.2,8.1,exp(-n*n*n*n));}
// Everything has two lights, for the hour of the day.
// It is never day here: the last brass of the evening, or the moon.
vec3 lamp(float hour){return mix(vec3(.98,.86,.66),vec3(.5,.7,1.08),hour);}
vec3 airy(float hour){return mix(vec3(.04,.075,.085),vec3(.022,.048,.1),hour);}
const vec3 above=vec3(-.46,.52,.72);
// Around the sign there are two waters, wound into one another by the turning.
float hourAt(vec2 p){
  if(mark.y<=0.)return scene.x;
  vec2 q=home(p);
  float a=mark.x-mark.z*1.7*log(1.+dot(q,q)*.3);
  float d=dot(q,vec2(cos(a),sin(a)))*mark.z;
  return mix(scene.x,smoothstep(-1.7,1.7,d),.92*mark.y);
}
vec3 deepAt(float hour){return mix(vec3(.002,.021,.021)+.009*dye[0],vec3(.0015,.008,.021)+.005*dye[0],hour);}
// Under water the light goes, and the color with it.
vec3 sunk(vec3 c,vec3 at,float hour){
  float d=max(0.,surf(at.y)-at.z);
  return mix(c,deepAt(hour)*1.2,1.-exp(-.42*d));
}
`;

// The bed of the fall: a cliff, and a shoulder worn round and uneven by the water,
// so that the stream bends over it and the lip is no straight line.
const worn = (x) => 0.2 * Math.sin(1.9 * x + 0.6) + 0.13 * Math.sin(4.7 * x + 2.1) + 0.07 * Math.sin(9.1 * x);
const strip = () => {
  // y, z, and how far the wear of the lip moves it.
  const rows = [[-16, 0, 0]];
  for (let y = -12; y < lip - 2; y += 4) rows.push([y, 0, 0]);
  rows.push([lip - 1.2, 0, 0], [lip + 0.05, 0, 0.5], [lip + 0.12, 1.2, 0.5], [lip + 0.2, rise - 1.1, 0.8]);
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * (Math.PI / 2);
    rows.push([lip + 0.25 + 1.35 * (1 - Math.cos(a)), rise - 0.8 * (1 - Math.sin(a)), 1 - 0.4 * (i / 8)]);
  }
  rows.push([lip + 2.6, rise, 0], [lip + 4, rise, 0]);
  for (let y = lip + 8; y < lip + 30; y += 4) rows.push([y, rise, 0]);
  const across = [-17, -8];
  for (let x = -5; x <= 5.01; x += 0.25) across.push(x);
  across.push(8, 17);
  const n = across.length,
    at = [],
    uv = [],
    index = [];
  rows.forEach(([y, z, wear], i) => {
    across.forEach((x, j) => {
      at.push(x, y + wear * worn(x), z);
      uv.push(j / (n - 1), i);
      if (!i || !j) return;
      const k = i * n + j;
      index.push(k - n - 1, k - n, k, k - n - 1, k, k - 1);
    });
  });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(at, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
};

const waves = /* glsl */ `
${placeGLSL}
uniform float glass; // how still the water lies, before a great moment
uniform float moon; // how much of its reflection the water has put together
uniform vec2 thin; // which splashes are only spray
// How fast the water goes here: still in the ponds, quick in the stream.
float haste(float y){return smoothstep(3.6,8.6,abs(y));}
float shoreAt(vec2 h,vec2 q){return bank(h.y)-abs(h.x)+1.5*(noise(q*.62)-.5)+.5*(noise(q*2.1+9.)-.5);}
// How much of the water at a place already belongs to the fall. It begins well above the lip.
float overAt(vec3 p){return p.z<.02?0.:smoothstep(LIP+5.4,LIP+1.5,p.y);}
// A thread of light, no thinner than the screen can hold: beyond that it spreads and dims.
float thread(float x,float sharp,float foot){
  float k=1./sqrt(1.+sq(1.5*sharp*foot));
  return bell(x*sharp*k)*k;
}
// The white water of the plunge, the same on the foot of the wall and on the pool.
float boilAt(vec2 q){return fbm(q*vec2(3.1,2.5)+vec2(.35*sin(clock),1.5*clock)+.9*noise(q*1.3-.8*clock));}
vec3 foamAt(float boil,vec3 sun){return sun*vec3(.4,.5,.54)*(.12+1.25*sq(smoothstep(.22,.85,boil)));}
// Where something fell in, the water stands up white. It is a thing in the air:
// at the foot of the fall it goes on from the pool up the wall.
float crashAt(int i,vec3 p,vec2 q){
  float a=mark.w-crash[i].w;
  if(a<0.||a>3.5)return 0.;
  float r=length(p-crash[i].xyz),edge=.25+1.6*(1.-exp(-1.5*a));
  if(r>edge+2.2)return 0.;
  float ragged=fbm(q*3.4+vec2(a,-a))-.5;
  float k=bell((r-edge+ragged)*2.4)+.8*smoothstep(edge+.1,.0,r+ragged)*exp(-1.1*a);
  k=sat(k*1.4)*exp(-.95*a)*smoothstep(.2,.55,ragged+.5+.5*exp(-a));
  // A thin crown with holes in it.
  if(thin[i]>0.)k=mix(k,.8*bell((r-edge+ragged)*6.)*exp(-1.3*a)*smoothstep(-.1,.25,noise(q*9.)-.4),thin[i]);
  return k;
}
// In the plunge a splash is churned with the rest, and has thin places.
vec3 churned(float boil,vec3 sun){return sun*vec3(.56,.68,.74)*(.2+.8*smoothstep(.25,.75,boil));}
// Rings run out from everything that touches the surface.
vec2 rings(vec2 p){
  vec2 sum=vec2(0.);
  for(int i=0;i<10;i++){
    float age=mark.w-drops[i].z;
    if(age<0.||age>4.)continue;
    vec2 d=p-drops[i].xy;
    float r=length(d),x=r-1.25*age-.1;
    if(abs(x)>.9)continue;
    sum+=d/max(r,.05)*drops[i].w*sin(11.*x)*exp(-5.*x*x)*exp(-.95*age)*smoothstep(0.,.25,r)*smoothstep(0.,.55,age);
  }
  return sum;
}
`;

export function water(w) {
  const geometry = strip();
  // The bed, the depth and the banks. The fish are drawn over it.
  batch(w, geometry, 1, '', {
    order: -50,
    fragmentCode: waves + writtenGLSL,
    material: { depthWrite: false },
    fragment: /* glsl */ `
    vec2 p=at.xy,h=home(p),q=track(p);
    float hour=hourAt(p),foot=max(length(dFdx(q)),length(dFdy(q)));
    float over=overAt(at),pour=0.;
    vec3 sun=lamp(hour),c=vec3(0.),veil=c;
    if(over>0.){
      // Water falls in strands which tear and join. They are drawn out of the
      // stream above and run without a break over the lip: v is the way down.
      float t=clock*2.1,v=at.z+max(0.,p.y-LIP-.7);
      float bend=q.x+.2*noise(vec2(q.x*2.4,v*.5+.6*t));
      float strand=.62*noise(vec2(bend*3.4,v*.26+t*.62))+.38*noise(vec2(bend*8.3+5.,v*.34+t*.8));
      float fine=mix(noise(vec2(bend*17.,v*.45+t)),.5,smoothstep(.008,.035,foot));
      float white=smoothstep(.2,1.,strand*.78+.36*fine+.08*mass.x);
      veil=mix(deepAt(hour)*1.6+.03*sun,sun*vec3(.3,.385,.42),white*white);
      veil+=sun*vec3(.5,.62,.68)*sq(sq(white))*.16;
      // The bend of the lip looks at the sky; below it the wall lies in shade.
      veil*=.42+.75*smoothstep(.4,RISE,v);
      // At its foot it goes to pieces.
      // On the pool it is all foam, so the wall begins with foam and tears it further up.
      float low=v<1.9?smoothstep(1.9,.25,v+1.3*smoothstep(0.,.8,v)*noise(vec2(q.x*2.6,v*1.4+t*1.1))):0.;
      if(low>0.){
        float boil=boilAt(vec2(q.x,q.y-1.3*at.z));
        veil=mix(veil,foamAt(boil,sun),low);
        for(int i=0;i<2;i++){
          float k=crashAt(i,at,vec2(q.x,q.y-1.3*at.z));
          if(k>0.)veil=mix(veil,churned(boil,sun),k*low*smoothstep(.12,.6,boil+.3*k));
        }
      }
      pour=smoothstep(0.,.55,over*1.55-1.+strand);
    }
    float brow=LIP+.55+1.3*noise(q*vec2(1.4,.9)+4.)+.35*noise(q*5.);
    if(at.z>.02&&p.y<brow){
      float v=at.z;
      float side=bank(13.)-abs(p.x)+1.1*(noise(vec2(q.x*2.,v*.6))-.5)+.4*(noise(vec2(q.x*7.,v*.5+1.1*clock))-.5);
      // It stands in the pool as wide as the pool is there.
      side=mix(shoreAt(h,q),side,smoothstep(0.,1.1,v));
      // At the brow of the cliff the edge of the fall is the edge of the stream.
      side=mix(side,shoreAt(h,q)-.1,smoothstep(brow-.8,brow,p.y));
      // Beside it a wet cliff in broken courses, with moss on the ledges.
      vec2 r=vec2(q.x*1.9,v*1.1+1.1*noise(vec2(q.x*.9,3.)));
      float crag=fbm(r),lit=fbm(r+vec2(-.07,.12))-crag,ledge=fract(r.y+.8*crag);
      vec3 rock=mix(vec3(.02,.024,.028),vec3(.085,.09,.092),crag)*(.35+.6*ledge)*max(0.,1.+7.*lit);
      rock=mix(rock,mix(vec3(.007,.013,.006),vec3(.03,.04,.014),noise(q*21.+v*17.)),smoothstep(.55,.85,ledge+.5*(noise(r*4.)-.5)));
      rock*=(sun*1.1+airy(hour))*(1.-.6*smoothstep(LIP+.5,LIP+1.7,p.y));
      // Water seeps down it and shines.
      rock+=sun*.035*smoothstep(.66,.9,noise(vec2(q.x*7.,v*.7+.9*clock)))*smoothstep(-2.6,0.,side);
      c=mix(rock,veil,smoothstep(-.15,.4,side)*max(pour,step(p.y,LIP+1.2)));
    }else{
      float s=shoreAt(h,q);
      if(s>-.05){
        float fast=haste(h.y);
        vec4 drift=fieldAt(neuralA,field3,8,q*.42+.06*swift);
        float t=.14*swift;
        // Caustics lie still in the pond and are drawn out by the stream.
        float net=0.;
        // The light comes down in a few places only. Between them the water is black.
        float shaft=1.22*smoothstep(.29,.74,noise(q*.31+.16*drift.xy+vec2(.05,-.03)*swift));
        if(fast<1.&&shaft>0.){
          vec2 a=q*.95+.22*drift.xy;
          float g1=fbm(a+vec2(t,-.6*t)),g2=fbm(a.yx*1.17-vec2(.7*t,t)+.2*drift.zw);
          net=(thread(g1-.49,19.+5.*punch.z,.9*foot)*.62+thread(g2-.49+.03*inflect.x,24.,1.1*foot)*.5)*(1.-fast);
        }
        if(fast>0.&&shaft>0.){
          float go=1.9*clock;
          float g=fbm(vec2(q.x*1.9+.3*drift.x,q.y*.42+go*.6));
          net+=thread(g-.49,13.,1.9*foot)*.4*fast;
        }
        net*=shaft;
        // Round a title the net is the one with the writing in it.
        float hush=0.,word=0.;
        if(wordsTake.z>0.){
          vec3 g=gathered(p);
          net=mix(net,1.75*g.x,g.y);
          hush=g.z;
          word=g.y;
        }
        float deepness=smoothstep(.1,2.4,s);
        // Stones on the bottom show in the shallows. Further out it is too deep.
        vec3 bed=vec3(.09,.1,.07);
        if(deepness<1.){
          vec2 cell=q*3.1;
          float stone=noise(cell)*.6+noise(cell*2.3+4.)*.4;
          vec3 stony=mix(vec3(.3,.27,.17),vec3(.12,.2,.15),noise(q*1.7))*(.45+1.1*smoothstep(.25,.75,stone)*(.6+.8*noise(cell*5.)))*.55;
          bed=mix(stony,bed,smoothstep(.8,1.,deepness));
        }
        // Ink hangs in it. The two wind it up as they close.
        float r=length(h);
        vec2 wound=turn(-mark.z*mark.y*step(p.y,LIP)*4.6*exp(-.3*r))*h+q-h;
        float ink=fbm(wound*.62+.13*drift.xy+vec2(.03,.04)*swift);
        float mottled=.3+1.9*sq(smoothstep(.26,.72,ink));
        c=mix(bed*(.4*sun+.4*airy(hour)),deepAt(hour)*mottled,.45+.5*deepness);
        // Round a title the water lies deep and still, by day as by night, and
        // the word has one light from its first letter to its last.
        c=mix(c,vec3(.004,.036,.05)*mottled,.72*hush);
        vec3 shine=mix(sun*mix(vec3(.05,.23,.2),vec3(.055,.14,.2),hour)*(.4+.6*deepness),vec3(.15,.52,.45),word);
        c+=shine*net*(.3+.3*mass.z+.3*lightLevel.y);
        c*=mix(1.,.5,smoothstep(3.6,8.6,length(h*vec2(.8,1.1)))*(1.-fast));
        // Contact with the bank.
        c*=.55+.45*smoothstep(0.,.5,s);
        c+=sun*.07*bell((s-.06-.05*sin(1.3*clock+6.*noise(q*1.3)))*26.);
        // What the white one sheds is light, what the black one sheds is ink.
        float swirl=mark.y*step(p.y,LIP)*exp(-.055*r*r)*(1.-.9*word);
        float vein=bell(9.*(ink-.47));
        c*=1.-.72*swirl*(1.-hour)*smoothstep(.62,.36,ink);
        c+=swirl*hour*vec3(.05,.1,.15)*(vein+.35*smoothstep(.5,.72,ink));
      }
      if(s<.06){
        // Moss, worn to gravel at the water.
        float bump=fbm(q*2.1),near=smoothstep(0.,-.7,s);
        float slope=fbm(q*2.1+vec2(-.09,.1))-bump;
        float tuft=noise(q*19.),tuft2=noise(q*19.+vec2(-.5,.6));
        vec3 moss=mix(vec3(.008,.014,.007),vec3(.036,.046,.018),smoothstep(.3,.75,bump)+.4*(tuft-.5));
        moss*=.8+1.1*(tuft2-tuft)*(1.-smoothstep(.02,.05,foot));
        vec2 g=q*5.2,cell=floor(g);
        float best=.3,tone=.5;
        // The gravel lies along the water only.
        if(s>-1.1){best=9.;for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){
          vec2 o=cell+vec2(i,j);
          vec2 d=o+.2+.6*vec2(hash21(o),hash21(o+37.))-g;
          float k=dot(d,d);
          if(k<best){best=k;tone=hash21(o+71.);}
        }}
        vec3 gravel=mix(vec3(.03,.032,.034),vec3(.1,.095,.085),tone)*(1.25-1.7*best);
        vec3 ground=mix(gravel*(.35+.65*smoothstep(-.02,-.2,s)),moss,near*smoothstep(-.35,.2,bump-.55+near*.5));
        ground*=sun*(1.05+4.4*slope)+airy(hour)*.8;
        ground*=.42+.58*smoothstep(-3.4,-.2,s)*1.;
        c=mix(ground,c,smoothstep(-.03,.05,s));
      }
      c=mix(c,veil,pour*smoothstep(-.05,.35,s));
    }
    gl_FragColor=vec4(max(c,vec3(0.)),1.);
  `,
  });
  // The skin of the water, over the fish: light, rings, foam and the moon.
  batch(w, geometry, 1, '', {
    order: 3,
    fragmentCode: waves + writtenGLSL,
    material: { transparent: true, depthWrite: false, premultipliedAlpha: true },
    fragment: /* glsl */ `
    vec2 p=at.xy,h=home(p),q=track(p);
    if(at.z>.02&&at.z<RISE-.02)discard;
    float s=shoreAt(h,q);
    if(s<0.)discard;
    float over=overAt(at);
    if(over>.97)discard;
    float hour=hourAt(p),fast=haste(h.y),foot=max(length(dFdx(q)),length(dFdy(q)));
    vec3 sun=lamp(hour),c=vec3(0.);
    float cover=0.;
    vec2 ring=rings(p)*(1.-glass);
    vec4 sway=fieldAt(neuralB,field3,8,q*.8+vec2(.1,.13)*swift);
    // Each ring has a bright face and a dark one.
    float face=dot(ring,normalize(vec2(-.6,.8)));
    c+=sun*vec3(.4,.56,.6)*sq(max(0.,face))*.8;
    cover+=.42*sat(-face);
    vec2 lean=(.05*sway.xy+.09*ring)*(1.-.9*glass);
    float ripple=fbm(q*vec2(1.5,2.6)+vec2(.17,-.21)*swift+lean*3.);
    float skin=thread(ripple-.53,26.,2.*foot);
    // Round a title they are the threads with the writing in them.
    vec3 lamp_=sun;
    float word=0.;
    if(wordsTake.z>0.){
      vec3 g=gathered(p);
      skin=mix(skin,2.1*g.x,g.y);
      lamp_=mix(sun,vec3(.9,.95,1.),g.y);
      word=g.y;
    }
    c+=lamp_*mix(vec3(.2,.33,.36),vec3(.4,.66,.62),word)*skin*(.16+.2*mass.z)*(1.-.6*fast)*(1.-.85*glass);
    if(scene.y>0.||moon>0.){
      // The moon lies on the water. The dragon takes it for a pearl.
      float hit=0.;
      for(int i=0;i<2;i++){float a=mark.w-crash[i].w;hit=max(hit,smoothstep(0.,.3,a)*exp(-.9*a)*step(length(home(crash[i].xy)),2.));}
      // It never travels. It lies here in splinters, on one ripple and the next,
      // until the water is quiet enough to put them together, and goes the same way.
      float whole=smoothstep(0.,1.,moon)*(1.-.62*min(1.,1.3*hit))*(1.-mark.y),go=1.-whole;
      vec2 m=h+lean*(.12+.55*go);
      float r=length(m),disc=0.;
      if(r<3.4&&moon>0.){
        // It is light and no thing: every facet of the water that leans the right
        // way shows a piece of it. Three trains of ripples are laid over one another,
        // so that where they agree it is bright, and nowhere has it an edge.
        vec3 lit=vec3(0.);
        float soft=.035+.6*go;
        for(int i=0;i<3;i++){
          float k=float(i);
          vec2 o=m;
          if(go>0.){
            vec2 e=vec2(h.x*(1.3+.5*k)+7.*k,h.y*(4.2+1.9*k)+(.5+.22*k)*clock*(k==1.?-1.:1.));
            o+=go*vec2(1.5,1.1)*(vec2(noise(e),noise(e+31.))-.5)*(1.+.35*k);
          }
          float d=length(o);
          lit[i]=smoothstep(1.+soft,1.-soft,d)*(1.-.3*d*d*(1.-go));
        }
        disc=(lit.x+lit.y+lit.z)/3.;
        // Broken light gathers on the crests.
        // They are short, of every length, and cross one another.
        if(go>0.&&disc>.01){
          vec2 w1=vec2(h.x*2.6+.7*h.y,h.y*9.+.9*clock),w2=vec2(h.x*4.4-1.2*h.y+3.,h.y*16.-1.1*clock);
          float crest=smoothstep(.36,.78,.62*noise(w1+1.4*sway.xy)+.38*noise(w2+1.4*sway.zw)+.22*(disc-.5));
          disc=mix(disc,disc*(.05+1.75*crest*crest),min(1.,1.5*go));
        }
        // Its seas: one dark country with bays in the north and west, bright south.
        float seas=0.;
        if(whole>.1&&disc>.01){
          vec2 c_=turn(-.5)*m+.16*(vec2(fbm(m*2.3+3.),fbm(m*2.3+17.))-.5);
          seas=bell(length((c_-vec2(-.5,.08))*vec2(2.7,1.9)))+.9*bell(length(c_-vec2(-.24,.46))*3.)
            +.85*bell(length((c_-vec2(.24,.36))*vec2(2.9,3.6)))+.8*bell(length(c_-vec2(.46,.1))*3.9)+.5*bell(length(c_-vec2(-.16,-.3))*3.8)+.6*bell(length(c_-vec2(-.02,.2))*3.4);
          seas=smoothstep(.1,1.5,seas+.7*(fbm(m*3.4+1.)-.5))*smoothstep(.1,.8,whole);
        }
        vec3 pearl=mix(vec3(.62,.66,.68),vec3(.16,.23,.35),.8*seas);
        disc*=smoothstep(0.,.6,moon)*(1.-.85*mark.y);
        // The dark of the pond stays in it, and the threads on its skin.
        disc=min(disc,1.);
        pearl*=.8+.5*noise(m*4.3+9.)*noise(m*1.7+2.)+.5*(ripple-.5);
        c=mix(c,pearl*(.86+.2*lightLevel.x),.86*disc);
        cover=max(cover,.74*disc);
      }
      c+=vec3(.2,.34,.6)*whole*(.3*exp(-1.25*max(0.,r-1.))+.1*bell((r-1.02)*4.))*(1.-disc);
      // Its light breaks up on the ripples further out.
      float shard=thread(ripple-.5,9.,2.*foot)*exp(-.24*r*r);
      c+=vec3(.5,.68,.95)*shard*.22*moon*(1.-disc);
      // Stars, held by the still water.
      vec2 cell=floor(q*2.4),d=fract(q*2.4+lean*.7)-.5-.7*(vec2(hash21(cell),hash21(cell+19.))-.5);
      float bright=hash21(cell+5.);
      float star=step(.72,bright)*bell(length(d)*mix(44.,20.,sq(sq(bright))))*(.4+.6*sin(1.7*clock+40.*hash21(cell+3.)));
      c+=vec3(.7,.82,1.)*max(0.,star)*mix(.4,1.5,sq(sq(bright)))*scene.y*(1.-disc)*(1.-fast);
    }
    // Foam: long threads in the stream, a boil under the falls.
    float boil=.5,plunge=at.z<.02?smoothstep(LIP-4.,LIP-2.6,p.y):0.;
    if(plunge>0.)boil=boilAt(q);
    if(fast>0.||plunge>0.){
      float go=2.6*clock;
      float thread_=fbm(vec2(q.x*3.2+.5*sway.x,q.y*.55+go*.55));
      float froth=.5*smoothstep(.55,.8,thread_)*fast;
      // The boil is as wide as the fall and has an uneven shore.
      float far=LIP-p.y+1.5*(noise(vec2(q.x*1.1,.35*clock))-.5)+.7*max(0.,abs(p.x)-2.2);
      float foot_=p.y<LIP+.6?smoothstep(3.1,.1,far):0.;
      if(foot_>0.||froth>0.){
        if(plunge<=0.)boil=boilAt(q);
        froth=max(froth,smoothstep(.95-.75*foot_,1.2-.55*foot_,boil+.2*mass.x*foot_)*smoothstep(0.,.1,foot_));
        froth=max(froth,smoothstep(.62,1.,foot_));
        c=mix(c,foamAt(boil,sun),froth);
        cover=max(cover,mix(.8,1.,foot_)*froth);
      }
    }
    // Where something fell in, the water stands up white.
    for(int i=0;i<2;i++){
      float k=crashAt(i,at,q);
      if(k<=0.)continue;
      k*=mix(1.,smoothstep(.12,.6,boil+.3*k),plunge);
      c=mix(c,mix(sun*vec3(.56,.68,.74),churned(boil,sun),plunge),k);
      cover=max(cover,k);
    }
    c*=smoothstep(0.,.3,s);
    // White water thins out along the rocks; it is not cut off by them.
    if(plunge>0.){
      float rim=mix(1.,smoothstep(0.,.75,s+.7*(boil-.5)),plunge);
      c*=rim;
      cover*=rim;
    }
    // It goes over into the fall.
    gl_FragColor=vec4(max(c,vec3(0.)),sat(cover))*(1.-smoothstep(.25,.95,over));
  `,
  });
}

// Boulders along both banks, on the sills of the falls and in the stream.
export function stones(w) {
  batch(
    w,
    new T.SphereGeometry(1, 32, 19),
    128,
    /* glsl */ `
    float upper=floor(id/64.),k=mod(id,64.);
    readFields(int(k));
    float side=mod(k,2.)*2.-1.,g=fract(k*.6180339+.31*A.x),y,x,size_;
    if(k<30.){
      y=-10.4+23.*(floor(k*.5)+.5+.5*B.y)/15.;
      x=side*(bank(y)+.25+.5*C.x);
      size_=.34+.62*g*g+.12*A.z;
    }else if(k<36.){
      // Shoulders of the falls.
      y=LIP-.1-.75*floor((k-30.)*.5)+.3*A.y;
      x=side*(bank(13.)+.8+.33*floor((k-30.)*.5)+.2*C.x);
      size_=.95+.15*B.x;
      // One stands back on the sill, the others in the pool: none hangs in the air.
      if(k<32.)y=LIP+1.15;else y-=.25;
    }else if(k<42.){
      y=6.4+1.05*(k-36.);
      x=side*(1.7+.8*g);
      size_=.24+.2*g;
    }else{
      // Along the top of the cliff and its foot.
      float n=floor((k-42.)*.5),row=mod(n,2.);
      x=side*(bank(13.)+1.+.62*n+.2*C.x);
      y=LIP+mix(-.35,.5,row)+.15*A.y;
      size_=.62+.4*g;
    }
    vec3 q=normalize(position),e=normalize(cross(q,vec3(.31,.2,.93)));
    float a=k*2.4+salt;
    vec3 form=size_*vec3(1.12+.2*A.w,.86,.62);
    vec3 q1=normalize(q+.06*e),q2=normalize(q+.06*cross(q,e));
    q*=lump(q,a)*form;q1*=lump(q1,a)*form;q2*=lump(q2,a)*form;
    nor=normalize(cross(q1-q,q2-q));
    q.xy=turn(a)*q.xy;nor.xy=turn(a)*nor.xy;
    y+=upper*STEP;
    p=q+vec3(x,y,surf(y)+.02*size_);
    paint=vec3(a,size_,q.z/size_);
  `,
    {
      order: 4,
      code:
        'varying vec3 nor;' +
        placeGLSL +
        /* glsl */ `
        // Broken rock: planes which the water has rounded where they meet.
        float lump(vec3 q,float a){
          float r=1.;
          for(int i=0;i<8;i++){
            float k=float(i);
            vec3 n=normalize(vec3(sin(1.3*a+2.4*k),cos(2.1*a+1.7*k),.25+sin(.7*a+4.1*k)));
            float d=dot(q,n);
            if(d>.1){
              float cut=(.74+.3*fract(.37*a+.618*k))/d,h=max(0.,.3-abs(cut-r))/.3;
              r=min(r,cut)-.075*h*h;
            }
          }
          return r*(1.06+.24*(noise(q.xy*2.3+a)-.5)+.16*(noise(q.yz*4.7+a)-.5)+.08*noise(q.xy*9.+a));
        }`,
      fragmentCode: 'varying vec3 nor;' + placeGLSL,
      fragment: /* glsl */ `
      vec3 n=normalize(nor);
      vec2 q=home(at.xy)*2.1+paint.x;
      float grain=fbm(q*3.+at.z*2.),fine=noise(q*17.);
      float hour=hourAt(at.xy),up=at.z-surf(at.y);
      // Dry stone is dull and pitted; only what the water reaches is wet.
      float pit=noise(q*9.+at.z*5.),wet=smoothstep(.34,.04,up+.2*(grain-.5));
      n=normalize(n+.5*vec3(grain-.5,fbm(q*3.+7.)-.5,0.)+.38*vec3(pit-.5,noise(q*9.+vec2(40.,at.z*5.))-.5,0.));
      vec3 c=mix(vec3(.035,.04,.045),vec3(.13,.13,.125),grain)*(.7+.35*fine+.3*pit);
      c*=1.-.55*bell(16.*(fbm(q*1.6+vec2(at.z*2.4,3.))-.47));
      float moss=smoothstep(.42,.62,noise(q*1.3)*.6+.5*n.z-.12+.3*(fine-.5))*smoothstep(.08,.3,up);
      c=mix(c,mix(vec3(.008,.016,.007),vec3(.045,.06,.02),fine),.8*moss);
      // A dark wet band, and a thin bright line at the water.
      c*=mix(mix(.75,.32,smoothstep(1.4,2.6,abs(at.y-LIP))),1.,smoothstep(.02,.16,up+.04*(grain-.5)));
      vec3 sun=lamp(hour);
      float key=sat(dot(n,normalize(above)));
      c*=sun*(key*1.5+.06)+airy(hour)*(.5+.5*n.z);
      vec3 v=normalize(cameraPosition-at);
      c+=sun*pow(sat(dot(n,normalize(v+normalize(above)))),22.)*(.015+.16*wet)*(.4+sq(fine))*(1.-moss);
      c+=sun*.09*bell((up-.02)*32.)*fine*smoothstep(1.4,2.6,abs(at.y-LIP));
      gl_FragColor=vec4(c,1.);
    `,
    },
  );
}

const pad = /* glsl */ `
${placeGLSL}
vec3 mooring(float i,float upper){
  float k=mod(i,4.);
  vec2 pivot=vec2(k<2.?-1.:1.,k==0.||k==3.?1.:-1.)*vec2(5.35,2.75);
  float f=ceil(i*.249);
  if(i==0.||i==2.)pivot*=vec2(.93,.92);
  else {
    if(k==1.||k==3.)pivot*=vec2(1.16,1.1);
    pivot+=turn(f*2.49+2.9*k+.12*salt)*vec2(.78+.15*f,0.);
  }
  pivot+=.16*A.xy+.062*vec2(sin(.56*swift+i),cos(.37*swift+i));
  // They make room for the sign.
  pivot*=1.+.1*mark.y*(1.-upper);
  return vec3(pivot+vec2(0.,upper*STEP),upper*RISE+.03+.02*f);
}
`;
export function lilies(w) {
  for (const dark of [true, false])
    sheet(
      w,
      42,
      58,
      dark ? 1 : 12,
      /* glsl */ `
      float upper=floor(id/21.),n=mod(id,21.);
      readFields(int(n));
      float theta=tau*(.02+.94*st.x);
      float r=st.y*(.6+.2*B.w+.13*A.z+.19*sin(n*11.27));
      r*=1.+.045*sin(6.*theta+B.x)+.024*cos(13.*theta);
      float a=theta+n*1.68+.23*D.y+.08*sin(.85*swift+n);
      p=mooring(n,upper)+vec3(vec2(cos(a),sin(a))*r,.051*r*r+.031*r*cos(6.*theta)+.09*sq(sq(st.y))*(.5+.5*sin(3.*theta+n)));
      ${dark ? 'p+=vec3(.16,-.2,-.04);' : ''}
      paint=vec3(A.w,B.y,D.w);
    `,
      {
        code: pad,
        order: dark ? 3.5 : 5,
        fragmentCode: normals + placeGLSL,
        material: dark ? { transparent: true, depthWrite: false } : {},
        fragment: dark
          ? 'gl_FragColor=vec4(0.,.008,.012,.5*smoothstep(1.,.8,st.y));'
          : /* glsl */ `
      float a=tau*(.02+.94*st.x),r=st.y,hour=hourAt(at.xy);
      // Old leaves: eaten through, torn at the rim, black where they rot.
      vec2 leaf=r*vec2(cos(a),sin(a))*3.3+17.*paint.xy;
      float gnaw=noise(leaf),nick=noise(leaf*3.1),eaten=gnaw*.7+.3*nick,rot=noise(leaf*.8+7.);
      if(eaten>.86-.16*sq(r)||r>.93+.07*noise(vec2(a*9.,paint.x*9.)))discard;
      float vein=bell(12.*abs(sin(a*7.+.53*sin(3.*r)))*r);
      float hairs=bell(12.*sin(a*24.+2.3*r));
      float speckle=noise(home(at.xy)*76.);
      vec3 n=viewNormal(at);
      n*=sign(n.z);
      n=normalize(n+vec3(.5*(gnaw-.5),.5*(nick-.5),0.));
      vec3 v=normalize(cameraPosition-at),l=normalize(above);
      vec3 c=mix(vec3(.006,.014,.012),vec3(.032,.062,.036),sat(.1+.3*paint.x+.12*speckle+.4*r));
      c=mix(c,vec3(.075,.012,.014),.75*smoothstep(.5,1.,r+.5*(rot-.5)));
      c*=1.-.75*smoothstep(.6,.8,rot);
      c+=vec3(.028,.04,.026)*(vein+.2*hairs);
      c*=lamp(hour)*(.3+1.1*sat(dot(n,l)))+airy(hour);
      // Wet: the moon runs along the ribs.
      float wet=pow(sat(dot(n,normalize(v+l))),22.);
      c+=lamp(hour)*vec3(.5,.62,.66)*wet*(.16+.22*speckle)*(1.-.5*vein);
      c*=1.-.6*smoothstep(.72,.86-.16*sq(r),eaten);
      gl_FragColor=vec4(c,1.);
    `,
      },
    );
  sheet(
    w,
    4 * 28,
    12,
    9,
    /* glsl */ `
    float upper=floor(id/56.),n=mod(id,56.);
    readFields(int(n));
    float flower=2.*floor(n/28.);
    float petal=mod(n,28.),layer=floor(petal/10.);
    float theta=petal*2.4+salt;
    float grant=beat(int(n));
    float length=.6-.13*layer+.09*E.x;
    float halfWidth=.112+.018*F.w;
    readFields(int(flower));
    float t=st.x,s=st.y*2.-1.;
    float spread=sin(pi*pow(t,.87))*(1.-.35*t);
    float fold=partAt(2.,.26*t+.19*layer,theta/tau);
    float r=length*(.039+t)*(.89+.16*grant+.12*punch.y-.32*t*fold);
    vec2 q=turn(theta)*vec2(r,halfWidth*spread*s);
    float cup=(.42+.38*fold)*sq(t)+.081*sq(s)*spread+.13*layer+.028*grant;
    p=mooring(flower,upper)+vec3(q,.099+cup);
    paint=vec3(layer,grant,F.w);
  `,
    {
      code: pad,
      order: 5,
      fragmentCode: normals + placeGLSL,
      fragment: /* glsl */ `
    float hour=hourAt(at.xy);
    float fold=.62+.52*sat(dot(viewNormal(at),normalize(above)));
    float v=abs(st.y-.5)*2.;
    // Night flowers: black at the heart, garnet, and a dead pale rim.
    vec3 petal=mix(vec3(.012,.001,.004),vec3(.13,.008,.018),smoothstep(.1,.9,st.x));
    petal=mix(petal,vec3(.36,.2,.19),.6*smoothstep(.78,1.15,st.x+.22*v*v));
    petal*=1.-.5*smoothstep(.5,.9,noise(vec2(st.x*5.+9.*paint.z,st.y*4.+paint.x*7.)));
    petal*=.75+.5*noise(vec2(st.y*26.,st.x*2.+7.*paint.z));
    petal*=fold*(.61+.23*paint.y+.081*cos(45.*st.y+st.x)+.069*paint.x);
    gl_FragColor=vec4(petal*(lamp(hour)*.85+airy(hour)),1.);
  `,
    },
  );
}

// Petals ride the surface. The stream takes them, the falls throw them down.
export function petals(w) {
  sheet(
    w,
    110,
    4,
    4,
    /* glsl */ `
    float upper=mod(id,2.),pair=floor(id/2.);
    readFields(int(pair));
    float lane=fract(pair*.61803),t=fract(pair*.7548+.0131*travel+.012*clock*(1.+.4*B.z));
    float y=11.6-22.*t;
    float x=(lane*2.-1.)*(bank(y)-.7)+.35*A.x+.3*sin(.4*swift+pair);
    vec2 q=(st-.5)*vec2(.2,.13);
    q.y*=1.-.5*st.x;
    float a=pair*2.4+.5*sin(.3*clock+pair)+2.*C.x;
    p=vec3(x,y+upper*STEP,upper*RISE+.035+.5*dot(q,q)*8.);
    // The sign keeps its water clear. A petal moves aside whole: it does not stretch.
    vec2 h=home(p.xy);
    float r=length(h),k=mark.y*(1.-upper)*step(r,4.)*(1.-smoothstep(3.,4.,r));
    p.xy+=h/max(r,.1)*k*2.4+turn(a)*q;
    alpha=smoothstep(0.,.05,t)*smoothstep(1.,.95,t)*(1.-.9*k);
    paint=vec3(C.y,lightBand(int(pair)),fract(pair*.37));
  `,
    {
      code: placeGLSL,
      order: 5,
      material: { transparent: true, depthWrite: false },
      fragmentCode: placeGLSL,
      fragment: /* glsl */ `
      vec2 q=st*2.-1.;
      float edge=length(q*vec2(1.,1.))-.95+.22*smoothstep(.5,1.,q.x)*(1.-abs(q.y)*3.);
      float hour=hourAt(at.xy);
      vec3 c=mix(vec3(.16,.012,.02),vec3(.5,.33,.3),sat(st.x+.3*paint.x));
      c*=(.75+.25*q.y)*(lamp(hour)*.8+airy(hour));
      gl_FragColor=vec4(c,alpha*smoothstep(.06,-.06,edge));
    `,
    },
  );
}

// Spray at the foot of the falls, and from whatever jumps or dives.
export function spray(w) {
  scatter(
    w,
    46,
    /* glsl */ `
    float t=fract(id*.618+.16*clock*(.8+.3*A.x));
    p=vec3(6.*(fract(id*.7548)-.5),LIP-.5-1.4*t-.8*fract(id*.37),.1+2.2*t);
    size=.7+1.2*t;
    paint=lamp(scene.x)*vec3(.36,.45,.5);
    alpha=.11*sin(pi*t)*(.7+.6*mass.x);
  `,
    {
      glow: false,
      order: 9,
      code: placeGLSL,
      fragment: 'float k=max(0.,1.-dot(st,st));gl_FragColor=vec4(paint,alpha*k*k);',
    },
  );
  scatter(
    w,
    900,
    /* glsl */ `
    int k=idx%2;
    float age=mark.w-crash[k].w;
    if(age<0.||age>2.2){size=0.;alpha=0.;p=vec3(0.,0.,-99.);}
    else{
      float r=hash21(vec2(id,3.)),a=tau*hash21(vec2(id,11.)),h=hash21(vec2(id,29.));
      vec3 v=vec3((.5+1.9*r)*cos(a),(.5+1.9*r)*sin(a),2.6+4.6*h*(1.-.5*r));
      p=crash[k].xyz+vec3(.2*cos(a),.2*sin(a),0.)+v*age-vec3(0.,0.,4.4*age*age);
      float up=p.z-crash[k].z;
      size=(.009+.03*sq(hash21(vec2(id,41.)))*(1.-.6*r))*(1.+.4*F.x);
      paint=lamp(scene.x)*vec3(.62,.74,.8)*(.6+.6*h);
      alpha=.9*step(0.,up)*smoothstep(2.2,1.2,age);
    }
  `,
    {
      points: true,
      glow: false,
      order: 12,
      code: placeGLSL,
      fragment:
        'float r=dot(st,st);gl_FragColor=vec4(paint*(.55+.8*max(0.,1.-2.5*length(st-vec2(-.25,-.3)))),alpha*(1.-smoothstep(.5,1.,r)));',
    },
  );
}
