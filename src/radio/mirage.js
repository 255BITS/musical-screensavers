import * as T from 'three';
import { uniform } from '../world.js';
import { clamp, mix, smooth, TAU } from '../random.js';
import { studio, backdrop, batch, scatter } from './stage.js';
import { omens } from './dream.js';
import { horizon } from './foresight.js';
import { Voyage, aboard, cycle, inner, layout, outer, spot, touchdown } from './mirage-voyage.js';
import { sortGLSL, sortWords } from './mirage-words.js';
import { flag, lamp, ship, spar, stern } from './mirage-ship.js';
import { harbor, moonWake, ringsGLSL } from './mirage-touch.js';
import { overhead, hazeGLSL, overheadGLSL, sheetGLSL, wavesGLSL } from './mirage-overhead.js';
import { cragsGLSL, landGLSL, moonGLSL } from './mirage-rock.js';

// A picture postcard: a lake, mountains, a planet with a ring. But the ring
// comes down into the lake, and it is water too. The tall ship sails up it,
// round the planet and home again, and brings more ships with every voyage.
// Now and then it has the moon in tow.
const fleet = 6,
  wakes = 44;

// The planet, the ring and the moon are met by the same ray in the sky, in the
// lake and in the ring itself.
const spheres = /* glsl */ `
uniform vec4 globe,moonAt;     // center, radius
uniform vec3 axis,ringDown,ringAcross,sun;
uniform float stand;           // where on the ring the camera is
uniform vec4 splash;           // x, z, seconds since, strength
${sheetGLSL}
const float INNER=${inner.toFixed(2)},OUTER=${outer.toFixed(2)};
// Distance to a ball, or 1e5, and how near its edge the ray goes by.
float meet(vec3 o,vec3 d,vec4 ball,out float near){
  vec3 q=o-ball.xyz;
  float b=dot(q,d);
  vec3 away=q-b*d;
  float r2=dot(away,away);
  near=b<0.?sqrt(r2):1e4;
  float h=ball.w*ball.w-r2;
  if(h<=0.)return 1e5;
  float t=-b-sqrt(h);
  return t>.02?t:1e5;
}
float shadeOf(vec3 at){
  // The planet between a place and the sun, with a soft edge.
  vec3 q=at-globe.xyz;
  float b=dot(q,sun);
  if(b>0.)return 0.;
  return smoothstep(globe.w*1.03,globe.w*.93,length(q-b*sun));
}
bool hides(vec3 at,vec3 eye){
  vec3 d=at-eye;
  float far=length(d),n;
  return meet(eye,d/far,globe,n)<far;
}
// Behind the planet, or on the far side of the water overhead.
bool behind(vec3 at){return overLid(at)||hides(at,cameraPosition);}
`;

const picture = /* glsl */ `
${spheres}
${sortGLSL}
${ringsGLSL}
${wavesGLSL}
${cragsGLSL}
${moonGLSL}
uniform float stillness;       // how flat the lakes lie in a silence
float pixel;                   // the angle of one, taken before any branch
float gone,hazy;               // how far the ray came to a mirror, and how much of the fine light is left in it
vec3 eyeAt;                    // where it set out from there
float spread;                  // how far apart waves throw the rays of two pixels side by side
float grit(vec2 p,float chance,float px){
  vec2 id=floor(p),q=fract(p)-.5;
  float k=hash21(id+salt);
  q-=.6*(vec2(fract(k*71.3),fract(k*331.7))-.5);
  float bright=pow(fract(k*917.),4.);
  float r=.02+.035*bright+.5*px;
  return step(1.-chance,k)*exp(-dot(q,q)/(r*r))*(.25+2.2*bright)*min(1.,.0012/(r*r)+.1);
}
${landGLSL}
vec3 heaven(vec3 d){
  float level=max(1e-4,length(d.xz));
  vec2 way=d.xz/level;
  float az=atan(d.x,-d.z),x=2.62*way.x,y=2.62*max(0.,d.y)/level;
  float t=.128*swift;
  vec2 uv=vec2(az*22.,asin(clamp(d.y,-1.,1.))*22.);
  // Sizes on the picture come from the lens and not from fwidth, which breaks along every
  // line where one pixel looks at the sky and the next one at water.
  float blur=hazy<1.?3.:1.,mote=22.*pixel*blur/max(.3,level);
  float stars=0.;
  if(hazy>.1)stars=grit(uv*1.7,.16,1.7*mote)*1.8+1.1*grit(uv*4.3+7.,.13,4.3*mote);
  stars*=hazy;
  vec3 c=vec3(.0015,.003,.022)+dye[1]*.05;
  // A river of stars across the dark, away from the planet.
  float lane=y*.42-.62-.24*x;
  // Noise round the horizon is read along a circle, so that it has no seam.
  float river=bell(1.5*(lane+.35*noise(way*3.+y+salt)));
  c+=(mix(dye[0],dye[2],noise(way*4.+vec2(y,y*3.)+salt))*.05+.02)*river*(.3+1.4*fbm(way*5.+vec2(1.3*y,3.7*y)+salt));
  c+=stars*(vec3(.75,.85,1.)+.5*dye[2])*(.5+.7*river)*smoothstep(.02,.4,y);
  c+=dye[1]*.5*bell((y-.25)*1.7);
  vec3 dawn=mix(dye[2],dye[0],sat(.38+.2*x+.23*wash.x));
  c+=dawn*(.85*exp(-3.3*y)+.55*bell(5.*y)*bell(x*.55));
  // The curtains of an aurora. The learned field hangs them, the chord moves them.
  vec4 veil=fieldAt(neuralA,field2,8,way*2.6+vec2(-.5*t,salt+2.3));
  vec3 swell=chordAt(.4,.31*x);
  float pleat=az+.035*sin(2.3*y+3.*t)+.03*swell.y*sin(2.3*y);
  float hem=y-.62-.2*veil.x-.16*sin(5.*az+1.31*t)-.12*wash.w;
  float ray=.5+.35*noise(vec2(cos(pleat),sin(pleat))*62.+t)+.3*sin(81.*pleat+2.*veil.z);
  float fall=smoothstep(-.09,.03,hem)*exp(-2.6*max(0.,hem));
  c+=mix(dye[0],dye[1],sat(1.5*hem+.2*veil.z))*fall*ray*(.16+.3*lightLevel.z+.2*sat(veil.w));
  return land(c,dawn,way,az,y,level,blur,veil.w);
}
vec3 planet(vec3 at,float soft_){
  vec3 n=(at-globe.xyz)/globe.w;
  vec2 q=vec2(atan(dot(n,ringAcross),dot(n,ringDown)),dot(n,axis));
  // Round a pole the lines of longitude run together. There the cloud is read from above.
  float cap=smoothstep(.5,.82,abs(q.y)),flow=0.,churn=0.;
  if(cap<1.){
    flow=fbm(vec2(q.x*3.+.02*swift,q.y*13.)+salt);
    churn=fbm(vec2(q.x*7.-.03*swift+2.*flow,q.y*31.+3.*flow)+salt*2.);
  }
  if(cap>0.){
    vec2 top=turn(.02*swift+2.2*q.y)*vec2(dot(n,ringDown),dot(n,ringAcross));
    float over=fbm(top*4.6+salt+3.);
    flow=mix(flow,over,cap);
    churn=mix(churn,fbm(top*11.+2.*over+salt*2.),cap);
  }
  // What a wave smears together is one color.
  churn=mix(churn,.5,.6*smoothstep(.03,.16,soft_));
  float band=.5+.5*sin(19.*q.y+4.6*flow+salt);
  float fine=.5+.5*sin(61.*q.y+7.*churn)*(1.-smoothstep(.015,.06,soft_));
  float light=dot(n,sun);
  vec3 c=mix(dye[2],vec3(1.,.9,.78),.08+.34*band*band)*(.32+.7*churn+.12*fine);
  c=mix(c,mix(dye[1],dye[2],.3)*(.35+.6*churn),.7*smoothstep(.45,.95,.5+.5*sin(11.*q.y+3.*flow+2.*salt)));
  c=mix(c,mix(dye[0],dye[2],.35)*(.3+.6*churn),.5*smoothstep(.62,.95,fine)*band);
  // One storm, older than the lake.
  vec2 eye=(vec2(q.x-.55*sign(globe.x),q.y+.27))*vec2(1.,2.1);
  float storm=length(eye);
  c=mix(c,mix(dye[1],dye[2],.62+.3*sin(38.*storm-1.4*atan(eye.y,eye.x)-.6*swift))*1.1,smoothstep(.2,.14,storm));
  float day=smoothstep(-.12,.75,light);
  c=c*day*1.1+dye[1]*.03*(.4+churn);
  // Thunder on the night side, a bank of cloud for each voice.
  float flash_=0.;
  for(int i=0;i<12;i++){
    float k=float(i),lift=.8-1.6*fract(k*.618+salt),turn_=tau*fract(k*.7548+salt);
    vec3 there=lift*axis+sqrt(1.-lift*lift)*(cos(turn_)*ringDown+sin(turn_)*ringAcross);
    float l=length(n-there);
    flash_+=lightBand(i)*exp(-l*l*22.);
  }
  c+=mix(dye[0],vec3(1.),.45)*(1.-day)*flash_*sq(smoothstep(.2,.85,churn))*.8;
  // The ring throws a hoop of shade over it.
  float s=-dot(n,axis)/dot(sun,axis);
  if(s>0.){
    float r=length(n+s*sun);
    c*=1.-.62*smoothstep(INNER,INNER+.06,r)*(1.-smoothstep(OUTER-.06,OUTER,r))*(.75+.25*sin(43.*r));
  }
  float rim=1.-sat(dot(n,normalize(eyeAt-at)));
  return c+mix(dye[2],dye[0],.4)*pow(rim,3.)*(.12+1.1*day);
}
// The water of the ring. r counts in radii of the planet.
float lanes(float r,float px){
  float soft=1.-smoothstep(.003,.02,px),softer=1.-smoothstep(.012,.07,px);
  float v=.62+.2*(noise(vec2(r*47.,1.))-.5)*softer+.3*(noise(vec2(r*19.,7.))-.5)*(1.-smoothstep(.08,.35,px));
  v+=.12*sin(260.*r)*soft*noise(vec2(r*9.,3.));
  v*=1.-.82*bell((r-1.79)*42.);
  return v*smoothstep(INNER,INNER+.05+min(px,.2),r)*(1.-smoothstep(OUTER-.03-min(px,.2),OUTER,r));
}
vec4 ring(vec3 o,vec3 d,float t){
  vec3 at=o+t*d,q=at-globe.xyz;
  vec2 p=vec2(dot(q,ringDown),dot(q,ringAcross));
  float r=length(p)/globe.w;
  if(r<INNER||r>OUTER)return vec4(0.);
  float px=((t+gone)*pixel*1.2+t*spread)/(globe.w*max(.06,abs(dot(d,axis))));
  float a=atan(p.y,p.x);
  float body=lanes(r,px);
  // Each lane sings one voice, and the light in it runs round with the beat.
  float voice=(r-INNER)/(OUTER-INNER)*12.;
  float song=lightBand(int(voice))*(1.-smoothstep(.3,.5,abs(fract(voice)-.5)));
  float run_=pow(.5+.5*sin(a*2.-1.3*clock+voice),6.);
  vec3 lit=mix(mix(dye[0],dye[2],mix(smoothstep(.2,.9,noise(vec2(r*13.,2.))),.5,smoothstep(.1,.4,px))),vec3(1.,.95,.88),.16);
  float dim=1.-.93*shadeOf(at);
  vec3 c=lit*(.05+.95*body*body)*dim*(.75+.25*abs(dot(axis,sun)))+dye[1]*.05;
  c+=mix(dye[0],dye[2],fract(voice*.5))*song*(.12+.75*run_)*(.25+.75*dim);
  float cover=min(1.,.25+1.1*body)*.95;
  // Close by it is a river: waves, sparks of ice, and the planet upside down.
  float close=(1.-smoothstep(9.,46.,t+gone))*(1.-smoothstep(.012,.03,spread));
  if(close>0.){
    float reach=r*globe.w;
    // Counted from the camera, so that the seam is on the far side.
    float flow=(mod(a-stand+pi,tau)-pi+stand)*globe.w*1.62+1.1*clock;
    vec4 wave=fieldAt(neuralB,field3,8,vec2(reach*.55,flow*.21));
    float e=.05+.6*(t+gone)*.002;
    float h0=noise(vec2(reach*2.1,flow*.8))+.5*noise(vec2(reach*5.3,flow*2.3)+wave.x),
      hx=noise(vec2((reach+e)*2.1,flow*.8))+.5*noise(vec2((reach+e)*5.3,flow*2.3)+wave.x),
      hy=noise(vec2(reach*2.1,(flow+e)*.8))+.5*noise(vec2(reach*5.3,(flow+e)*2.3)+wave.x);
    vec3 radial=normalize(q-axis*dot(q,axis)),run2=cross(axis,radial);
    vec3 n=normalize(axis*sign(dot(axis,-d))-(.1+.05*mass.x)*close*((hx-h0)*radial+(hy-h0)*run2)/e);
    vec3 m=reflect(d,n);
    float none,hit=meet(at,m,globe,none);
    float glance=pow(1.-abs(dot(d,n)),3.);
    vec3 mirror=mix(vec3(.004,.007,.03)+dye[1]*.1,dye[0]*.3,sat(.5-m.y));
    if(hit<1e4){
      vec3 k=(at+hit*m-globe.xyz)/globe.w;
      float y=dot(k,axis);
      mirror=mix(dye[2],vec3(1.,.9,.8),.4)*(.6+.3*sin(19.*y+salt))*smoothstep(-.18,.55,dot(k,sun))+dye[1]*.04;
    }else mirror+=mix(dye[2],dye[0],.4)*.5*bell((none/globe.w-1.)*5.);
    vec3 deep=mix(dye[1]*.07,lit*.26,body*body)*(.3+.7*dim);
    vec3 water=deep+mirror*(.34+.66*glance)+lit*dim*.4*smoothstep(1.02,1.36,h0)*body;
    vec2 cell=vec2(reach*9.,flow*9.);
    float k=hash21(floor(cell)+3.);
    float ice=step(.93,k)*bell(11.*length(fract(cell)-.5-.5*(vec2(fract(k*31.),fract(k*77.))-.5)))*(.3+4.*pow(.5+.5*sin(400.*k+3.*clock),8.));
    water+=(lit+.3)*ice*(1.-smoothstep(4.,17.,t+gone))*(.3+dim+2.*punch.z);
    water+=mix(dye[0],dye[2],fract(voice*.5))*song*(.1+.6*run_)*(.5+.5*body);
    c=mix(c,water,close*.85);
    cover=mix(cover,.97*smoothstep(INNER,INNER+.02,r)*(1.-smoothstep(OUTER-.01,OUTER,r)),close);
  }
  vec3 bare=c;
  float open=cover;
  sorted(c,cover,r,a,spread>0.?min(px,.03):px,lit,body,dim);
  // In broken water the ice that a title is made of is only a pale trace, not single grains.
  float broken=.8*smoothstep(.03,.14,px)*step(1e-4,spread);
  c=mix(c,bare,broken);
  cover=mix(cover,open,broken);
  // Foam where it goes down into the lake.
  if(at.y<1.6){
    float grain=1.-smoothstep(.04,.16,(t+gone)*pixel);
    float heave=noise(vec2(at.x*.7+.5*clock,3.))*.45+noise(vec2(at.x*2.1-.8*clock,8.))*.33+noise(vec2(at.x*5.7+clock,1.3*clock))*.3;
    float crown=.15+1.5*heave*heave;
    float spray=noise(vec2(at.x*3.1+at.y*1.3,at.y*4.2-2.2*clock))*.55+mix(.5,noise(vec2(at.x*8.3-at.y*3.,at.y*10.-3.4*clock)),grain)*.45;
    float foam=smoothstep(crown,crown*.1,at.y)*smoothstep(.28,.72,spray+.35*(1.-at.y/crown));
    c=mix(c,mix(vec3(1.,.96,.9),lit,.3)*(.32+.4*spray)*(.35+.65*dim),.85*foam);
  }
  return vec4(c,cover);
}
// Put the planet, its ring and the moon in front of c, as far as \`end\`.
vec3 things(vec3 c,vec3 o,vec3 d,float end,float moon){
  float near,edge;
  float t=meet(o,d,globe,near);
  vec3 lit=mix(dye[2],vec3(1.,.9,.8),.3);
  float out_=max(0.,near/globe.w-1.);
  float free_=smoothstep(.75,1.5,end/max(1.,dot(globe.xyz-o,d)));
  c+=lit*(.24*exp(-11.*out_)+.075*exp(-2.6*out_))*free_*smoothstep(-.05,.4,dot(normalize(globe.xyz-o),d));
  float a=dot(globe.xyz-o,axis)/dot(d,axis);
  float hit=min(t,end);
  if(t<end){
    vec3 p=planet(o+t*d,((t+gone)*pixel+t*spread)/globe.w);
    float px=(t+gone)*pixel*1.4+.5*t*spread;
    c=mix(p,c,smoothstep(globe.w-px,globe.w,near));
  }
  if(moon>.5){
    float m=meet(o,d,moonAt,edge);
    if(m<hit){
      vec3 n=(o+m*d-moonAt.xyz)/moonAt.w;
      float px=(m+gone)*pixel*1.4+.5*m*spread,low=smoothstep(2.6,1.,moonAt.w);
      vec3 face=moonFace(n,normalize(mix(sun,sun+vec3(0.,.1,-.75),low)),.9*shadeOf(o+m*d),low);
      c=mix(face,c,smoothstep(moonAt.w-px,moonAt.w,edge));
      hit=m;
    }
  }
  if(a>.02&&a<hit){
    vec4 r=ring(o,d,a);
    c=mix(c,r.rgb,r.a);
  }
  return c;
}
// All that a ray meets from o on. mirrored: it has already been thrown back by the water overhead.
vec3 world(vec3 ray,vec3 o,bool mirrored){
  float moon=mirrored?1.:0.;
  if(ray.y>=-.0004)return things(heaven(ray),o,ray,1e5,moon);
  float t=o.y/-ray.y;
  vec2 at=o.xz+t*ray.xz;
  // The lake. The learned waves run in it, and flatten to a mirror far away.
  float way=t+gone,far=1./(1.+.035*way);
  // The one seen overhead does without the learned waves: they cost a look-up.
  vec4 wave=vec4(0.);
  if(!mirrored)wave=fieldAt(neuralB,field3,8,at*vec2(.13,.21)+vec2(.02*swift,.05*swift)+salt);
  float foot=way*pixel/max(.004,-ray.y);
  float fine=1.-smoothstep(.15,.9,foot);
  vec3 swell=chop(at,foot,wave.xy);
  float seen=smoothstep(.4,5.,-ray.y/pixel);
  // The lake holds its breath with the song.
  vec2 g=swell.xy*(.075+.03*strain().x+.02*lens.w)*mix(.2,1.,far)*(1.-.8*stillness)*seen;
  if(splash.w>0.){
    vec2 r=at-splash.xy;
    float l=length(r),ripple=(l-3.1*splash.z)*1.5;
    g+=r/max(l,.1)*sin(4.*ripple)*exp(-ripple*ripple*.35)*splash.w*.3*exp(-.4*splash.z)*fine;
  }
  vec3 n=normalize(vec3(-g.x,1.,-g.y*1.6));
  vec3 m=reflect(ray,n);
  m.y=abs(m.y)+.002;
  m=normalize(m);
  vec3 sent=vec3(at.x,0.,at.y);
  float before=gone,sharp=hazy,even=spread;
  spread+=(.06+.02*strain().x)*mix(.2,1.,far)*(1.-.8*stillness);
  gone=way;eyeAt=sent;hazy*=.05+.3*stillness;
  vec3 mirror=things(heaven(m),sent,m,1e5,1.);
  gone=before;eyeAt=o;hazy=sharp;spread=even;
  float glance=.12+.88*pow(1.-sat(dot(-ray,n)),3.);
  vec3 c=(vec3(.002,.004,.02)+dye[1]*.035+dye[0]*.012)*(1.+.5*wave.y)+mirror*mix(.42,.95,glance);
  // Sparks on the crests, more of them with the treble, in the road of light
  // that leads to the ring.
  float road=bell((at.x-mix(0.,globe.x,sat(-at.y/70.)))*.13*mix(1.,.5,sat(t/60.)));
  float glint=smoothstep(.66,.84,mix(.5,swell.z,seen)+.05*wave.z);
  c+=mix(dye[2],vec3(1.,.95,.85),.4)*glint*(.04+.3*road)*(.35+1.1*lightLevel.w)*(.35+.65*fine);
  c+=dye[0]*.06*lightLevel.y*glint*fine;
  // Mist where the far shore meets it.
  c=mix(c,mix(dye[2],dye[0],.38)*.3,.4*smoothstep(60.,500.,t));
  // No hard edge between water and sky: the last lines of it go over into the air.
  float brink=smoothstep(3.5,0.,-ray.y/pixel);
  if(brink>0.)c=mix(c,heaven(normalize(vec3(ray.x,.0005,ray.z))),brink);
  if(!mirrored)c=rings(c,sent,mix(dye[2],vec3(1.,.95,.88),.6),fine);
  return things(c,o,ray,t,moon);
}
${overheadGLSL}
${hazeGLSL}
vec3 sky(vec3 ray,vec2 xy){
  pixel=length(fwidth(ray))*.75;
  gone=0.;hazy=1.;spread=0.;eyeAt=cameraPosition;
  if(lidWay.w>0.){
    float k=dot(ray,lid.xyz),t=lid.w/max(k,1e-5);
    // Where the lake lies nearer, the two waters have a shore between them.
    if(k>1e-4&&(ray.y>=0.||t<cameraPosition.y/-ray.y))
      return things(haze(overhead(ray,k,t),ray),cameraPosition,ray,t*1.012+.05,0.);
    if(k>-.12&&ray.y>0.)return things(haze(heaven(ray),ray),cameraPosition,ray,1e5,0.);
  }
  return world(ray,cameraPosition,false);
}
`;

const craft = /* glsl */ `
${spheres}
attribute float stuff;
attribute vec3 puff;
uniform mat4 ships[${fleet}],mirrors[${fleet}];
uniform vec4 shipLook[${fleet}];   // there, mirror, color, time of its own
varying vec3 nn;
varying float kind;
vec3 rigged(vec3 p,float n){
  float gust=sin(1.7*clock+2.*p.y+n)*.5+.5;
  if(stuff>1.9&&stuff<2.9)p+=puff*(.25+.75*mass.x+.35*gust);
  if(stuff>${flag - 0.1}&&stuff<${flag + 0.1})p+=puff*sin(6.*uv.x-6.*clock+n);
  return p;
}
`;
const hull = /* glsl */ `
${spheres}
varying vec3 nn;
varying float kind;
vec3 painted(float hue,vec3 at,vec3 eye){
  vec3 n=normalize(nn),v=normalize(eye-at);
  if(dot(n,v)<0.)n=-n;
  float dim=1.-.9*shadeOf(at);
  vec3 key=mix(dye[2],vec3(1.,.93,.82),.55)*1.25*dim,fill=mix(dye[1],dye[0],.4)*.42+.03;
  float front=dot(n,sun),rim=pow(1.-sat(dot(n,v)),3.);
  vec3 light=fill*(.65+.35*n.y)+key*sat(front*.85+.15);
  // In the shadow of the planet the lanterns light the sails from below.
  // Each has its own pool of it: astern, at the waist and at the bow.
  vec2 to0=vec2(paint.z+1.2,paint.y-.95),to1=vec2(paint.z+.2,paint.y-.75),to2=vec2(paint.z-1.,paint.y-.75);
  float lamps=.8*exp(-1.6*dot(to0,to0))+.7*exp(-2.2*dot(to1,to1))+.6*exp(-2.6*dot(to2,to2));
  light+=vec3(1.,.57,.27)*(1.-dim)*(lamps*(kind<.5?.55:1.)+.07)*(.8+.5*mass.x);
  vec3 c;
  if(kind<.5){
    float plank=st.y*17.+.02*sin(st.x*40.),seam=abs(fract(plank)-.5);
    // Old oak: every strake its own grey or brown, salt run down from the ports, pitch below.
    float strake=floor(plank),butt=fract(st.x*5.+.37*strake);
    float grain=noise(vec2(st.x*60.,plank*3.)),wear=noise(vec2(st.x*7.+3.*strake,strake*1.7));
    vec3 oak=mix(vec3(.05,.03,.02),vec3(.2,.115,.062),grain*.55+.45*wear);
    oak=mix(oak,vec3(.13,.125,.115),.55*smoothstep(.55,.85,noise(vec2(st.x*34.,st.y*2.5)))*smoothstep(.2,.7,st.y));
    oak*=1.-.45*smoothstep(.012,.0,min(butt,1.-butt));
    oak=mix(oak,vec3(.018,.02,.022)+.05*grain*vec3(.5,.8,.7),smoothstep(.46,.36,st.y+.06*noise(vec2(st.x*23.,2.))));
    oak=mix(oak,mix(dye[1],dye[0],hue)*.35+.02,step(.62,st.y)*step(st.y,.79));
    c=oak*(.5+.5*smoothstep(.5,.38,seam))*light*1.1;
    // Gun ports with a lamp behind each.
    vec2 port=vec2(fract(st.x*17.)-.5,(st.y-.705)*9.);
    float open=step(max(abs(port.x)*1.3,abs(port.y)),.3)*step(.13,st.x)*step(st.x,.86);
    c=mix(c,vec3(1.,.5,.16)*(1.1+1.6*beat(int(st.x*17.))),open);
  }else if(kind<1.5)c=vec3(.42,.24,.11)*(.8+.2*sin(st.y*90.))*light;
  else if(kind<2.9){
    // Canvas: seams, shadows of the ropes, and the light that comes through.
    float seam=smoothstep(.46,.5,abs(fract(st.x*6.)-.5))*.16+smoothstep(.475,.5,abs(fract(st.y*3.)-.5))*.12;
    vec3 canvas=mix(vec3(1.,.93,.8),mix(dye[2],dye[0],hue),.16+.12*st.y);
    float through=sat(-front)*.62+sat(dot(-v,sun))*.2;
    c=canvas*(light*.86+key*through*vec3(1.,.8,.6))*(1.-seam);
    // On the mainsail the picture of what they sail for.
    if(kind>2.005&&kind<2.015){
      vec2 q=(st-vec2(.5,.52))*vec2(2.6,2.3);
      float r=length(q);
      vec2 l=turn(-.38)*q;
      float hoop=length(l*vec2(1.,3.6));
      float ink=1.-smoothstep(.42,.45,r);
      float band=smoothstep(.58,.62,hoop)*(1.-smoothstep(.86,.9,hoop))*(1.-ink*step(0.,l.y));
      c=mix(c,mix(dye[1],dye[0],.35+.4*hue)*light*.9,max(ink*.85,band*.9));
    }
  }else if(kind<${spar + 0.5})c=vec3(.2,.1,.05)*light*1.2+rim*key*.12;
  else if(kind<${flag + 0.5})c=mix(dye[0],dye[2],hue)*(light*.75+.06);
  else if(kind<${lamp + 0.5}){
    // A flame behind six panes, with the iron between them.
    float bar=smoothstep(.36,.44,abs(fract(st.x*6.)-.5))+smoothstep(.4,.47,abs(st.y-.5));
    float flame=exp(-9.*sq(st.y-.4))*(.5+.5*sat(dot(n,v)));
    c=mix(vec3(1.,.42,.1)*(.7+2.2*flame*(.85+.4*punch.x)),vec3(.05,.025,.012),sat(bar));
  }
  else if(kind<${stern + 0.5}){
    // Carved and gilded once: dark boards, pilasters between the windows, gold worn off the high places.
    float board=noise(vec2(st.x*70.,st.y*5.)),pilaster=smoothstep(.36,.42,abs(fract(st.x*4.)-.5));
    c=mix(vec3(.035,.02,.013),vec3(.12,.06,.03),board)*(.45+.55*smoothstep(.5,.4,abs(fract(st.y*15.)-.5)));
    c=mix(c,vec3(.3,.19,.07)*(.35+.9*noise(st*vec2(90.,60.))),pilaster*step(.54,st.y)*.8);
    c*=light*1.4*smoothstep(.02,.45,st.y);
    vec2 w=vec2(fract(st.x*4.)-.5,fract((st.y-.56)*5.8)-.5);
    float pane=step(abs(w.x),.34)*step(abs(w.y),.36)*step(.56,st.y)*step(st.y,.9)*step(.03,abs(w.x))*step(.04,abs(w.y));
    c=mix(c,vec3(1.,.52,.17)*(1.6+1.4*mass.x),pane);
    c+=vec3(.7,.42,.12)*light*smoothstep(.05,.02,abs(st.y-.53));
  }else c=vec3(.95,.62,.22)*(light*.8+.12)+key*pow(sat(dot(reflect(-v,n),sun)),18.)*1.4;
  return c+rim*mix(dye[0],dye[2],.5)*(.1+.3*dim)*step(kind,2.95);
}
`;

export function mirage(models, seed) {
  const w = studio(models, seed, 'mirage', { bloom: 0.15, exposure: 0.9 });
  const omen = omens(w, { rest: 30, first: 10, rise: 5.5, hold: 22, fall: 5 });
  const hours = [
    [0x16c8d8, 0x3a1fa8, 0xff8a5c],
    [0xff7a5c, 0x12356e, 0xffcf7a],
    [0x2fe0b0, 0x12408c, 0xffb27a],
    [0x58a8ff, 0x5a1a7c, 0xff9d86],
  ];
  const first = Math.floor(4 * w.rng());
  w.palette(...hours.slice(first), ...hours.slice(0, first));
  const plan = layout(w.design),
    voyage = new Voyage(plan);
  const u = w.uniforms;
  const matrices = () => Array.from({ length: fleet }, () => new T.Matrix4());
  Object.assign(u, {
    globe: uniform(new T.Vector4(...plan.center.toArray(), plan.radius)),
    moonAt: uniform(new T.Vector4(...plan.moon.toArray(), 3.4)),
    axis: uniform(plan.normal),
    ringDown: uniform(plan.down),
    ringAcross: uniform(plan.across),
    sun: uniform(new T.Vector3(0.85 * plan.side, 0.36, 0.36).normalize()),
    stand: uniform(0),
    splash: uniform(new T.Vector4()),
    ships: uniform(matrices()),
    mirrors: uniform(matrices()),
    shipLook: uniform(Array.from({ length: fleet }, () => new T.Vector4())),
    wake: uniform(Array.from({ length: wakes }, () => new T.Vector4())),
    wakeSide: uniform(Array.from({ length: wakes }, () => new T.Vector4())),
    line: uniform([new T.Vector3(), new T.Vector3(), new T.Vector3()]),
  });
  const port = harbor(w, models, seed, fleet);
  // While the moon is down the ships behind stand out into deep water, clear of it and of
  // one another. How far they have gone, and how fast they are going.
  let gave = 0,
    give = 0,
    going = 0;
  w.simulations.push((dt) => {
    gave = give;
    give = smooth(0, 1, omen.value.x);
    going += ((give - gave) / dt - going) * -Math.expm1(-dt / 0.4);
  });
  let away = 0;
  backdrop(w, picture);
  const shape = ship();
  const images = [sail(w, shape)];
  images.push(water(w), moon(w));
  moonWake(w, spheres);

  // Music fills the sails.
  const start = 0.9;
  let pace = () => 1;
  let time = start,
    before = start;
  // What the song is about to bring: how far the second lake has come down,
  // and what is left of it after the stroke.
  const show = { down: 0, age: 9, struck: 0, power: 0, grand: 0, times: 0, open: 0, press: 0 };
  let rest = 0;
  const hang = overhead(w, plan, port, show);
  w.simulations.push((dt) => {
    before = time;
    const f = w.foresight;
    show.age += dt;
    // It settles on the planet with the stroke, and draws off again slowly.
    show.press = clamp(show.press + (show.power > 0 && show.age < 5 ? 1.3 : -0.35) * dt);
    // Wind drops and comes back over a second or two, not at once.
    rest += clamp(w.foresight.pause[1] * (f.calm ? 0.3 : 1) - rest, -0.5 * dt, 0.6 * dt);
    if (f.struck !== show.struck) {
      show.struck = f.struck;
      show.power = smooth(0.15, 0.6, show.down);
      show.grand = f.landedGrand ? 1 : 0;
      show.age = 0;
      show.times = f.times;
    }
    const want = f.until < horizon ? (1 - Math.max(0, f.until) / horizon) ** 0.45 : 0;
    show.down += (want - show.down) * Math.min(1, dt * (want > show.down ? 8 : 2.2));
    if (show.down < 0.001) show.down = 0;
    // It stays for a while and then lifts away.
    const held = show.power * (1 - smooth(1.9, 5.4, show.age));
    show.open = Math.max(show.down, held);
    time += dt * (0.93 + 0.2 * Math.min(1, w.meter.drive ?? 0)) * pace();
  });
  const quiet = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const here = spot(),
    next = spot(),
    lead = spot(),
    ahead = spot();
  const pose = new T.Matrix4(),
    beam = new T.Vector3(),
    mast = new T.Vector3(),
    size = 1.12;
  const eye = new T.Vector3(),
    aim = new T.Vector3(),
    chase = new T.Vector3(),
    look = new T.Vector3(),
    up = new T.Vector3(),
    home = plan.moon;
  const mirror = [new T.Matrix4(), new T.Matrix4()];
  const flip = (matrix, n, d) =>
    matrix.set(
      1 - 2 * n.x * n.x, -2 * n.x * n.y, -2 * n.x * n.z, 2 * d * n.x,
      -2 * n.y * n.x, 1 - 2 * n.y * n.y, -2 * n.y * n.z, 2 * d * n.y,
      -2 * n.z * n.x, -2 * n.z * n.y, 1 - 2 * n.z * n.z, 2 * d * n.z,
      0, 0, 0, 1,
    ); // prettier-ignore
  flip(mirror[0], new T.Vector3(0, 1, 0), 0);
  flip(mirror[1], plan.normal, plan.normal.dot(plan.center));

  const lake = { normal: new T.Vector3(0, 1, 0), d: 0 },
    onRing = { normal: plan.normal, d: plan.normal.dot(plan.center) };
  // Where a ship means to be; who is in its way is settled after.
  const launch = (i, now) => {
    const own = now - 3.1 * i - (i ? 0.35 * Math.sin(i * 2.4) : 0);
    const s = voyage.at(own, here),
      b = port.ships[i];
    beam.crossVectors(s.way, s.up).normalize();
    const drift = i ? (i % 2 ? 1 : -1) * 0.8 : 0;
    // On the lake they keep clear of the moon on its line.
    // And on the lake each has a lane of its own, wider out the later it comes.
    s.at.addScaledVector(beam, drift * mix(2.4 + 1.1 * ((i - 1) >> 1), 1, s.high));
    if (i) {
      // Not where they are far out already, or on the ring.
      const room = (1 - s.high) * smooth(-36, -20, s.at.z),
        x = (i % 2 ? 1 : -1) * plan.side * (5 + i),
        z = -(i % 2 ? 11 : 19) - 1.5 * i;
      s.at.x += x * away * room;
      s.at.z += z * away * room;
      // They turn and heel as they go.
      s.way.x += 0.33 * x * going * room;
      s.way.z += 0.33 * z * going * room;
      s.way.addScaledVector(s.up, -s.way.dot(s.up)).normalize();
      beam.crossVectors(s.way, s.up).normalize();
    }
    // It pitches with the climb, heels in the turns and rides the swell.
    mast.crossVectors(beam, s.way);
    mast.applyAxisAngle(
      s.way,
      0.05 * Math.sin(1.1 * w.time + i) + 0.09 * plan.side * s.high + (i ? (i % 2 ? 0.55 : -0.55) * going : 0),
    );
    beam.crossVectors(s.way, mast).normalize();
    b.scale = size * (i ? 0.72 + 0.07 * (i % 3) : 1);
    b.at.copy(s.at).addScaledVector(mast, 0.03 + 0.03 * Math.sin(1.7 * w.time + i));
    b.way.copy(s.way);
    b.up.copy(s.up);
    b.mast.copy(mast);
    b.beam.copy(beam);
    b.high = s.high;
    b.own = own;
    // One ship sets out. Two more join it behind the planet, and then three.
    const joins = i < 3 ? 17 : cycle + 17;
    if (i) port.joins(i, w.camera, s.high > 0.5 ? onRing : lake, own > joins - 3);
  };
  const rig = (i) => {
    const b = port.ships[i],
      there = b.here ? 1 : 0;
    pose.makeBasis(
      eye.copy(b.way).applyAxisAngle(b.beam, 0.035 * Math.sin(1.7 * w.time + 2 * i)),
      b.mast,
      b.beam,
    );
    pose.scale(chase.setScalar(b.scale)).setPosition(b.at);
    u.ships.value[i].copy(pose);
    u.mirrors.value[i].multiplyMatrices(mirror[b.high > 0.5 ? 1 : 0], pose);
    const image = Math.abs(2 * b.high - 1) ** 6;
    u.shipLook.value[i].set(there, image, (i * 0.38) % 1, b.own);
  };

  w.updates.push((t, fraction) => {
    const v = w.movement.pose,
      now = before + (time - before) * fraction;
    away = mix(gave, give, fraction);
    for (let i = 0; i < fleet; i++) launch(i, now);
    voyage.at(now, lead);
    voyage.at(now + 1.1, ahead);

    for (let i = 0; i < wakes; i++) {
      const age = 0.17 * i,
        s = voyage.at(now - age, next);
      beam.crossVectors(s.way, s.up).normalize();
      const wide = 0.16 + 0.17 * age * (1 - 0.45 * s.high);
      s.at.addScaledVector(s.up, 0.012);
      u.wake.value[i].set(s.at.x, s.at.y, s.at.z, age);
      u.wakeSide.value[i].set(beam.x * wide, beam.y * wide, beam.z * wide, s.high);
    }
    const down = touchdown(lead.t),
      fell = voyage.at(29.6, next).at;
    u.splash.value.set(fell.x, fell.z, Math.max(0, down), down < 0 ? 0 : smooth(9, 5, down));

    // The moon comes down on a line and swims behind the ship.
    const [towed] = omen.value.toArray();
    // On the lake it rides a long line and out to one side, well clear of the ship's stern.
    const tug = voyage.at(now - mix(4.4, 2.9, lead.high) / Math.max(1.2, lead.speed), next);
    const pull = smooth(0, 1, towed);
    look.copy(tug.at).addScaledVector(tug.up, 0.55 + 3.1 * tug.high);
    beam.copy(tug.at).sub(plan.center).normalize();
    look.addScaledVector(beam, 1.7 * tug.high);
    beam.crossVectors(tug.way, tug.up).normalize();
    look.addScaledVector(beam, -1.8 * plan.side * (1 - tug.high));
    const drop = u.moonAt.value;
    // It swings up and over, but not through the water that hangs there.
    const swing = 5 * (1 - smooth(0, 0.8, show.open)) * Math.sin(Math.PI * pull);
    drop.set(
      mix(home.x + 2.5 * Math.sin(0.05 * w.time), look.x, pull),
      mix(home.y, look.y, pull ** 1.5) + swing,
      mix(home.z, look.z, pull),
      mix(3.4, 0.68, pull ** 0.8),
    );
    // Heavy, it lies deep in the lake.
    drop.y -= 0.24 * smooth(0.6, 0.95, pull) * (1 - tug.high);
    const ploughs = smooth(0.6, 0.9, pull) * smooth(0.45, 0.05, drop.y - drop.w) * (1 - tug.high);
    port.keepClear(t, drop, ploughs);
    for (let i = 0; i < fleet; i++) rig(i);
    const [from, to, slack] = u.line.value;
    from.set(-1.3, 0.72, 0).applyMatrix4(u.ships.value[0]);
    to.set(drop.x, drop.y, drop.z);
    slack.copy(from).sub(to).normalize();
    to.addScaledVector(slack, drop.w * 0.98);
    slack.set(0, towed > 0.02 ? 0.16 + 0.05 * Math.sin(2.3 * w.time) : 0, smooth(0.55, 0.95, towed));

    // On the shore, or in the crow's nest of a ship that sails behind.
    const lakeside = quiet ? 0 : aboard(lead.t);
    eye.set(0.16 * Math.sin(0.14 * t), 1.45 + 0.16 * v[5], 0.4 * v[6]);
    const follow = 0.22 * smooth(0, 9, -lead.at.z - 6) + 0.05;
    aim.set(plan.side * -0.6 + 0.4 * v[4] + 0.18 * lead.at.x, 2.05 + 0.3 * v[7], -10);
    aim.lerp(
      look.copy(lead.at).multiplyScalar(10 / Math.max(6, -lead.at.z)),
      quiet ? follow * lead.high * 2 : follow * (1 - lead.high),
    );
    let fov = 45 + 2.5 * v[6];
    if (quiet) fov = mix(fov, 30, lead.high);
    // The lens opens to take in both worlds.
    const calm = w.foresight.calm;
    if (!calm) fov += 13 * smooth(0, 1, show.open);
    // And we look up, so that there is room overhead for the second one.
    const tip = calm ? 0 : smooth(0, 1, show.open);
    // On board we look up at our own ship, upside down in it, unless the planet stands there.
    const hail = tip * (1 - hang.blocked());
    up.set(0, 1, 0);
    if (lakeside > 0) {
      const s = lead;
      beam.crossVectors(s.way, s.up).normalize();
      // It swings from one quarter to the other and lets the ship run ahead.
      // On the way down it goes round to the bow and looks back at the planet.
      const leg = clamp((s.t - 11) / 18),
        round = Math.PI * smooth(20.5, 27, s.t),
        swing = plan.side * (2.3 + 2.6 * Math.sin(Math.PI * leg) * Math.cos(TAU * leg)) * Math.cos(round);
      const astern = 5.6 + 1.1 * hail + 3.2 * Math.sin(round) + 1.6 * Math.sin(TAU * leg) + 0.4 * v[6],
        high = 1.7 + 1.5 * Math.sin(Math.PI * leg) ** 2 + 0.25 * v[5];
      look.copy(s.at).sub(plan.center).normalize();
      chase
        .copy(s.at)
        .addScaledVector(s.way, -astern * Math.cos(round))
        .addScaledVector(look, astern * Math.sin(round))
        .addScaledVector(s.up, high)
        .addScaledVector(beam, swing);
      look
        .copy(ahead.at)
        .lerp(s.at, mix(0.72, 1, smooth(20.5, 24, s.t)))
        .addScaledVector(s.up, 1.35)
        .addScaledVector(beam, -swing * 0.32);
      // And a little away from the planet, which would stand through that water.
      const beside = clamp(mast.copy(plan.center).sub(s.at).dot(beam) / 6, -1, 1),
        off = hail * chase.distanceTo(look);
      look.addScaledVector(s.up, 0.2 * off).addScaledVector(beam, -0.37 * beside * off);
      const k = lakeside;
      eye.lerp(chase, k);
      eye.y = Math.max(eye.y, 0.55);
      aim.lerp(look, k);
      up.lerp(s.up, k * 0.9).normalize();
      fov = mix(fov, 54 + 11 * hail, k);
    }
    aim.y += 2.1 * tip * (1 - lakeside) * eye.distanceTo(aim) * 0.1;
    w.camera.up.copy(up);
    w.view(eye.toArray(), aim.toArray(), fov, 1.2);
    const both = hang(calm, lakeside);
    // Each thing under the water overhead is seen in it once.
    for (const image of images) image(both);
    u.stillness.value = smooth(0, 1, rest);
    // Where that is on the ring, without a jump after a full turn.
    const { center, down: low, across } = plan;
    look.copy(w.camera.position).sub(center);
    const turned = Math.atan2(look.dot(across), look.dot(low)) - u.stand.value;
    u.stand.value += turned - TAU * Math.round(turned / TAU);
  });
  pace = sortWords(w, plan, voyage, () => time);
  w.hero = () => ({ at: plan.center.toArray(), radius: plan.radius });
  return w;
}

function sail(w, shape) {
  const hulls = (body, options) =>
    batch(
      w,
      shape,
      fleet,
      /* glsl */ `
      vec4 card=shipLook[idx];
      ${body}
      kind=stuff;
      paint=vec3(card.z,position.y,position.x);
      if(card.x<=.001)p=vec3(0.,0.,999.);
    `,
      { code: craft, fragmentCode: hull, ...options },
    );
  const placed = (which) => `mat4 m=${which}[idx];
      p=(m*vec4(rigged(position,id),1.)).xyz;
      nn=mat3(m)*normal;`;
  // The picture of each ship in the water under it, in broken strips.
  hulls(placed('mirrors') + 'alpha=card.y;', {
    order: 1,
    material: { transparent: true, depthWrite: false },
    fragment: /* glsl */ `
        if(alpha<.01||paint.y<-.02||behind(at))discard;
        vec2 q=vec2(dot(at,ringAcross)*3.,paint.y*9.-2.*clock);
        float strips=smoothstep(.3,.62,noise(q)+.24*sin(paint.y*21.-3.*clock));
        gl_FragColor=vec4(painted(paint.x,at,cameraPosition)*.8,alpha*(.62-.14*paint.y)*mix(1.,strips,.35+.2*paint.y));`,
  });
  hulls(placed('ships') + 'alpha=1.;', {
    order: 3,
    fragment: /* glsl */ `
        if(behind(at))discard;
        gl_FragColor=vec4(painted(paint.x,at,cameraPosition),1.);`,
  });
  // And whole, upside down, in the water overhead, swaying with its waves.
  const above = hulls(
    placed('ships') +
      /* glsl */ `
      vec3 real_=p;
      p=(lidFlip*vec4(p,1.)).xyz;
      float lies=dot(real_,ringAcross)*.4+dot(p-cameraPosition,lid.xyz)*2.6;
      p+=lidWay.xyz*(sin(lies-1.6*clock)+.6*sin(2.3*lies+1.1*clock))*.028;
      alpha=1.;`,
    {
      order: 3,
      fragment: /* glsl */ `
        vec3 real_=(lidFlip*vec4(at,1.)).xyz,eye=(lidFlip*vec4(cameraPosition,1.)).xyz;
        if(!overLid(at)||overLid(real_)||hides(real_,eye))discard;
        float k=dot(normalize(at-cameraPosition),lid.xyz);
        gl_FragColor=vec4(painted(paint.x,real_,eye)*mix(.4,.72,pow(1.-sat(k),5.))+dye[1]*.02,1.);`,
    },
  );
  return (both) => (above.visible = both);
}

// The wake, on the lake and up the ring, and all that flies off the bow.
function water(w) {
  const trail = /* glsl */ `
    ${spheres}
    uniform vec4 wake[${wakes}],wakeSide[${wakes}];
    vec4 trailAt(float k,out vec4 side){
      float f=clamp(k,0.,1.)*${(wakes - 1.001).toFixed(3)};int i=int(f);
      side=mix(wakeSide[i],wakeSide[i+1],f-float(i));
      return mix(wake[i],wake[i+1],f-float(i));
    }`;
  const foam = batch(
    w,
    new T.PlaneGeometry(1, 1, 10, wakes * 2),
    2,
    /* glsl */ `
    vec4 side,c=trailAt(1.-st.y,side);
    p=c.xyz+side.xyz*(st.x*2.-1.);
    paint=vec3(c.w,side.w,length(side.xyz));
    alpha=float(idx);
    if(idx>0)p=(lidFlip*vec4(p,1.)).xyz;
  `,
    {
      order: 2,
      code: trail,
      fragmentCode: spheres,
      material: { transparent: true, depthWrite: false },
      fragment: /* glsl */ `
      vec3 real_=at;
      if(alpha>.5){
        real_=(lidFlip*vec4(at,1.)).xyz;
        if(!overLid(at)||overLid(real_)||hides(real_,(lidFlip*vec4(cameraPosition,1.)).xyz))discard;
      }else if(behind(at))discard;
      float x=abs(st.x*2.-1.),age=paint.x;
      float foam=noise(vec2(st.x*2.,age*2.)*vec2(7.*paint.z+2.,3.)+vec2(0.,-1.2*clock))*.6
        +.4*noise(vec2(st.x*25.,age*9.-3.*clock));
      float arm=bell((x-.8)*7.),middle=bell(x*(2.4+age))*exp(-.55*age);
      float a=(arm*(.35+.8*foam)+middle*(.5+.7*foam))*exp(-.42*age)*smoothstep(7.4,5.,age)*smoothstep(1.,.92,x);
      a*=.8+.8*punch.x;
      vec3 c=mix(vec3(1.,.97,.92),mix(dye[0],dye[2],.4),.35+.3*x)*(1.-.75*shadeOf(real_));
      gl_FragColor=vec4(c*1.1,sat(a)*(1.-.5*alpha));`,
    },
  );
  scatter(
    w,
    2600,
    /* glsl */ `
    float hot=fract(id*.61803),life=fract(clock*(.5+.35*hot)+id*.7548);
    vec4 side;
    if(idx<1500){
      // Drops from the bow and off the keel, most of them where it climbs.
      vec4 c=trailAt(.02+.2*fract(id*.569)*(1.+hot),side);
      vec3 out_=normalize(side.xyz)*(hot<.5?-1.:1.);
      float steep=4.*side.w*(1.-side.w);
      vec3 rise_=mix(vec3(0.,1.,0.),axis,side.w);
      p=c.xyz+out_*(.12+.75*life*fract(id*.31))+rise_*(1.1+1.4*steep+punch.x)*life*(1.-life)*(.4+hot);
      p.y-=steep*2.6*life*life;
      size=.008+.013*hot*hot;
      alpha=(.35+.65*steep)*(1.-life)*(.4+.6*sin(id+9.*clock));
    }else{
      // The great splash when it comes home.
      float t=splash.z*1.05-.12*hot,a=tau*fract(id*.7548);
      vec2 way=vec2(cos(a),sin(a))*(.7+1.9*fract(id*.569));
      p=vec3(splash.x+way.x*t,(3.+3.6*hot)*t-3.1*t*t,splash.y+way.y*t);
      size=.02+.04*hot*hot;
      alpha=splash.w>0.&&t>0.&&p.y>0.?1.-.3*t:0.;
    }
    paint=mix(vec3(1.,.96,.9),mix(dye[0],dye[2],hot),.45)*(1.1+glintHit.z);
    if(alpha<=0.||behind(p)){size=0.;alpha=0.;}
  `,
    { points: true, order: 4, code: trail },
  );
  return (both) => (foam.geometry.instanceCount = both ? 2 : 1);
}

function moon(w) {
  batch(w, new T.SphereGeometry(1, 48, 32), 1, 'p=moonAt.xyz+position*moonAt.w;paint=position;', {
    order: 3,
    code: spheres,
    fragmentCode: spheres + moonGLSL,
    material: { side: T.FrontSide },
    fragment: /* glsl */ `
      // What is under the water is not seen.
      if(behind(at)||(at.y<0.&&moonAt.w<1.&&moonAt.y<moonAt.w))discard;
      vec3 n=normalize(paint),v=normalize(cameraPosition-at);
      // Down on the water the sun stands behind it: a dark face and a bright limb.
      float low=smoothstep(2.6,1.,moonAt.w);
      vec3 c=moonFace(n,normalize(mix(sun,sun+vec3(0.,.1,-.75),low)),.9*shadeOf(at),low);
      // Wet and dark where the lake laps it.
      c*=1.-.5*low*smoothstep(.3,.02,at.y);
      gl_FragColor=vec4(c,1.);`,
  });
  // The line. It hangs in a bow.
  const line = batch(
    w,
    new T.CylinderGeometry(1, 1, 1, 5, 24, true),
    2,
    /* glsl */ `
    float k=position.y+.5;
    p=mix(line[0],line[1],k);
    p.y-=line[2].y*4.*k*(1.-k);
    p+=vec3(position.x,position.z*.7,position.z)*.012;
    if(line[2].z<k)p=line[0];
    alpha=float(idx);
    if(idx>0)p=(lidFlip*vec4(p,1.)).xyz;
  `,
    {
      order: 3,
      code: 'uniform vec3 line[3];' + spheres,
      fragmentCode: spheres,
      fragment:
        'if(alpha>.5?!overLid(at)||overLid((lidFlip*vec4(at,1.)).xyz):behind(at))discard;gl_FragColor=vec4(mix(vec3(1.,.85,.6),dye[2],.4)*.9,1.);',
    },
  );
  return (both) => (line.geometry.instanceCount = both ? 2 : 1);
}
