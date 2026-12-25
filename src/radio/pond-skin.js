import * as T from 'three';
import { batch, sheet } from './stage.js';
import { normals } from './ocean.js';
import { fry, knots, reach } from './pond-tale.js';
import { placeGLSL } from './pond-water.js';

// One skeleton for a koi, half of the sign and the dragon. grow says how much
// of a dragon each part of it is by now.
export const bones = /* glsl */ `
${placeGLSL}
uniform highp sampler2D spines;
uniform vec4 girths;
vec4 knot(int i,int k,int j){return texelFetch(spines,ivec2(2*clamp(i,0,${knots - 1})+j,k),0);}
struct Bone{vec3 at,way,side,up;float wide,grow;};
Bone boneAt(int k,float s){
  float x=clamp(s/${reach.toFixed(2)},0.,1.)*${knots - 1}.;
  int i=int(floor(x));
  float f=x-float(i);
  vec4 a=knot(i-1,k,0),b=knot(i,k,0),c=knot(i+1,k,0),d=knot(i+2,k,0);
  vec4 v=mix(b,c,f)+f*(1.-f)*.5*(mix(b-a,c-b,f)-mix(c-b,d-c,f));
  vec4 w=mix(knot(i,k,1),knot(i+1,k,1),f);
  Bone o;
  o.at=v.xyz;o.wide=mix(b.w,c.w,f);o.way=normalize(w.xyz);o.grow=w.w;
  vec2 flat_=o.way.xy+vec2(1e-4,0.);
  o.side=vec3(normalize(vec2(-flat_.y,flat_.x)),0.);
  o.up=cross(o.way,o.side);
  return o;
}
// girths: the length of each, then how much of a dragon each may be.
float longOf(int k){return k==0?girths.x:girths.y;}
float growOf(int k){return k==0?girths.z:girths.w;}
`;

const fireGLSL = /* glsl */ `
uniform vec4 ember;
// The fire of a great leap runs down them. ember: age, strength, when it lands.
float fireAt(float s){float a=ember.x-.28*s;return ember.y*smoothstep(0.,.7,a)*(1.-smoothstep(ember.z-.5,ember.z+.7,a));}
`;

const paintGLSL = /* glsl */ `
${normals}
${placeGLSL}
uniform vec4 girths;
${fireGLSL}// The colors of the two: snow with vermilion, ink with embers. On the sign
// the patches draw back and leave one spot, and that is in the other's color.
vec3 coat(float kind,vec2 skin,float side,float spot,float g,out float gold){
  float patches=fbm(skin*vec2(.62,.95)+salt+kind*17.);
  float rough=.05*(noise(skin*9.)-.5);
  float bare=.42*mark.y;
  float red=smoothstep(.0,.035,patches+rough-.5-.5*bare-.06*side*side);
  float second=smoothstep(.0,.03,fbm(skin*vec2(.85,1.2)+31.+salt)+rough-.6-.5*bare);
  vec3 fire=mix(vec3(.5,.016,.006),vec3(.86,.12,.012),noise(skin*1.7));
  vec3 snow=vec3(.72,.7,.66)*(.78+.34*noise(skin*2.6+5.)),ink=vec3(.006,.007,.011);
  vec3 c=kind<.5?mix(snow,fire,red):mix(mix(ink,fire,red),snow,second*(1.-red));
  c=kind<.5?mix(c,ink,second*(1.-red)*.9):c;
  vec3 crown=kind<.5?mix(vec3(.62,.012,.006),ink,smoothstep(.1,.8,mark.y)):vec3(.74,.71,.64);
  c=mix(c,crown,spot);
  gold=(kind<.5?.45:.9)+red*.2;
  return c;
}
`;

const scaleGLSL = /* glsl */ `
// Overlapping scales: how far from the root of one, and which one it is.
vec3 shingle(vec2 g){
  g.x+=.5*mod(floor(g.y+.5),2.);
  vec2 c=vec2(fract(g.x)-.5,fract(g.y+.5)-.5);
  return vec3(length(vec2(c.x+.5,c.y*1.1)),floor(g.x),floor(g.y+.5));
}
`;

export function skeleton(w) {
  const data = new Float32Array(2 * knots * 8);
  const map = new T.DataTexture(data, 2 * knots, 2, T.RGBAFormat, T.FloatType);
  w.uniforms.spines = { value: map };
  w.uniforms.girths = { value: new T.Vector4(5, 5, 0, 0) };
  const { dispose } = w;
  w.dispose = () => {
    map.dispose();
    dispose?.call(w);
  };
  return { data, map };
}

export function koiAndDragon(w) {
  const under = { transparent: true, depthWrite: false };
  // Shadows on the bed, or on the water when it flies.
  for (const high of [false, true])
    sheet(
      w,
      2,
      110,
      6,
      /* glsl */ `
      float s=st.x*1.06;
      u=st.y*2.-1.;
      Bone b=boneAt(idx,s);
      float lift=b.at.z-surf(b.at.y);
      float soft=${high ? '.22+.05*lift' : '.24'};
      p=b.at+b.side*u*(b.wide*(1.+.25*sin(3.*s))+soft);
      p.xy+=vec2(.3,-.36)*${high ? '(.25+lift)' : '1.1'};
      p.z=surf(p.y)${high ? '+.02' : '-1.3'};
      alpha=${high ? '.62*smoothstep(.05,.7,lift)*smoothstep(2.2,4.4,abs(p.y-LIP-.3))*smoothstep(3.6,2.4,lift)' : '.6*smoothstep(.1,-.1,lift)*smoothstep(-1.4,-.9,lift)*(1.-.3*mark.y)'};
      paint=vec3(b.wide/(b.wide+soft),0.,0.);
    `,
      {
        code: bones,
        order: high ? 4.5 : -10,
        material: under,
        fragment: /* glsl */ `
        float u=abs(st.y*2.-1.);
        gl_FragColor=vec4(.0,.008,.02,alpha*(1.-smoothstep(max(0.,2.*paint.x-1.),1.,u))*smoothstep(0.,.03,st.x)*smoothstep(1.,.9,st.x));
      `,
      },
    );
  // The body.
  sheet(
    w,
    2,
    260,
    44,
    /* glsl */ `
    float s=st.x*st.x*.35+st.x*.65,a=(st.y-.5)*tau;
    Bone b=boneAt(idx,s);
    float tall=mix(.92,.86,mark.y);
    p=b.at+b.wide*(sin(a)*b.side+tall*cos(a)*b.up);
    nor=tall*sin(a)*b.side+cos(a)*b.up;
    aft=-b.way;
    paint=vec3(sin(a),float(idx),b.grow);
    st.x=s;
  `,
    {
      code: 'varying vec3 nor,aft;' + bones,
      order: 1,
      fragmentCode: 'varying vec3 nor,aft;' + paintGLSL + scaleGLSL,
      fragment: /* glsl */ `
      float kind=floor(paint.y+.5),side=paint.x,g=paint.z,s=st.x;
      float lengthOf=kind<.5?girths.x:girths.y;
      float along=s*lengthOf,hour=scene.x;
      vec3 n=normalize(nor),v=normalize(cameraPosition-at);
      float round_=asin(clamp(side,-1.,1.));
      // Scales keep their size while the body pays out.
      vec2 grid=vec2(along*mix(8.4,6.6,g),round_*mix(5.2,3.6,g));
      vec3 cell=shingle(grid);
      float fine=1.-smoothstep(.35,1.1,length(fwidth(grid)));
      float lip=bell(9.*(cell.x-.6))*fine;
      float fleck=hash21(cell.yz+kind*31.);
      float head=1.-smoothstep(.16,.24,s);
      float scaled=1.-head*(1.-g);
      float far=length(vec2((s-.179)*lengthOf,side*mix(.5,.74,mark.y)));
      // A blaze of odd scales with a torn edge, never a disc.
      float spot=0.;
      if(far<.6&&g<1.){
        float torn=.3*(fbm(vec2(along*2.6,side*2.1)+kind*7.+salt)-.5)+.09*(noise(vec2(along*9.,round_*6.))-.5);
        spot=smoothstep(.03,-.03,far-mix(.25,.33,mark.y)-torn)*(1.-g);
      }
      float gold;
      vec3 base=coat(kind,vec2(along*1.35,round_*1.25),side,spot,g,gold);
      vec3 sun=lamp(hour)*mix(1.,1.24,max(g,.6*mark.y));
      // Every scale lies tilted on the next, and the skull is bone under skin.
      float skull=head*(1.-g);
      n+=aft*.62*(cell.x-.55)*fine*scaled;
      if(skull>0.)n+=skull*(aft*.4*(fbm(vec2(along*5.,round_*4.))-.5)+.28*(noise(vec2(along*13.,round_*9.))-.5));
      n=normalize(n);
      float key=sat(dot(n,normalize(above)));
      float wrap=sat((dot(n,normalize(above))+.35)/1.35);
      // Each scale catches the light on its free edge.
      float relief=(.76+.42*cell.x)*mix(1.,.86+.28*fleck,fine);
      vec3 c=base*(sun*(.07+.98*wrap*wrap)+airy(hour))*mix(1.,relief,scaled);
      vec3 metal=mix(vec3(.8,.78,.72),vec3(1.,.52,.14),max(g,kind));
      float run=bell(4.*(fract(.12*along-.4*swift)-.5));
      float glint=lip*scaled*(1.-.6*spot);
      c+=metal*sun*glint*(kind<.5?.14:.13)*(.35+.9*key)*(1.+lightLevel.x+.9*glintHit.z);
      c=mix(c,c+metal*sun*(.55*lip+.12*sq(cell.x))*(.25+key),g*gold);
      c+=metal*glint*run*(.12+.75*g)*(.5+lightLevel.x+punch.x);
      // In a great leap the gold that is hidden in them shows, scale by scale.
      float fire=fireAt(s);
      if(fire>0.){
        fire*=smoothstep(.1,.5,fire*1.3-.55*fleck);
        // The scales go dark, and between them it burns.
        c*=mix(vec3(1.),vec3(.42,.3,.26),fire*(1.-.6*skull));
        float heat=.55+.45*noise(vec2(along*2.6-3.*clock,round_*3.));
        c+=fire*heat*(vec3(1.,.3,.035)*(.95*lip+.16*(1.-cell.x))*scaled+vec3(.9,.2,.02)*.55*pow(1.-sat(dot(n,v)),2.));
      }
      // Pale belly plates of a dragon show at the edge.
      float plates=smoothstep(.8,.92,abs(side))*g;
      c=mix(c,vec3(.95,.72,.36)*(.5+.5*sin(along*26.))*(sun*.55+.1),.7*plates);
      // Wet: a soft sky and a small hard sun.
      vec3 r=reflect(-v,n);
      c+=sun*(kind<.5?.07:.025)*smoothstep(.55,.95,r.z);
      c+=sun*pow(sat(dot(n,normalize(v+normalize(above)))),70.)*(.55+.5*lightLevel.z);
      c+=sun*pow(sat(dot(n,normalize(v+normalize(above)))),14.)*(kind<.5?.05:.075);
      float edge=pow(1.-sat(dot(n,v)),2.2);
      c+=mix(vec3(.4,.8,.8),vec3(.45,.62,1.),hour)*edge*(kind<.5?.12:.3+.25*g);
      // Gill covers, and the crease of the mouth.
      float gill=bell((s-.205-.03*side*side)*70.)*smoothstep(.25,.6,abs(side))*(1.-g);
      c*=1.-.7*gill;
      // Nostrils, the sockets of the eyes, and a seam along the skull.
      float hollow=bell(length(vec2((s-.034)*62.,(abs(side)-.42)*7.)))+.8*bell(length(vec2((s-.092)*30.,(abs(side)-.93)*6.)));
      hollow+=.35*bell(side*16.+.6*sin(along*7.))*smoothstep(.03,.06,s);
      c*=1.-.85*sat(hollow)*skull;
      // Where the back comes out of the water a thin bright line lies round it.
      float dry=at.z-surf(at.y);
      if(abs(dry)<.1)dry+=.05*(noise(vec2(along*5.,2.2*clock))-.5);
      if(abs(dry)<.1)c+=sun*vec3(.11,.15,.17)*bell(dry*44.)*(1.-g)*smoothstep(.35,.7,noise(vec2(along*2.3-.7*clock,side*2.)));
      c=sunk(c,at,hour);
      gl_FragColor=vec4(c,1.);
    `,
    },
  );
  // Fins with rays. The tail and the back fin turn to flame on the dragon.
  sheet(
    w,
    12,
    34,
    20,
    /* glsl */ `
    int fin=idx%6,k=idx/6;
    float side=fin%2==0?-1.:1.,t=st.x,y=st.y,crest=sin(y*pi);
    float L=min(longOf(k),5.2),seat=.5*float(k);
    Bone b;
    float across,rise_=0.,g;
    float fold=1.-.36*mark.y;
    float stroke=2.6*clock+3.*float(k);
    if(fin==0){
      // Two lobes, open just as the bend reaches the tail.
      Bone root=boneAt(k,.95);
      g=root.grow;
      float fan=partAt(0.,.647+.31*t,seat);
      float u=2.*y-1.;
      float s=.95+t*(.3-.085*crest+.012*cos(15.*y))*L/longOf(k)*(1.+.7*g);
      b=boneAt(k,s);
      across=u*(.06+t*(.62+.24*fan+.1*sin(stroke-3.*t))*mix(1.,.72,g))*mix(1.,.86,mark.y);
      across+=.1*sin(stroke-5.3*t)*t;
      rise_=.05+.07*sin(9.*u+stroke)*t*t;
    }else if(fin==1){
      float s=.3+.46*t;
      b=boneAt(k,s);
      g=b.grow;
      across=(.3*sin(pi*pow(t,.7))*y+.1*sin(stroke-3.8*t)*y)*fold;
      rise_=b.wide*.9+.06*y;
      fold*=1.-g;
    }else{
      float s=fin<4?.255:.62;
      float len=fin<4?1.02:.52;
      b=boneAt(k,s+(.075*y*(fin<4?1.:.7)+t*(.055+.12*y+.04*crest))*L/longOf(k));
      Bone root=boneAt(k,s);
      g=root.grow;
      float beat_=partAt(1.,(1.-t)*.53+.28*s,seat+side*.18);
      float open=len*(.86+.2*cos(stroke*.8+.81+s*4.)+.3*beat_)*(1.-.75*g)*fold;
      across=side*(root.wide*.82+t*open*(.6+.42*crest-.34*y));
      rise_=-.08-t*(.1+.1*sin(stroke-2.4*t));
      fold*=1.-g;
    }
    p=b.at+b.side*across+b.up*rise_;
    paint=vec3(float(k)+.1*float(fin==1?1:0),g,mark.y);
    alpha=mix(1.,fold,float(fin!=0));
  `,
    {
      code: bones,
      order: 2,
      material: under,
      fragmentCode: placeGLSL + fireGLSL,
      fragment: /* glsl */ `
      float kind=floor(paint.x+.05),back=step(.05,fract(paint.x)),g=paint.y;
      float line=mix(st.y,st.x,back),x=mix(st.x,st.y,back),hour=scene.x;
      float vein=.5+.5*cos(tau*17.*(line+.03*sin(5.*x)));
      vec3 c=kind<.5?mix(vec3(.5,.1,.05),vec3(.66,.68,.7),smoothstep(.05,.45,x)):mix(vec3(.02,.018,.026),vec3(.42,.2,.09),smoothstep(.12,.95,x));
      c=mix(c,mix(vec3(.6,.03,.008),vec3(1.,.42,.07),x),max(g,.85*fireAt(.6)));
      c*=(.66+.42*vein)*(lamp(hour)*.86+airy(hour))*(1.+.35*lightLevel.z);
      c=sunk(c,at,hour);
      float a=(.78-.4*x+.3*pow(vein,3.))*smoothstep(0.,.05,line)*(1.-smoothstep(.95,1.,line))*smoothstep(1.,.93,x+.03*vein);
      gl_FragColor=vec4(c,a*alpha);
    `,
    },
  );
  // Eyes of the fish.
  batch(
    w,
    new T.SphereGeometry(1, 20, 12),
    4,
    /* glsl */ `
    float side=idx%2==0?-1.:1.;
    Bone b=boneAt(idx/2,.092);
    float r=.066*(1.-b.grow);
    p=b.at+b.side*side*b.wide*.86+b.up*b.wide*.36+r*(position.x*b.way+position.y*b.side+position.z*b.up);
    paint=position;
  `,
    {
      code: bones,
      order: 1,
      fragmentCode: placeGLSL,
      material: { side: T.FrontSide },
      fragment: /* glsl */ `
      float r=length(paint.xy);
      // Sunk, black and wet, with a dull bronze edge.
      vec3 c=mix(vec3(.002,.003,.005),vec3(.16,.075,.018),bell(7.*(r-.86)));
      c+=.5*bell(11.*length(paint.xy-vec2(-.21,.31)));
      gl_FragColor=vec4(sunk(c*lamp(scene.x),at,scene.x),1.);
    `,
    },
  );
}

// What a dragon has and a koi has not. It all grows out of the same skeleton.
export function regalia(w) {
  const under = { transparent: true, depthWrite: false };
  // Barbels, which become the whiskers.
  sheet(
    w,
    4,
    50,
    2,
    /* glsl */ `
    float side=idx%2==0?-1.:1.;
    u=st.x;
    Bone b=boneAt(idx/2,.012);
    float g=growOf(idx/2)*step(.001,b.grow);
    vec2 fish=vec2(-.03+.16*u-.16*u*u,.1+.3*u);
    float wave=sin(5.5*u-3.*clock+side+float(idx));
    vec2 long_=vec2(1.0+1.3*sin(1.9*u)-3.1*u*u,.2+1.35*u+.3*u*wave);
    vec2 q=mix(fish,long_,smoothstep(0.,1.,g));
    q.x+=(st.y-.5)*mix(.03,.085,g)*(1.-.68*u);
    p=b.at+b.way*q.x+b.side*side*q.y+vec3(0.,0.,mix(.02,.12+.3*u,g));
    paint=vec3(g,u,mark.y);
  `,
    {
      code: bones,
      order: 8,
      material: under,
      fragmentCode: placeGLSL,
      fragment: /* glsl */ `
      vec3 c=mix(vec3(.62,.36,.12),mix(vec3(1.,.55,.12),vec3(1.,.9,.6),paint.y),paint.x);
      gl_FragColor=vec4(sunk(c*(lamp(scene.x)+.1),at,scene.x),.95*(1.-.8*paint.z)*bell((st.y-.5)*2.6));
    `,
    },
  );
  // The mane and the crest: tongues of flame with the rays of a fin.
  sheet(
    w,
    2 * 128,
    12,
    4,
    /* glsl */ `
    int k=idx/128;
    float i=float(idx%128),t=st.x,y=st.y*2.-1.,grown=growOf(k),long_,wide_,hue;
    if(grown<=0.){p=vec3(0.,0.,-99.);alpha=0.;}
    else{
      Bone b;
      vec2 from,dir;
      float up,layer=0.,limb=1.;
      float r=fract(i*.61803+.2*A.x),sway=sin(3.1*clock+i*1.7-4.*t);
      if(i<34.){
        // Round the back of the head.
        layer=floor(i/17.);
        float a=(mod(i,17.)+.5*layer)/16.*2.-1.;
        b=boneAt(k,.012);
        from=vec2(-.16-.24*(1.-abs(a))-.2*layer,a*(.47-.08*layer));
        float turn_=a*(1.05-.25*layer)+.12*sway*t;
        dir=vec2(-cos(turn_),sin(turn_));
        long_=(.75+.6*r+.45*abs(a)*(1.-layer))*(1.+.16*punch.y);
        wide_=.12;
        up=.06+.13*layer+.1*t*(1.-t);
        hue=.2*r;
      }else if(i<112.){
        // Down the back, leaning to alternate sides.
        float s=.055+.9*(i-34.)/78.;
        b=boneAt(k,s);
        float hand=mod(i,2.)*2.-1.;
        from=vec2(0.,.03*hand);
        float turn_=hand*(.08+.1*r)+.2*sway*t;
        dir=vec2(-cos(turn_),sin(turn_));
        float hit=partAt(1.,s,.38*i);
        long_=(.56+.2*r)*mix(1.,.42,s)*(1.+.7*hit);
        wide_=.085*mix(1.,.55,s);
        up=b.wide*.9+.3*sin(pi*t*.8)*mix(1.,.5,s);
        hue=.35+.3*r;
      }else{
        // Tufts at the elbows.
        float leg=floor((i-112.)/4.);
        float s=leg<2.?.2:.6;
        float hand=mod(leg,2.)*2.-1.;
        b=boneAt(k,s);
        // They come out of the body with the leg, never before it.
        limb=smoothstep(.5,1.,b.grow);
        from=vec2((-.32-.05*mod(i,4.))*limb,hand*mix(b.wide*.55,b.wide+.42,limb));
        float turn_=hand*(.35*(mod(i,4.)-1.))+.2*sway*t;
        dir=vec2(-cos(turn_),sin(turn_));
        long_=.5+.25*r;
        wide_=.08;
        up=-.1;
        hue=.1;
      }
      float g=smoothstep(.35,1.,b.grow)*smoothstep(.2,1.,grown)*limb;
      long_*=g;
      dir=normalize(dir);
      float body=pow(max(0.,sin(pi*min(1.,.12+.88*pow(t,.8)))),.8)*wide_;
      vec2 q=from+dir*t*long_+vec2(-dir.y,dir.x)*(y*body*g+.13*sin(4.5*t+i)*t*long_);
      p=b.at+b.way*q.x+b.side*q.y+b.up*up;
      paint=vec3(hue,t,g);
      alpha=smoothstep(0.,.2,g);
    }
  `,
    {
      code: bones,
      order: 7,
      material: under,
      fragmentCode: placeGLSL,
      fragment: /* glsl */ `
      float y=abs(st.y*2.-1.),t=paint.y;
      float hair=.5+.5*cos(18.*(st.y-.5)+3.*sin(4.*t));
      vec3 c=mix(vec3(.2,.006,.006),vec3(.72,.06,.01),smoothstep(0.,.6,t+paint.x*.5));
      c=mix(c,vec3(1.,.46,.1),smoothstep(.6,1.1,t+.3*paint.x));
      c*=(.62+.5*hair)*(lamp(scene.x)*1.1+airy(scene.x))*(1.+.4*lightLevel.x);
      c+=vec3(1.,.5,.16)*.1*bell((y-.9)*8.);
      gl_FragColor=vec4(c,alpha*(1.-smoothstep(.86,1.,y))*smoothstep(0.,.06,t)*(1.-smoothstep(.9,1.,t)));
    `,
    },
  );
  // Legs, reaching and folding by turns, with four claws each.
  sheet(
    w,
    2 * 20,
    22,
    12,
    /* glsl */ `
    int k=idx/20,n=idx%20;
    if(growOf(k)<=0.){p=vec3(0.,0.,-99.);alpha=0.;}
    else{
      bool limb=n<4;
      float leg=limb?float(n):floor(float(n-4)/4.),toe=limb?0.:mod(float(n-4),4.);
      float hand=mod(leg,2.)*2.-1.,front=step(leg,1.5);
      Bone b=boneAt(k,mix(.615,.205,front));
      float g=smoothstep(.5,1.,b.grow);
      float gait=sin(1.9*clock+leg*1.7+2.*front+float(k));
      vec2 A_=vec2(0.,b.wide*.55),E=vec2(-.42+.12*gait,b.wide+.5),H=vec2(.22+.34*gait,b.wide+.78+.1*gait);
      float u=st.x,a=(st.y-.5)*tau;
      vec2 c,d;
      float r;
      if(limb){
        c=mix(mix(A_,E,u),mix(E,H,u),u);
        d=normalize(mix(E-A_,H-E,u));
        r=mix(.23,.095,smoothstep(0.,.72,u))+.055*bell((u-.95)*9.);
        r*=smoothstep(1.03,.97,u);
      }else{
        float fan=(toe-1.35)*.62;
        vec2 way=turn(fan)*normalize(H-E);
        c=H+way*(.07+.42*u)+vec2(-way.y,way.x)*.09*sin(pi*u)*(toe<1.5?-1.:1.);
        d=way;
        r=.062*(1.-u)*(1.+.5*bell((u-.18)*7.))+.004;
      }
      c*=g;r*=g;
      vec2 e=vec2(-d.y,d.x);
      vec2 q=c+e*r*sin(a);
      p=b.at+b.way*q.x+b.side*hand*q.y+b.up*(r*cos(a)-.12-.1*u+(limb?0.:.05*sin(pi*u)));
      paint=vec3(float(k),limb?u:2.+u,sin(a));
      st.x=c.x*2.+c.y*7.;
    }
  `,
    {
      code: bones,
      order: 4.8,
      fragmentCode: paintGLSL + scaleGLSL,
      fragment: /* glsl */ `
      vec3 n=viewNormal(at),v=normalize(cameraPosition-at);
      if(dot(n,v)<0.)n=-n;
      float key=sat((dot(n,normalize(above))+.3)/1.3),hour=scene.x;
      vec3 c;
      if(paint.y>1.5)c=mix(vec3(.75,.36,.1),vec3(1.,.95,.82),smoothstep(2.05,2.35,paint.y));
      else{
        vec3 cell=shingle(vec2(st.x,asin(clamp(paint.z,-1.,1.))*2.6));
        c=paint.x<.5?mix(vec3(1.,.93,.82),vec3(1.,.2,.02),smoothstep(.5,.05,paint.y)):mix(vec3(.05,.045,.07),vec3(.9,.2,.02),smoothstep(.5,.05,paint.y));
        c=mix(c,vec3(1.,.62,.18),.35+.5*bell(8.*(cell.x-.62)));
        c*=.8+.4*cell.x;
      }
      c*=lamp(hour)*(.2+1.1*key)+airy(hour);
      c+=lamp(hour)*pow(sat(dot(n,normalize(v+normalize(above)))),50.)*.5;
      gl_FragColor=vec4(sunk(c,at,hour),1.);
    `,
    },
  );
}

// Three shoals of small fish. Twelve are long and twenty-four are short, which
// is just what the eight trigrams need.
export function small(w) {
  const list = Array.from({ length: 2 * fry }, () => new T.Vector4());
  w.uniforms.minnows = { value: list };
  const swim = /* glsl */ `
  ${placeGLSL}
  uniform vec4 minnows[${2 * fry}];
  // s from the nose to the tip of the tail, both ends included.
  vec3 minnow(int i,float s,float across,float up){
    vec4 a=minnows[2*i],b=minnows[2*i+1];
    float long_=i<12?1.02:.46;
    float line=scene.w,x=(.5-s)*long_;
    float bend=(1.-.93*line)*(.03+.09*s*s)*long_*1.4*sin(b.x-5.*s);
    vec2 q=turn(a.w)*vec2(x,across+bend);
    return a.xyz+vec3(q,up);
  }
  float slim(float s){return (sqrt(sat(s/.14))*(1.-.9*smoothstep(.22,.8,s)))*mix(.078,.07,scene.w);}
  `;
  for (const shadow of [true, false])
    sheet(
      w,
      fry,
      shadow ? 10 : 22,
      shadow ? 2 : 12,
      /* glsl */ `
      float s=st.x*.8,a=(st.y-.5)*tau;
      float wide=slim(s)*(idx<12?1.:.86);
      ${
        shadow
          ? `p=minnow(idx,st.x,(st.y-.5)*(2.*wide+.16),0.);
             float lift=p.z-surf(p.y);
             p.xy+=vec2(.2,-.24)*(1.+max(0.,lift));p.z=surf(p.y)-1.3;alpha=.26;`
          : 'p=minnow(idx,s,wide*sin(a),wide*.9*cos(a));'
      }
      float hue=fract(float(idx)*.618+.13*salt);
      paint=vec3(hue,sin(a),scene.w);
      st.x=s;
    `,
      {
        code: swim,
        order: shadow ? -9 : 1,
        material: shadow ? { transparent: true, depthWrite: false } : {},
        fragmentCode: shadow ? '' : normals + placeGLSL,
        fragment: shadow
          ? 'gl_FragColor=vec4(0.,.01,.02,alpha*(1.-smoothstep(.1,1.,abs(st.y*2.-1.)))*falloff(st.x));'
          : /* glsl */ `
        vec3 n=viewNormal(at);
        n.z=abs(n.z);
        float hour=hourAt(at.xy),key=sat((dot(n,normalize(above))+.3)/1.3);
        float patches=noise(vec2(st.x*7.+paint.x*50.,paint.y*1.4));
        vec3 c;
        // Tarnished silver, old copper and blood.
        c=paint.x<.4?mix(vec3(.2,.23,.25),vec3(.5,.52,.5),patches):paint.x<.72?mix(vec3(.5,.48,.44),vec3(.55,.03,.01),smoothstep(.5,.56,patches)):mix(vec3(.32,.05,.012),vec3(.72,.2,.04),patches);
        c*=.55+.6*smoothstep(1.,.2,abs(paint.y));
        c=mix(c,vec3(.8,.34,.08)*(.6+.7*patches),.6*paint.z);
        c*=lamp(hour)*(.16+1.1*key)+airy(hour)+.22*paint.z;
        c+=lamp(hour)*pow(sat(dot(n,normalize(vec3(-.3,.35,1.)))),60.)*.5;
        c=mix(c,vec3(.01),.9*bell(26.*(st.x-.11))*smoothstep(.55,.75,abs(paint.y)));
        c=mix(c,sunk(c,at,hour),1.-.8*paint.z);
        gl_FragColor=vec4(c,1.);
      `,
      },
    );
  sheet(
    w,
    fry * 3,
    8,
    5,
    /* glsl */ `
    int i=idx/3,part=idx%3;
    float t=st.x,y=st.y*2.-1.,big=i<12?1.:.5;
    if(part==0)p=minnow(i,.74+t*(.26-.07*(1.-y*y)),y*(.012+.14*big*t*mix(1.,.55,scene.w)),.01);
    else{
      float side=part==1?-1.:1.;
      p=minnow(i,.28+.12*st.y*(1.-t)+.1*t,side*(.04*big+t*.17*big*(1.-.7*scene.w)*(.8+.2*sin(clock*5.+float(i)))),-.01);
    }
    paint=vec3(fract(float(i)*.618+.13*salt),t,scene.w);
  `,
    {
      code: swim,
      order: 2,
      material: { transparent: true, depthWrite: false },
      fragmentCode: placeGLSL,
      fragment: /* glsl */ `
      float hour=hourAt(at.xy);
      vec3 c=mix(vec3(.4,.14,.04),vec3(.5,.5,.48),paint.y)*(lamp(hour)*.85+airy(hour));
      c*=.7+.4*cos(26.*st.y);
      c=mix(c,sunk(c,at,hour),1.-.8*paint.z);
      gl_FragColor=vec4(c,(.85-.5*paint.y)*smoothstep(0.,.1,st.y)*smoothstep(1.,.9,st.y));
    `,
    },
  );
  return list;
}
