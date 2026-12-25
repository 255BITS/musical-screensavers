import * as T from 'three';
import { stageGLSL, scatter, sheet } from '../stage.js';
import { noCull, shader } from '../../world.js';
import { metalGLSL, rim, sheetHalf, well } from './epicycle-parts.js';
import { uniform } from '../../world.js';
import { dialGLSL, cartoucheGLSL } from './epicycle-words.js';

// The plate the machine stands on: midnight lacquer with gold dust in it, an
// engraved chart of the sky, a graduated brass ring with a window for each of the
// twelve bands, and in the middle the picture itself, as enamel and gold leaf
// inside the line that was drawn.
const chart = /* glsl */ `
  uniform sampler2D poured,cushion,haze;
  uniform vec4 inked,front,stuff;     // front: where the enamel was poured and how far it ran
  uniform float loose,fade;
  uniform vec4 place;
  varying vec2 p;
  varying vec3 at;
  float inlay(float d,float wide,float aa){return sat((wide-abs(d))/aa+.5)*min(1.,2.*wide/aa);}
  vec2 around(float x,float n){return vec2(abs(fract(x*n+.5)-.5)/n,mod(floor(x*n+.5),n));}

  vec3 lacquer(vec3 v,vec2 p,float r,float aa){
    vec4 cloud=fieldAt(neuralA,field1,16,p*1.3+salt);
    float deep=fbm(p*1.7+.35*cloud.xy+salt);
    vec3 c=mix(vec3(.0025,.006,.022),vec3(.006,.022,.066),deep);
    // Each palette has a lacquer of its own: blue, wine, pine or aubergine.
    vec3 dyed=dye[0]/(.08+dot(dye[0],vec3(.3,.55,.15)));
    c=mix(c,dyed*mix(.0045,.017,deep),.62);
    // Gold dust under the lacquer, thicker toward the edge.
    float grain=0.;
    for(int i=0;i<2;i++){
      vec2 g=p*(i==0?95.:47.)+7.*float(i),n=floor(g);
      float h=hash21(n+31.*float(i));
      vec2 o=vec2(hash21(n+3.1),hash21(n+7.7))*.6+.2;
      float d=length(fract(g)-o);
      float keep=smoothstep(.93-.1*smoothstep(.9,3.,r)-.05*cloud.z,1.,h);
      grain+=keep*smoothstep(.2,.05,d)*(.35+.65*sq(sin(h*90.+3.*v.x*9.+.6*swift)))/(1.+aa*(i==0?95.:47.)*2.);
    }
    c+=brass*grain*.34;
    vec3 n=normalize(vec3(.02*cloud.zw,1.));
    c+=room(reflect(-v,n))*(.009+.35*pow(1.-sat(v.z),4.));
    return c;
  }
  // Fine gold lines let into the lacquer.
  float engraved(vec2 p,float r,float a,float aa){
    float g=0.;
    float turns=a/tau;
    g+=inlay(r-1.9,.004,aa)+.8*inlay(r-1.86,.0016,aa)+.55*inlay(r-1.42,.0014,aa)+.5*inlay(r-.95,.0014,aa)+.5*inlay(r-.47,.0014,aa);
    vec2 t=around(turns,72.);
    float major=step(mod(t.y,6.),.5);
    g+=inlay(t.x*r*tau,.0018,aa)*step(1.86-.05-.06*major,r)*step(r,1.86);
    t=around(turns,12.);
    g+=.4*inlay(t.x*r*tau,.0014,aa)*step(.47,r)*step(r,1.8);
    // The path of the sun, off center.
    float e=length(p-vec2(.31,.22)*(.6+.4*movement.x));
    g+=.6*inlay(e-1.36,.0016,aa)+.35*inlay(e-1.31,.0012,aa);
    t=around(atan(p.y-.22,p.x-.31)/tau+.01*swift,120.);
    g+=.4*inlay(t.x*e*tau,.0012,aa)*step(1.31,e)*step(e,1.36);
    // The moon through its month.
    t=around(turns+.5/28.,28.);
    vec2 m=vec2(t.x*r*tau*sign(fract(turns*28.)-.5),r-1.64);
    float l=length(m),old=t.y/28.*tau,k_=cos(old)*sqrt(max(0.,.0036-m.y*m.y));
    float bright=t.y<14.?step(k_,m.x):step(m.x,-k_);
    g+=(.55*inlay(l-.06,.0016,aa)+.75*bright*sat((.054-l)/aa+.5))*step(abs(r-1.64),.08);
    // A rose of thirty-two points.
    float k=cos(8.*a)*.5+.5,k2=cos(16.*a+pi)*.5+.5;
    g+=.5*inlay(r-.16-.24*pow(k,6.),.0016,aa*2.)+.35*inlay(r-.16-.12*pow(k2,4.),.0014,aa*2.);
    return g;
  }
  vec3 bezel(vec2 p,float r,float a,vec3 v,float aa,inout float cover){
    float in_=${rim.toFixed(2)},out_=${(rim + 0.19).toFixed(2)};
    vec2 er=p/r;
    vec3 along=vec3(-er.y,er.x,0.);
    float x=(r-(in_+out_)*.5)/((out_-in_)*.5);
    float teeth=clamp(cos(a*300.)*2.,-1.,1.)*.007;
    cover=sat((r-in_)/aa+.5)*sat((out_+teeth-r)/aa+.5);
    if(cover<=0.)return vec3(0.);
    float bevel=smoothstep(.82,1.,abs(x))*sign(x);
    float groove=(abs(x)-.52);
    float lines=(noise(vec2(r*700.,3.))-.5)*smoothstep(.005,.0015,aa);
    vec3 n=normalize(vec3(er*(bevel+.7*bell(groove*22.)*sign(groove)*sign(x)+.22*lines),1.));
    vec3 c=metal(n,along,v,at,brass,.6);
    // Twelve windows, one for each band of the music.
    float s=a/tau*12.+.5,f=fract(s)-.5;
    int band=int(mod(floor(s)+12.,12.));
    float w=max(abs(x)-.42,(abs(f)*tau*r/12.-.43)/.09);
    float win=sat(-w*.09/aa+.5);
    float level=lightBand(band);
    vec3 glow=dye[band%3];
    vec3 glass=glow*(.04+1.2*level*level*smoothstep(level+.12,level-.1,abs(f)*2.)+.7*max(pluck[band],0.));
    glass+=.1*room(reflect(-v,vec3(0.,0.,1.)));
    vec2 t=around(a/tau,360.);
    float five=step(mod(t.y,5.),.5);
    float cut=inlay(t.x*tau*r,.0016,aa)*step(.52,abs(x))*step(abs(x),mix(.66,.78,five));
    c=mix(c,vec3(.02,.01,.004),.85*cut);
    c=mix(c,glass,win);
    c*=1.-.45*bell((w*.09)/(.006+aa));
    return c;
  }
  // Cathedral glass: panes in lead, each poured and tilted by itself, and dark until
  // a light passes behind it. o is the place in the picture at rest.
  // Each pane runs out from its middle, molten at the edge, until it meets its lead,
  // and goes the same way: w is how much of this place it covers.
  float ran(vec2 middle,float late){return sat((front.z-length(middle-front.xy)-.15*late)/.5);}
  vec4 leaded(vec2 o,vec2 p,vec3 n,vec3 v,float aa,float shift,float size){
    vec2 g=o*5.2*size+17.,cell=floor(g),f=g-cell,who=vec2(0.),to=vec2(0.);
    float d1=9.,d2=9.;
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
      vec2 c=vec2(float(x),float(y)),h=vec2(hash21(cell+c+3.7),hash21(cell+c+91.3));
      vec2 k=c+.12+.76*h-f;
      float d=dot(k,k);
      if(d<d1){d2=d1;d1=d;who=cell+c;to=k;}else d2=min(d2,d);
    }
    d1=sqrt(d1);d2=sqrt(d2);
    float edge=(d2-d1)*.5/5.2;
    float run=ran(p+to/(5.2*size),hash21(who+5.3)),shore=.1*sq(1.-run)-.002;
    if(run<=0.)return vec4(0.);
    float h=hash21(who+shift),h2=hash21(who+47.1+shift);
    vec3 a=h<.62?dye[0]:h<.88?dye[1]:dye[2];
    // Deep color: what the pane swallows it swallows twice.
    a-=.8*min(a.r,min(a.g,a.b));
    a=a/(.02+max(a.r,max(a.g,a.b)));
    a=mix(a*a,a,.12+.3*h2);
    float streak=fbm(o*vec2(9.,3.)*(.7+.6*h2)+13.*h);
    float seeds=smoothstep(.8,.95,noise(o*70.+7.*h));
    // Light behind it: the lamp of the machine, and a slow shaft that crosses.
    vec2 toPen=pen.xy-at.xy;
    float near=exp(-1.6*dot(toPen,toPen)/max(.04,place.z*place.z))*min(1.,pen.w);
    float shaft=bell((dot(p,vec2(.8,-.6))-1.3*sin(.21*swift))*1.15);
    float thru=.018+.075*h2*h2+(.36+.2*lightLevel.x)*shaft*(.35+.65*h2)+.6*near;
    vec3 c=a*thru*.82*(.12+1.25*streak*streak+.3*streak)*(1.+.5*seeds);
    // Every pane lies at a slightly different angle in its lead.
    vec3 m=normalize(n+vec3((h-.5)*.34+.1*(noise(o*13.)-.5),(h2-.5)*.34+.1*(noise(o*13.+5.)-.5),0.));
    c+=room(reflect(-v,m))*(.022+.25*pow(1.-sat(v.z),4.));
    c+=vec3(1.3,1.1,.8)*pow(sat(dot(m,normalize(normalize(vec3(-.55,.72,.62))+v))),240.)*.5;
    c*=1.-.6*smoothstep(.045,.008,edge);
    // The lead, a round came with a dull shine.
    float came=.0105,k=edge/came;
    vec2 way=normalize(to+1e-4);
    vec3 ln=normalize(vec3(way*sat(k)*.9,1.));
    vec3 lead=vec3(.006,.006,.008)+vec3(.055,.06,.075)*room(reflect(-v,ln));
    float hot=sat(3.*(1.-run))*exp(-max(0.,edge-shore)*70.);
    c=mix(c,vec3(1.9,.62,.12)*(.35+.65*hot),.85*hot);
    float pane=smoothstep(-aa,aa,edge-shore),set=smoothstep(.7,1.,run);
    return vec4(mix(lead,c,smoothstep(came-aa,came+aa,edge)),max(pane,set));
  }
  vec4 gild(vec2 p,vec3 n,vec3 v,vec4 grain,float aa){
    // Leaf comes in small squares and never lies quite flat.
    vec2 g=turn(.31)*p*3.1,cell=floor(g),f=fract(g);
    float tone=hash21(cell+salt);
    float seam=bell(min(min(f.x,1.-f.x),min(f.y,1.-f.y))/3.1/(.004+aa));
    float age=fbm(p*6.+.4*grain.xy);
    float run=ran(turn(-.31)*(cell+.5)/3.1,tone);
    vec2 in_=abs(f-.5);
    float laid=run>=1.?1.:smoothstep(aa*3.1,-aa*3.1,max(in_.x,in_.y)-.52*run);
    // Fine lines are chased into every leaf, each square its own way.
    vec2 cut=turn(tone*5.)*p;
    float chased=bell((abs(fract(cut.x*46.+.6*age)-.5))*7.)*smoothstep(.012,.004,aa);
    vec3 m=normalize(n+vec3(.3*(age-.45)+.06*(tone-.5),.3*(fbm(p*5.+9.)-.45),0.));
    vec3 c=vec3(1.,.66,.22)*(.62*room(reflect(-v,m))+.16)*(.8+.3*tone);
    c+=vec3(1.7,1.25,.65)*pow(sat(dot(m,normalize(normalize(vec3(-.55,.72,.62))+v))),26.);
    // Worn through to the red clay in places, and cracked.
    c=mix(c,vec3(.10,.018,.008),.5*smoothstep(.56,.74,age));
    return vec4(c*(1.-.45*seam)*(1.-.42*chased)*(.55+.7*age),laid);
  }
  void main(){
    float r=length(p),a=atan(p.y,p.x);
    float aa=max(length(dFdx(p)),length(dFdy(p)));
    vec3 v=normalize(cameraPosition-at);
    float body=smoothstep(${(rim + 0.2).toFixed(2)}+aa,${(rim + 0.2).toFixed(2)},r);
    float alpha=max(body,loose)*fade;
    if(alpha<=0.)discard;
    // The floor of the dial lies in a well, a little below the crystal.
    vec2 low=r<${rim.toFixed(2)}?p-v.xy/max(v.z,.2)*${well.toFixed(2)}:p;
    vec3 c=lacquer(v,low,length(low),aa);
    // The wall of the well keeps the light off the floor near it.
    if(r<${rim.toFixed(2)})c*=1.-.75*smoothstep(1.72,2.06,length(low-vec2(.09,-.11)));
    vec2 uv=p/vec2(${(2 * sheetHalf[0]).toFixed(3)},${(2 * sheetHalf[1]).toFixed(3)})+.5;
    vec2 e=min(uv,1.-uv);
    float inside=smoothstep(0.,.03,min(e.x,e.y));
    vec4 soft=texture2D(cushion,uv)*inside,far=texture2D(haze,uv)*inside;
    float gold=engraved(low,length(low),atan(low.y,low.x),aa)*step(r,${rim.toFixed(2)});
    // Out on the table: arcs of a larger sky and a border of rays.
    if(r>${(rim + 0.18).toFixed(2)}){
      float d1=length(abs(p)-vec2(3.6,.0)),d2=length(p*vec2(1.,1.)+vec2(0.,6.2));
      gold+=.5*inlay(r-2.42,.002,aa)+.35*inlay(r-2.47,.0014,aa)+.4*inlay(d1-.92,.0018,aa)+.3*inlay(d1-.7,.0014,aa);
      vec2 t=around(a/tau,144.);
      gold+=.3*inlay(t.x*r*tau,.0014,aa)*step(2.47,r)*step(r,2.56+.08*step(mod(t.y,4.),.5));
      c*=1.-.6*bell((r-${(rim + 0.2).toFixed(2)})*9.);
    }
    float free=named<=0.||wordsTake.z<=0.?1.:sat((plated(p,runOut())-.012)/aa+.5);
    vec4 leafTone=fieldAt(neuralB,field2,8,p*3.+salt);
    float lit=.2+.5*sat(dot(reflect(-v,vec3(0.,0.,1.)),vec3(-.4,.7,.5)))+.35*leafTone.x*.5;
    c=mix(c,brass*(lit+.9*far.g),sat(gold)*(.5+.3*light(r))*free);
    // The wet line lights up the lacquer around it.
    vec3 hue=mix(ramp(.45+.4*sin(.3*swift+2.*a),0.),vec3(1.,.7,.35),.25);
    c+=hue*(.10*soft.g+.16*far.g)*(1.-.45*inked.z)*(.7+.6*punch.x);

    // The picture: pour the enamel out from the pen until it meets the wire.
    if(inked.z>.002){
      vec4 fan=texture2D(poured,uv);
      float wind=abs(fan.r)*inside;
      float cover=smoothstep(.3,.7,wind),second=smoothstep(1.3,1.7,fan.r*inside),pit=smoothstep(.2,.9,-fan.r*inside);
      vec4 grain=fieldAt(neuralA,field2,8,p*2.6+salt);
      cover*=step(length(p-front.xy),front.z);
      if(cover>0.){
        vec2 d=vec2(.0052,.0093)*1.2;
        vec2 slope=vec2(texture2D(cushion,uv+vec2(d.x,0.)).r-texture2D(cushion,uv-vec2(d.x,0.)).r,
                        texture2D(cushion,uv+vec2(0.,d.y)).r-texture2D(cushion,uv-vec2(0.,d.y)).r);
        slope+=.35*vec2(texture2D(haze,uv+vec2(.02,0.)).r-texture2D(haze,uv-vec2(.02,0.)).r,
                        texture2D(haze,uv+vec2(0.,.035)).r-texture2D(haze,uv-vec2(0.,.035)).r);
        vec3 n=normalize(vec3(-slope*.55,1.));
        // Where this place lies when the picture is at rest.
        vec2 o=p+fan.zw/(abs(fan.r)<.4?(fan.r<0.?-.4:.4):fan.r);
        // The horse's legs cross as it trots. Only its saddle cloth is a second layer.
        vec2 cloth=abs(o-vec2(.125,.013))-vec2(.33,.25);
        second*=1.-step(abs(stuff.w-1.),.5)*smoothstep(0.,.03,max(cloth.x,cloth.y));
        vec4 main_=vec4(0.),other=vec4(0.);
        if(second<1.&&pit<1.)main_=leaded(o,p,n,v,aa,salt,1.);
        if(second>0.)other=stuff.z<.5?gild(o,n,v,grain,aa)*vec4(vec3(.62),1.):leaded(o+4.,p,n,v,aa,salt+5.,1.35);
        vec4 glaze=mix(main_,other,second);
        if(pit>0.){
          // An opening is a pane of black glass. The windows of the church are lit.
          float gone=smoothstep(0.,.25,front.z-length(p-front.xy));
          vec3 night=vec3(.0008,.001,.0022)+room(reflect(-v,normalize(n+vec3(.12*grain.xy,0.))))*(.006+.2*pow(1.-sat(v.z),4.));
          if(stuff.w>1.5){
            vec4 pane=leaded(o+9.,p,n,v,aa,salt+2.,1.9);
            float flame=.25+1.1*sq(fbm(o*3.+vec2(0.,-.35*swift)))*2.,deep=dot(pane.rgb,vec3(1.));
            night=(mix(pane.rgb,vec3(1.,.27,.035)*(.03+2.2*deep),.8)*(1.2+.9*lightLevel.x)+vec3(.05,.011,.001))*flame;
          }
          glaze=mix(glaze,vec4(night,gone),pit);
        }
        vec3 paint=glaze.rgb;
        cover*=glaze.a;
        // Light from the pen, and a pulse of the beat through the enamel.
        vec3 l=pen.xyz-at;
        paint*=.9+.3*lightLevel.x;
        paint+=paint*vec3(1.,.8,.5)*pen.w*.2/(.12+3.*dot(l,l));
        // Dark where it meets the raised wire.
        paint*=.5+.5*smoothstep(.45,.95,soft.r);
        c=mix(c,paint,cover);
      }
    }
    engrave(c,gold,p,aa,v,at);
    if(r>1.9&&r<2.3){
      float cover;
      vec3 b=bezel(p,r,a,v,aa,cover);
      c*=1.-.6*bell((r-${rim.toFixed(2)})*16.)*step(r,${rim.toFixed(2)});
      c=mix(c,b,cover);
    }
    // A lamp above the middle; the corners belong to the night.
    c*=mix(.38,1.12,exp(-.13*r*r));
    gl_FragColor=vec4(c,alpha);
  }
`;

export function plate(w, { order, place, fade, loose, ...own }) {
  const vert = /* glsl */ `
    uniform vec4 place;
    varying vec2 p;
    varying vec3 at;
    void main(){
      p=position.xy;
      at=vec3(place.xy+p*place.z,place.w);
      gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
    }`;
  const u = { ...w.uniforms, place, fade, loose, named: uniform(0), ...own };
  const m = shader(
    u,
    vert,
    stageGLSL + metalGLSL + dialGLSL + 'float light(float r){return lightLevel.y*exp(-r*.4);}' + chart,
    {
      transparent: true,
      depthFunc: T.AlwaysDepth,
      depthWrite: true,
    },
  );
  const mesh = noCull(new T.PlaneGeometry(26, 26), m, order);
  w.scene.add(mesh);
  return mesh;
}

// Stars and the figures between them, let into the lacquer in gold. They come
// from the scene's generators, so every visit has a sky of its own.
export function heavens(w, { order, place, fade }) {
  const spot = /* glsl */ `
    uniform vec4 place,inked,wordsTake;
    ${cartoucheGLSL}
    uniform float fade;
    uniform sampler2D poured;
    // The picture covers the stars it lies on.
    float bare(vec2 p){
      float shown=smoothstep(0.,.3,wordsTake.x)*(1.-smoothstep(.55,1.,wordsTake.y))*step(.001,wordsTake.z);
      if(plated(p,shown)<.03)return 0.;
      vec2 uv=p/vec2(${(2 * sheetHalf[0]).toFixed(3)},${(2 * sheetHalf[1]).toFixed(3)})+.5;
      if(max(abs(uv.x-.5),abs(uv.y-.5))>.5)return 1.;
      return 1.-inked.z*smoothstep(.3,.7,abs(textureLod(poured,uv,0.).r));
    }
    vec2 star(int i){
      readFields(i*37+5);
      float a=tau*(float(i)*.38196+.05*A.x)+.6*B.y;
      float r=sqrt((float(i%60)+.6)/60.)*3.7+.16*C.x;
      return vec2(r*cos(a),r*sin(a)*.8);
    }`;
  sheet(
    w,
    56,
    1,
    1,
    /* glsl */ `
    vec2 a=star(idx),b=star(idx+(idx%3==0?8:idx%3==1?21:13));
    vec2 d=b-a;
    float l=length(d);
    alpha=bare(a)*bare(b)*fade*.34*smoothstep(.85,.6,l)*step(length(a),${rim.toFixed(2)}+step(${(rim + 0.2).toFixed(2)},length(a))*9.);
    if(abs(length(a+.5*d)-${rim}-.1)<.14||abs(length(b)-${rim}-.1)<.14||abs(length(a)-${rim}-.1)<.14)alpha=0.;
    p=vec3(a+d*mix(.1,.9,st.x)+normalize(vec2(-d.y,d.x))*(st.y-.5)*.006,.001);
    p=vec3(place.xy+p.xy*place.z,place.w+p.z*place.z);
    paint=vec3(1.,.72,.36)*(.6+.5*lightBand(idx));
  `,
    {
      code: spot,
      order,
      material: { transparent: true, depthTest: false, depthWrite: false },
      fragment: 'gl_FragColor=vec4(paint,alpha*smoothstep(0.,.3,.5-abs(st.y-.5)));',
    },
  );
  scatter(
    w,
    120,
    /* glsl */ `
    vec2 a=star(idx);
    float bright=sq(fract(id*.61803));
    p=vec3(place.xy+a*place.z,place.w+.002*place.z);
    if(abs(length(a)-${rim}-.1)<.14||bare(a)<=0.&&plated(a,1.)<.05)p.x=1e3;
    size=(.018+.036*bright)*place.z*(1.+.9*max(0.,pluck[idx%12]));
    paint=mix(vec3(1.,.74,.4),vec3(.7,.85,1.),step(.6,fract(id*.377)))*(.35+.6*bright+1.*lightBand(idx));
    alpha=.8*fade*bare(a);
    angle=.2*A.x;
  `,
    {
      code: spot,
      order: order + 1,
      fragment: /* glsl */ `
      vec2 q=abs(st);
      float r=length(st);
      float cross_=exp(-q.x*22.)*exp(-q.y*3.2)+exp(-q.y*22.)*exp(-q.x*3.2);
      float intensity=(.9*cross_+smoothstep(.22,.12,r)+.12*exp(-r*r*7.))*smoothstep(1.,.7,r);
      gl_FragColor=vec4(paint,intensity*alpha);
    `,
    },
  );
}
