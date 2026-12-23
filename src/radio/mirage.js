import * as T from 'three';
import { uniform } from '../world.js';
import { clamp, mix, smooth, TAU } from '../random.js';
import { studio, backdrop, batch, scatter } from './stage.js';
import { omens } from './dream.js';
import { horizon } from './foresight.js';
import { Voyage, aboard, cycle, inner, layout, outer, spot, touchdown } from './mirage-voyage.js';
import { flag, lamp, ship, spar, stern } from './mirage-ship.js';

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
bool behind(vec3 at){
  vec3 d=at-cameraPosition;
  float far=length(d),n;
  return meet(cameraPosition,d/far,globe,n)<far;
}
`;

const picture = /* glsl */ `
${spheres}
float pixel;                   // the angle of one, taken before any branch
float grit(vec2 p,float chance){
  vec2 id=floor(p),q=fract(p)-.5;
  float k=hash21(id+salt);
  q-=.6*(vec2(fract(k*71.3),fract(k*331.7))-.5);
  float px=length(fwidth(p));
  float bright=pow(fract(k*917.),4.);
  float r=.02+.035*bright+.5*px;
  return step(1.-chance,k)*exp(-dot(q,q)/(r*r))*(.25+2.2*bright)*min(1.,.0012/(r*r)+.1);
}
// A mirage over the far shore: how clear it is, how far it has stood up, where,
// and which. Then: unused, its size, the looming, how far we are aboard.
uniform vec4 vision,vision2;
uniform mat3 visionFrame;      // right, up and ahead of the window it shows in
// Towers with domes and spires, a tall ship, or a castle. q.x from its middle,
// q.y up from the line it stands on.
float mirageShape(vec2 q,int kind){
  float x=q.x,h=q.y;
  if(h<0.||abs(x)>1.||h>1.1)return 0.;
  if(kind==1){
    if(h<.15)return step(abs(x),.52+1.7*h)+step(abs(h-.14),.012)*step(abs(x-.62),.22);
    float in_=0.;
    for(int i=-1;i<2;i++){
      float k=float(i),top=.86-.14*abs(k),dx=x-.4*k;
      in_+=step(abs(dx),.009)*step(h,top);
      for(int j=0;j<3;j++){
        float low=.2+.21*float(j),v=(h-low)/.18;
        if(v>0.&&v<1.&&low+.1<top)in_+=step(abs(dx-.035*sin(pi*v)),(.175-.035*float(j))*(1.-.2*v));
      }
      // A pennant.
      in_+=step(0.,dx)*step(dx,.17)*step(abs(h-top+.02*sin(dx*30.-6.*swift)),.028*(1.-dx/.17));
    }
    return min(1.,in_);
  }
  if(kind==2){
    // A wall with teeth, a keep and four towers with pointed roofs.
    float in_=step(abs(x),.74)*step(h,.2+.045*step(.5,fract(x*13.)));
    for(int i=0;i<5;i++){
      float k=float(i)-2.,dx=x-.33*k,half_=i==2?.14:.066,high=i==2?.6:.46-.06*abs(k);
      in_+=step(abs(dx),half_)*step(h,high)+step(high,h)*step(abs(dx),(half_+.025)*(1.-(h-high)/(half_*2.3)));
    }
    return min(1.,in_);
  }
  float id=floor(x*8.),dx=fract(x*8.)-.5,k=hash21(vec2(id,3.)+salt);
  float high=(.17+.55*k)*max(0.,1.-.8*x*x)+.04;
  float half_=.3+.1*fract(k*7.);
  float in_=step(abs(dx),half_)*step(h,high);
  float sort=fract(k*13.);
  // Domes, spires, flat roofs.
  if(sort<.4)in_+=step(length(vec2(dx/8.,h-high)),half_/8.*1.05)*step(high,h)+step(abs(dx),.04)*step(h,high+.11);
  else if(sort<.75)in_+=step(high,h)*step(abs(dx),half_*(1.-(h-high)/.2));
  return min(1.,max(in_,step(h,.055)));
}
vec3 apparition(vec3 c,vec3 d){
  vec3 l=d*visionFrame;
  if(l.z<.2)return c;
  int kind=int(vision.w+.5);
  float wide=vision2.y*.66,rise=vision.y;
  vec2 q=2.62*l.xy/l.z;
  q=vec2(q.x/(wide*(kind==1?1.25:1.7)),(q.y-vision.z)/wide);
  if(abs(q.x)>1.3||abs(q.y)>1.3)return c;
  float soft=1.-rise;
  // It swims while it is thin, and is sharp when it stands.
  q.x+=soft*soft*.025*sin(q.y*120.-9.*swift)*sat(.3+4.*abs(q.y));
  float tall=mix(.07,1.,rise);
  float up=mirageShape(vec2(q.x,q.y/tall),kind);
  float edge=up-mirageShape(vec2(q.x,(q.y+.014)/tall),kind);
  float down=mirageShape(vec2(q.x,-q.y/(tall*.55)-.03),kind)*(.55+.45*step(.35,fract(q.y*38.-.4*swift)));
  // Dusky against the planet, warm at its foot, and lit along its edges.
  vec3 pale=mix(dye[2],vec3(1.,.93,.84),.45),body=mix(dye[1]*.3+pale*.1,dye[1]*.12+.006,smoothstep(0.,.55,q.y));
  // Over the dark of the ring it has to shine more than against the planet.
  vec2 grid=vec2(q.x*22.,q.y/tall*14.),pane=fract(grid)-.5;
  // Arched windows, few of them.
  float lit=step(.8,hash21(floor(grid)+7.))*step(abs(pane.x),.2)*step(-.3,pane.y)*step(pane.y,.34-2.6*pane.x*pane.x)*smoothstep(.5,.95,rise);
  float fade=vision.x*smoothstep(1.3,1.05,abs(q.x));
  c=mix(c,body,up*.92*fade);
  c+=(vec3(1.,.66,.28)*lit*up*(1.-edge)+pale*sat(edge)*.85)*fade;
  c=mix(c,body*.75,down*.5*fade);
  // The line that the pictures hang from.
  c+=pale*bell(q.y*(60.-30.*soft))*smoothstep(1.7,.4,abs(q.x))*(.2+.4*soft)*vision.x;
  return c;
}
vec3 heaven(vec3 d){
  float level=max(1e-4,length(d.xz));
  vec2 way=d.xz/level;
  float az=atan(d.x,-d.z),x=2.62*way.x,y=2.62*max(0.,d.y)/level;
  float t=.128*swift;
  vec2 uv=vec2(az*22.,asin(clamp(d.y,-1.,1.))*22.);
  float stars=grit(uv*1.7,.16)*1.8+1.1*grit(uv*4.3+7.,.13);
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
  // Mountains, two chains of them, with the light of the planet on their snow.
  vec2 q=way*12.;
  float open=smoothstep(.1,1.7,abs(2.62*az-.25*sign(globe.x)));
  float crag=noise(q+salt)*.5+noise(q*3.1+salt)*.2+noise(q*8.7)*.085+noise(q*23.)*.032;
  float slope_=noise(q+salt+.05)*.5+noise(q*3.1+salt+.09)*.2+noise(q*8.7+.09)*.085-crag+noise(q*23.)*.032;
  float far=.02+(.2+.95*open)*crag+.12*open;
  float px=max(fwidth(y),.0015);
  // In the heat the mountains are pulled up out of their places.
  if(vision2.z>0.)far*=1.+vision2.z*(.55+.25*sin(az*9.+.3*swift));
  if(y<far+.03){
    // Spurs run down from the summits. One side of each has the light.
    float k=az*26.,down_=far-y;
    float spur=noise(vec2(k+down_*7.,down_*5.+salt))*.6+noise(vec2(2.7*k-down_*17.,down_*13.))*.3+noise(vec2(7.*k+down_*31.,down_*37.))*.14;
    float other=noise(vec2(k+.22+down_*7.,down_*5.+salt))*.6+noise(vec2(2.7*(k+.22)-down_*17.,down_*13.))*.3+noise(vec2(7.*(k+.09)+down_*31.,down_*37.))*.14;
    float face=smoothstep(-.03,.16,(spur-other)*sign(sun.x)+.8*slope_);
    float snow=smoothstep(.34,.12,down_+.22*spur)*smoothstep(.1,.4,far);
    vec3 rock=dye[1]*.1+vec3(.004,.006,.02)+(dye[1]*.16+dye[2]*.1)*face;
    rock=mix(rock,mix(dye[1]*.3+.03,dye[2]*.5+.16,face),snow*.8);
    rock=mix(rock,dawn*.34+dye[1]*.16,.62*exp(-3.4*y)+.08);
    c=mix(rock,c,smoothstep(far-px,far+px,y));
  }
  vec2 k=way*19.+3.;
  float nearer=.008+(.05+.36*open)*(noise(k+salt)*.55+noise(k*2.7)*.22+noise(k*9.)*.05+.05*veil.w);
  // Firs along the shore.
  nearer+=(.008+.02*open)*abs(fract(az*61.)-.5)*(.4+noise(vec2(az*61.,3.)));
  vec3 dark=dye[1]*.045+vec3(.002,.003,.012);
  c=mix(dark+dawn*.13*exp(-14.*y),c,smoothstep(nearer-px,nearer+px,y));
  return c;
}
vec3 planet(vec3 at){
  vec3 n=(at-globe.xyz)/globe.w;
  vec2 q=vec2(atan(dot(n,ringAcross),dot(n,ringDown)),dot(n,axis));
  float flow=fbm(vec2(q.x*3.+.02*swift,q.y*13.)+salt);
  float churn=fbm(vec2(q.x*7.-.03*swift+2.*flow,q.y*31.+3.*flow)+salt*2.);
  float band=.5+.5*sin(19.*q.y+4.6*flow+salt);
  float fine=.5+.5*sin(61.*q.y+7.*churn);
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
  float rim=1.-sat(dot(n,normalize(cameraPosition-at)));
  return c+mix(dye[2],dye[0],.4)*pow(rim,3.)*(.12+1.1*day);
}
// The water of the ring. r counts in radii of the planet.
float lanes(float r,float px){
  float soft=1.-smoothstep(.003,.02,px),softer=1.-smoothstep(.012,.07,px);
  float v=.62+.2*(noise(vec2(r*47.,1.))-.5)*softer+.3*(noise(vec2(r*19.,7.))-.5);
  v+=.12*sin(260.*r)*soft*noise(vec2(r*9.,3.));
  v*=1.-.82*bell((r-1.79)*42.);
  return v*smoothstep(INNER,INNER+.05,r)*(1.-smoothstep(OUTER-.03,OUTER,r));
}
vec4 ring(vec3 o,vec3 d,float t){
  vec3 at=o+t*d,q=at-globe.xyz;
  vec2 p=vec2(dot(q,ringDown),dot(q,ringAcross));
  float r=length(p)/globe.w;
  if(r<INNER||r>OUTER)return vec4(0.);
  float px=t*pixel*1.2/(globe.w*max(.06,abs(dot(d,axis))));
  float a=atan(p.y,p.x);
  float body=lanes(r,px);
  // Each lane sings one voice, and the light in it runs round with the beat.
  float voice=(r-INNER)/(OUTER-INNER)*12.;
  float song=lightBand(int(voice))*(1.-smoothstep(.3,.5,abs(fract(voice)-.5)));
  float run_=pow(.5+.5*sin(a*2.-1.3*clock+voice),6.);
  vec3 lit=mix(mix(dye[0],dye[2],smoothstep(.2,.9,noise(vec2(r*13.,2.)))),vec3(1.,.95,.88),.16);
  float dim=1.-.93*shadeOf(at);
  vec3 c=lit*(.05+.95*body*body)*dim*(.75+.25*abs(dot(axis,sun)))+dye[1]*.05;
  c+=mix(dye[0],dye[2],fract(voice*.5))*song*(.12+.75*run_)*(.25+.75*dim);
  float cover=min(1.,.25+1.1*body)*.95;
  // Close by it is a river: waves, sparks of ice, and the planet upside down.
  float close=1.-smoothstep(9.,46.,t);
  if(close>0.){
    float reach=r*globe.w;
    // Counted from the camera, so that the seam is on the far side.
    float flow=(mod(a-stand+pi,tau)-pi+stand)*globe.w*1.62+1.1*clock;
    vec4 wave=fieldAt(neuralB,field3,8,vec2(reach*.55,flow*.21));
    float e=.05+.6*t*.002;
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
    water+=(lit+.3)*ice*(1.-smoothstep(4.,17.,t))*(.3+dim+2.*punch.z);
    water+=mix(dye[0],dye[2],fract(voice*.5))*song*(.1+.6*run_)*(.5+.5*body);
    c=mix(c,water,close*.85);
    cover=mix(cover,.97*smoothstep(INNER,INNER+.02,r)*(1.-smoothstep(OUTER-.01,OUTER,r)),close);
  }
  // Foam where it goes down into the lake.
  float surf=noise(vec2(at.x*2.6,at.y*3.+1.6*clock))+.5*noise(vec2(at.x*7.,at.y*9.+2.6*clock));
  c+=vec3(1.,.96,.9)*.75*bell(at.y*2.2)*smoothstep(.5,1.1,surf);
  return vec4(c,cover);
}
// Put the planet, its ring and the moon in front of c, as far as \`end\`.
vec3 things(vec3 c,vec3 o,vec3 d,float end,float moon){
  float near,edge;
  float t=meet(o,d,globe,near);
  vec3 lit=mix(dye[2],vec3(1.,.9,.8),.3);
  float out_=max(0.,near/globe.w-1.);
  float free_=step(dot(globe.xyz-o,d),end);
  c+=lit*(.24*exp(-11.*out_)+.075*exp(-2.6*out_))*free_*smoothstep(-.05,.4,dot(normalize(globe.xyz-o),d));
  float a=dot(globe.xyz-o,axis)/dot(d,axis);
  float hit=min(t,end);
  if(t<end){
    vec3 p=planet(o+t*d);
    float px=t*pixel*1.4;
    c=mix(p,c,smoothstep(globe.w-px,globe.w,near));
  }
  if(moon>.5){
    float m=meet(o,d,moonAt,edge);
    if(m<hit){
      vec3 n=(o+m*d-moonAt.xyz)/moonAt.w;
      c=mix(dye[1],dye[0],.7)*(.25+1.2*sat(dot(n,sun)+.2));
      hit=m;
    }
  }
  if(a>.02&&a<hit){
    vec4 r=ring(o,d,a);
    c=mix(c,r.rgb,r.a);
  }
  return c;
}
vec3 sky(vec3 ray,vec2 xy){
  vec3 o=cameraPosition;
  pixel=length(fwidth(ray))*.75;
  if(ray.y>=-.0004){
    vec3 above=things(heaven(ray),o,ray,1e5,0.);
    // It floats before the planet: nothing is behind a mirage.
    return vision.x>0.?apparition(above,ray):above;
  }
  float t=o.y/-ray.y;
  vec2 at=o.xz+t*ray.xz;
  // The lake. The learned waves run in it, and flatten to a mirror far away.
  float far=1./(1.+.035*t);
  vec4 wave=fieldAt(neuralB,field3,8,at*vec2(.13,.21)+vec2(.02*swift,.05*swift)+salt);
  vec2 q=at*vec2(.9,1.7)+vec2(.3,.9)*.35*clock;
  float e=.06+.004*t;
  float px=t*pixel/max(.02,-ray.y);
  float fine=1.-smoothstep(.15,.9,px);
  #define SWELL(p) (noise((p)+wave.xy)+.45*noise((p)*2.7-.4*clock+wave.zw)*fine+.16*noise((p)*7.3+.9*clock)*fine)
  float h=SWELL(q);
  vec2 g=vec2(SWELL(q+vec2(e,0.))-h,SWELL(q+vec2(0.,e))-h)/e;
  // The lake holds its breath with the song.
  g*=(.055+.02*strain().x+.02*lens.w)*mix(.25,1.,far)*(1.-.9*pause.y);
  if(splash.w>0.){
    vec2 r=at-splash.xy;
    float l=length(r),ripple=(l-3.1*splash.z)*1.5;
    g+=r/max(l,.1)*sin(4.*ripple)*exp(-ripple*ripple*.35)*splash.w*.3*exp(-.4*splash.z);
  }
  vec3 n=normalize(vec3(-g.x,1.,-g.y*1.6));
  vec3 m=reflect(ray,n);
  m.y=abs(m.y)+.002;
  vec3 mirror=things(heaven(normalize(m)),vec3(at.x,0.,at.y),normalize(m),1e5,1.);
  if(vision.x>0.)mirror=apparition(mirror,normalize(m));
  float glance=.12+.88*pow(1.-sat(dot(-ray,n)),3.);
  vec3 c=(vec3(.002,.004,.02)+dye[1]*.035+dye[0]*.012)*(1.+.5*wave.y)+mirror*mix(.42,.95,glance);
  // Sparks on the crests, more of them with the treble, in the road of light
  // that leads to the ring.
  float road=bell((at.x-mix(0.,globe.x,sat(-at.y/70.)))*.13*mix(1.,.5,sat(t/60.)));
  float glint=smoothstep(1.2,1.5,h+.16*wave.z);
  c+=mix(dye[2],vec3(1.,.95,.85),.4)*glint*(.04+.36*road)*(.35+1.1*lightLevel.w)*fine;
  c+=dye[0]*.06*lightLevel.y*glint*fine;
  // Mist where the far shore meets it.
  c=mix(c,mix(dye[2],dye[0],.38)*.3,.4*smoothstep(60.,500.,t));
  c=things(c,o,ray,t,0.);
  // Seen from the ship it floats over the water and the ring as well.
  return vision.x>0.&&vision2.w>0.?mix(c,apparition(c,ray),vision2.w):c;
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
vec3 painted(float hue){
  vec3 n=normalize(nn),v=normalize(cameraPosition-at);
  if(dot(n,v)<0.)n=-n;
  float dim=1.-.9*shadeOf(at);
  vec3 key=mix(dye[2],vec3(1.,.93,.82),.55)*1.25*dim,fill=mix(dye[1],dye[0],.4)*.42+.03;
  float front=dot(n,sun),rim=pow(1.-sat(dot(n,v)),3.);
  vec3 light=fill*(.65+.35*n.y)+key*sat(front*.85+.15);
  // In the shadow of the planet the lanterns light the sails from below.
  light+=vec3(1.,.46,.15)*(1.-dim)*.95*exp(-.75*max(0.,paint.y-.3))*(.8+.5*mass.x);
  vec3 c;
  if(kind<.5){
    float plank=st.y*17.+.02*sin(st.x*40.),seam=abs(fract(plank)-.5);
    vec3 oak=mix(vec3(.13,.05,.022),vec3(.3,.13,.05),noise(vec2(st.x*60.,plank*3.))*.7+.3*fract(floor(plank)*.37));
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
  else if(kind<${flag + 0.5})c=mix(dye[0],dye[2],hue)*(light+.25);
  else if(kind<${lamp + 0.5})c=vec3(1.,.55,.18)*(3.+3.*punch.x);
  else if(kind<${stern + 0.5}){
    c=vec3(.2,.08,.035)*light*1.4;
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
    vision: uniform(new T.Vector4()),
    vision2: uniform(new T.Vector4()),
    visionFrame: uniform(new T.Matrix3()),
    ships: uniform(matrices()),
    mirrors: uniform(matrices()),
    shipLook: uniform(Array.from({ length: fleet }, () => new T.Vector4())),
    wake: uniform(Array.from({ length: wakes }, () => new T.Vector4())),
    wakeSide: uniform(Array.from({ length: wakes }, () => new T.Vector4())),
    line: uniform([new T.Vector3(), new T.Vector3(), new T.Vector3()]),
  });
  backdrop(w, picture);
  const shape = ship();
  sail(w, shape);
  water(w);
  moon(w);

  // Music fills the sails.
  const start = 0.9;
  let time = start,
    before = start;
  w.simulations.push((dt) => {
    before = time;
    conjure(dt);
    time += dt * (0.93 + 0.2 * Math.min(1, w.meter.drive ?? 0));
  });
  const quiet = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // What the song is about to bring stands up over the far shore.
  const show = { near: 0, age: 9, struck: 0, seen: 0, power: 0, kind: 0, size: 1, az: 0, next: null };
  const toward = new T.Vector3(),
    right = new T.Vector3(),
    over = new T.Vector3(),
    level = new T.Vector3();
  const conjure = (dt) => {
    const f = w.foresight;
    show.age += dt;
    const wind = clamp(Math.max(f.signal[0] / Math.max(0.6, f.force), 0.6 * f.pause[0], f.pause[1]), 0, 1);
    if (f.struck !== show.struck) {
      show.struck = f.struck;
      if (show.next) Object.assign(show, show.next, { age: 0, power: 0.3 + 0.7 * smooth(0.25, 0.7, show.seen) });
      show.seen = 0;
      show.next = null;
    } else if (f.until < horizon) {
      // A passage that comes back brings the same place, larger.
      show.next ??= {};
      show.next.kind = f.pick('mirage', 3);
      show.next.size = 1 + 0.12 * Math.min(2, f.times) + (f.grand ? 0.22 : 0);
      show.seen = Math.max(show.seen, wind);
    }
    // Like every mirage it goes where we look: on the far shore from the lake,
    // and from the ship in the sky ahead.
    w.camera.getWorldDirection(toward);
    const sweep = Math.atan2(toward.x, -toward.z) - show.az,
      away = sweep - TAU * Math.round(sweep / TAU);
    show.az += away * (wind === 0 && show.age > 6.6 ? 1 : -Math.expm1(-2 * dt));
    const aloft = smooth(0, 1, shown);
    level.set(Math.sin(show.az), 0, -Math.cos(show.az)).lerp(toward, aloft).normalize();
    over.setFromMatrixColumn(w.camera.matrixWorld, 1).multiplyScalar(aloft);
    over.y += 1 - aloft;
    right.crossVectors(level, over).normalize();
    // Up there it stands to one side of the ship, away from the planet.
    const planetRight = plan.center.dot(right) - w.camera.position.dot(right) > 0;
    level.addScaledVector(right, (planetRight ? -0.42 : 0.42) * aloft).normalize();
    right.crossVectors(level, over).normalize();
    over.crossVectors(right, level);
    u.visionFrame.value.set(right.x, over.x, level.x, right.y, over.y, level.y, right.z, over.z, level.z);
    const left = 1 - smooth(4.2, 6.4, show.age),
      stood = show.age < 6.4 ? show.power * left : 0;
    const coming = show.next?.kind !== undefined && wind > 0.02;
    const vis = Math.max(smooth(0, 0.45, wind), stood);
    // Still thin, it grows as the stroke comes nearer.
    if (f.until < horizon) show.near = 1 - f.until / horizon;
    const rise = Math.max(wind * (0.04 + 0.3 * show.near * show.near), stood * smooth(0, 0.16, show.age));
    // It thins while we climb aboard, or it would sweep across the whole swing.
    const swing = 1 - 0.7 * 4 * aloft * (1 - aloft) - 0.2 * aloft;
    const now = coming && show.age > 6.4 ? show.next : show;
    u.vision.value.set(vis * swing * (f.calm ? 0.6 : 1), rise, mix(0.16, 0.22, aloft), now.kind);
    u.vision2.value.set(0, now.size * (1 + 0.2 * aloft), f.calm ? 0.3 * wind : wind, smooth(0, 0.5, shown));
  };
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

  const launch = (i, now) => {
    const own = now - 2.1 * i - (i ? 0.35 * Math.sin(i * 2.4) : 0);
    const s = voyage.at(own, here);
    // One ship sets out. Two more join it behind the planet, and then three.
    const joins = i === 0 ? -1e9 : i < 3 ? 17 : cycle + 17;
    const there = smooth(joins, joins + 2.5, own);
    beam.crossVectors(s.way, s.up).normalize();
    const drift = i ? (i % 2 ? 1 : -1) * 0.8 : 0;
    // On the lake they keep clear of the moon on its line.
    s.at.addScaledVector(beam, drift * mix(2, 1, s.high));
    // It pitches with the climb, heels in the turns and rides the swell.
    mast.crossVectors(beam, s.way);
    mast.applyAxisAngle(s.way, 0.05 * Math.sin(1.1 * w.time + i) + 0.09 * plan.side * s.high);
    beam.crossVectors(s.way, mast).normalize();
    const scale = size * (i ? 0.72 + 0.07 * (i % 3) : 1) * Math.max(0.001, there);
    pose.makeBasis(eye.copy(s.way).applyAxisAngle(beam, 0.035 * Math.sin(1.7 * w.time + 2 * i)), mast, beam);
    pose
      .scale(chase.setScalar(scale))
      .setPosition(s.at.addScaledVector(mast, 0.03 + 0.03 * Math.sin(1.7 * w.time + i)));
    u.ships.value[i].copy(pose);
    u.mirrors.value[i].multiplyMatrices(mirror[s.high > 0.5 ? 1 : 0], pose);
    const image = Math.abs(2 * s.high - 1) ** 6;
    u.shipLook.value[i].set(there, image, (i * 0.38) % 1, own);
  };

  w.updates.push((t, fraction) => {
    const v = w.movement.pose,
      now = before + (time - before) * fraction;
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
    const tug = voyage.at(now - 2.9 / Math.max(1.2, lead.speed), next);
    const pull = smooth(0, 1, towed);
    look.copy(tug.at).addScaledVector(tug.up, 0.55 + 3.1 * tug.high);
    beam.copy(tug.at).sub(plan.center).normalize();
    look.addScaledVector(beam, 1.7 * tug.high);
    const drop = u.moonAt.value;
    drop.set(
      mix(home.x + 2.5 * Math.sin(0.05 * w.time), look.x, pull),
      mix(home.y, look.y, pull ** 1.5) + 5 * Math.sin(Math.PI * pull),
      mix(home.z, look.z, pull),
      mix(3.4, 0.68, pull ** 0.8),
    );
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
    up.set(0, 1, 0);
    if (lakeside > 0) {
      const s = lead;
      beam.crossVectors(s.way, s.up).normalize();
      // It swings from one quarter to the other and lets the ship run ahead.
      // On the way down it goes round to the bow and looks back at the planet.
      const leg = clamp((s.t - 11) / 18),
        round = Math.PI * smooth(20.5, 27, s.t),
        swing = plan.side * (2.3 + 2.6 * Math.sin(Math.PI * leg) * Math.cos(TAU * leg)) * Math.cos(round);
      const astern = 5.6 + 3.2 * Math.sin(round) + 1.6 * Math.sin(TAU * leg) + 0.4 * v[6],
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
      const k = lakeside;
      eye.lerp(chase, k);
      eye.y = Math.max(eye.y, 0.55);
      aim.lerp(look, k);
      up.lerp(s.up, k * 0.9).normalize();
      fov = mix(fov, 54, k);
    }
    w.camera.up.copy(up);
    w.view(eye.toArray(), aim.toArray(), fov, 1.2);
    // Where that is on the ring, without a jump after a full turn.
    const { center, down: low, across } = plan;
    look.copy(w.camera.position).sub(center);
    const turned = Math.atan2(look.dot(across), look.dot(low)) - u.stand.value;
    u.stand.value += turned - TAU * Math.round(turned / TAU);
    shown = lakeside;
  });
  let shown = 0;
  // The water line is as high as the eye, however the camera bobs.
  const foot = new T.Vector3(),
    head = new T.Vector3();
  w.perch = (k) => {
    if (shown > 0.03) return null;
    foot.set(7.4 * (k - 0.5), 0, -6.1).add(w.camera.position);
    return [foot, head.copy(foot).setY(foot.y + 0.62)];
  };
  w.hero = () => ({ at: plan.center.toArray(), radius: plan.radius });
  return w;
}

function sail(w, shape) {
  // The picture of each ship in the water under it, in broken strips.
  for (const image of [true, false])
    batch(
      w,
      shape,
      fleet,
      /* glsl */ `
      vec4 card=shipLook[idx];
      mat4 m=${image ? 'mirrors' : 'ships'}[idx];
      p=(m*vec4(rigged(position,id),1.)).xyz;
      nn=mat3(m)*normal;
      kind=stuff;
      paint=vec3(card.z,position.y,card.x);
      alpha=${image ? 'card.y' : '1.'};
      if(card.x<=.001)p=vec3(0.,0.,999.);
    `,
      {
        order: image ? 1 : 3,
        code: craft,
        fragmentCode: hull,
        material: image ? { transparent: true, depthWrite: false } : {},
        fragment: image
          ? /* glsl */ `
        if(alpha<.01||paint.y<-.02||behind(at))discard;
        vec2 q=vec2(dot(at,ringAcross)*3.,paint.y*9.-2.*clock);
        float strips=smoothstep(.3,.62,noise(q)+.24*sin(paint.y*21.-3.*clock));
        gl_FragColor=vec4(painted(paint.x)*.8,alpha*(.62-.14*paint.y)*mix(1.,strips,.35+.2*paint.y));`
          : /* glsl */ `
        if(behind(at))discard;
        gl_FragColor=vec4(painted(paint.x),1.);`,
      },
    );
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
  batch(
    w,
    new T.PlaneGeometry(1, 1, 10, wakes * 2),
    1,
    /* glsl */ `
    vec4 side,c=trailAt(1.-st.y,side);
    p=c.xyz+side.xyz*(st.x*2.-1.);
    paint=vec3(c.w,side.w,length(side.xyz));
  `,
    {
      order: 2,
      code: trail,
      fragmentCode: spheres,
      material: { transparent: true, depthWrite: false },
      fragment: /* glsl */ `
      if(behind(at))discard;
      float x=abs(st.x*2.-1.),age=paint.x;
      float foam=noise(vec2(st.x*2.,age*2.)*vec2(7.*paint.z+2.,3.)+vec2(0.,-1.2*clock))*.6
        +.4*noise(vec2(st.x*25.,age*9.-3.*clock));
      float arm=bell((x-.8)*7.),middle=bell(x*(2.4+age))*exp(-.55*age);
      float a=(arm*(.35+.8*foam)+middle*(.5+.7*foam))*exp(-.42*age)*smoothstep(7.4,5.,age)*smoothstep(1.,.92,x);
      a*=.8+.8*punch.x;
      vec3 c=mix(vec3(1.,.97,.92),mix(dye[0],dye[2],.4),.35+.3*x)*(1.-.75*shadeOf(at));
      gl_FragColor=vec4(c*1.1,sat(a));`,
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
}

function moon(w) {
  batch(w, new T.SphereGeometry(1, 48, 32), 1, 'p=moonAt.xyz+position*moonAt.w;paint=position;', {
    order: 3,
    code: spheres,
    fragmentCode: spheres,
    material: { side: T.FrontSide },
    fragment: /* glsl */ `
      if(behind(at))discard;
      vec3 n=normalize(paint),v=normalize(cameraPosition-at);
      float land=.4*fbm(n.xy*2.6+salt)+.35*fbm(n.yz*3.1+salt)+.3*fbm(n.zx*4.7-salt);
      // Craters, each a dark bowl with a bright lip.
      float pits=0.,lip=0.;
      for(int i=0;i<14;i++){
        float k=float(i),a=2.4*k+salt,y=1.-2.*(k+.5)/14.;
        vec3 c=vec3(sqrt(1.-y*y)*vec2(cos(a),sin(a)),y).xzy;
        float r=.09+.2*sq(fract(k*.618)),d=distance(n,c)/r;
        pits+=smoothstep(1.,.7,d)*(.6+.4*dot(normalize(n-c+1e-4),sun));lip+=bell((d-1.)*8.)*(.5-.5*dot(normalize(n-c+1e-4),sun));
      }
      float day=smoothstep(-.12,.5,dot(n,sun))*(1.-.9*shadeOf(at));
      vec3 skin=mix(mix(dye[1],dye[0],.75),vec3(1.,.88,.9),.32)*(.55+.75*land);
      vec3 c=skin*(1.-.5*pits+.7*lip)*(day*1.25+.1)+dye[0]*.045;
      c+=dye[0]*pow(1.-sat(dot(n,v)),3.)*(.35+.4*lightLevel.y);
      gl_FragColor=vec4(c,1.);`,
  });
  // The line. It hangs in a bow.
  batch(
    w,
    new T.CylinderGeometry(1, 1, 1, 5, 24, true),
    1,
    /* glsl */ `
    float k=position.y+.5;
    p=mix(line[0],line[1],k);
    p.y-=line[2].y*4.*k*(1.-k);
    p+=vec3(position.x,position.z*.7,position.z)*.012;
    if(line[2].z<k)p=line[0];
  `,
    {
      order: 3,
      code: 'uniform vec3 line[3];' + spheres,
      fragmentCode: spheres,
      fragment: 'if(behind(at))discard;gl_FragColor=vec4(mix(vec3(1.,.85,.6),dye[2],.4)*.9,1.);',
    },
  );
}
