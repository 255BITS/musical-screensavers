import { clamp, mix, random, smooth } from '../../random.js';
import { album, albumGLSL } from './parts.js';
import { stage } from './studio.js';

// The oldest trick at the dinner table. We draw back from the old picture and it
// is a tablecloth, laid with glasses, candles and porcelain. One small tug, and
// on the beat it is whipped away and sails up behind the table. Everything
// rocks and rings and stays where it is, on the next picture. Almost everything:
// one clementine takes its leave. Then we sink into the cloth.
//
// The table is the plane y = 0, x to the right and z towards us, in the units
// of the frame: seen from straight above at `focal` the picture fills it exactly.
const focal = 2.1,
  border = 0.6,
  drop = 0.42,
  corner = 0.34;
const scale = 1.28;
const most = 30,
  flames = 4;

// What stands there. Outlines are [radius, height] from the middle of the foot,
// and `stuff` says what it is made of.
const porcelain = 0,
  glass = 1,
  brass = 2,
  wax = 3,
  flask = 4,
  peel = 5,
  tea = 6;
const things = {
  plate: {
    foot: 0.17,
    tall: 0.04,
    parts: [
      [
        porcelain,
        [0.001, 0.014],
        [0.12, 0.014],
        [0.145, 0.02],
        [0.225, 0.042],
        [0.232, 0.047],
        [0.224, 0.05],
        [0.15, 0.033],
        [0.12, 0.026],
        [0.001, 0.026],
      ],
    ],
  },
  goblet: {
    foot: 0.1,
    tall: 0.56,
    parts: [
      [
        glass,
        [0.105, 0],
        [0.104, 0.007],
        [0.05, 0.016],
        [0.014, 0.034],
        [0.011, 0.12],
        [0.012, 0.2],
        [0.03, 0.226],
        [0.082, 0.27],
        [0.112, 0.335],
        [0.116, 0.4],
        [0.106, 0.48],
        [0.092, 0.56],
        [0.089, 0.56],
      ],
    ],
  },
  carafe: {
    foot: 0.15,
    tall: 0.62,
    parts: [
      [
        flask,
        [0.14, 0],
        [0.165, 0.03],
        [0.17, 0.1],
        [0.14, 0.2],
        [0.075, 0.3],
        [0.046, 0.38],
        [0.044, 0.5],
        [0.06, 0.58],
        [0.078, 0.62],
        [0.074, 0.62],
      ],
    ],
  },
  candle: {
    foot: 0.13,
    tall: 0.8,
    flame: 0.835,
    parts: [
      [
        brass,
        [0.135, 0],
        [0.138, 0.016],
        [0.11, 0.032],
        [0.05, 0.046],
        [0.024, 0.07],
        [0.022, 0.1],
        [0.042, 0.125],
        [0.022, 0.15],
        [0.018, 0.22],
        [0.03, 0.27],
        [0.02, 0.3],
        [0.034, 0.33],
        [0.066, 0.352],
        [0.066, 0.364],
        [0.036, 0.366],
        [0.036, 0.4],
        [0.03, 0.4],
      ],
      [
        wax,
        [0.029, 0.38],
        [0.028, 0.6],
        [0.027, 0.785],
        [0.022, 0.795],
        [0.008, 0.788],
        [0.004, 0.788],
        [0.004, 0.812],
        [0.001, 0.814],
      ],
    ],
  },
  stub: {
    foot: 0.1,
    tall: 0.2,
    flame: 0.225,
    parts: [
      [brass, [0.12, 0], [0.135, 0.02], [0.13, 0.024], [0.1, 0.012], [0.001, 0.012]],
      [
        wax,
        [0.075, 0.012],
        [0.075, 0.16],
        [0.07, 0.172],
        [0.05, 0.166],
        [0.02, 0.158],
        [0.004, 0.158],
        [0.004, 0.185],
        [0.001, 0.187],
      ],
    ],
  },
  cup: {
    foot: 0.12,
    tall: 0.15,
    parts: [
      [
        porcelain,
        [0.09, 0],
        [0.1, 0.01],
        [0.165, 0.028],
        [0.168, 0.034],
        [0.09, 0.022],
        [0.05, 0.022],
        [0.055, 0.034],
        [0.09, 0.07],
        [0.108, 0.115],
        [0.114, 0.15],
        [0.109, 0.15],
        [0.1, 0.112],
      ],
      [tea, [0.102, 0.122], [0.001, 0.122]],
    ],
    ear: true,
  },
  bowl: {
    foot: 0.15,
    tall: 0.14,
    parts: [
      [
        porcelain,
        [0.09, 0],
        [0.095, 0.02],
        [0.16, 0.06],
        [0.205, 0.115],
        [0.215, 0.145],
        [0.208, 0.147],
        [0.19, 0.11],
        [0.14, 0.06],
        [0.001, 0.045],
      ],
    ],
  },
  clementine: {
    foot: 0.05,
    tall: 0.12,
    parts: [
      [
        peel,
        ...Array.from({ length: 13 }, (_, i) => {
          const a = (i / 12 - 0.5) * Math.PI;
          const dent = 0.012 * Math.exp(-(((i - 12) / 1.6) ** 2));
          return [Math.max(0.001, 0.076 * Math.cos(a)), 0.066 * Math.sin(a) - dent];
        }),
      ],
    ],
  },
};

// Where they stand: around the picture, never on it, so that nothing is in the
// frame at either end. Low things in front, so that they do not hide the cloth.
function lay(ax, ay) {
  const side = ax + border * 0.5,
    back = -(ay + border * 0.5),
    front = ay + border * 0.52;
  const tight = ay > ax;
  const list = [
    ['candle', -ax * 0.86, back],
    ['candle', ax * 0.86, back],
    ['goblet', -ax * 0.52, back + 0.03],
    ['carafe', 0.06, back - 0.02],
    ['goblet', ax * 0.5, back + 0.02],
    ['goblet', side + 0.02, back + 0.55],
    ['goblet', -side - 0.01, back + 0.6],
    ['plate', -side, 0.12],
    ['plate', side, 0.12],
    ['stub', -side + 0.1, front - 0.16],
    ['stub', side - 0.1, front - 0.16],
    ['plate', -ax * (tight ? 0.56 : 0.52), front],
    ['cup', tight ? side : 0, tight ? 0.75 : front],
    ['plate', ax * (tight ? 0.56 : 0.46), front],
    ['bowl', -side, -ay * 0.38],
  ];
  if (tight) list.push(['goblet', side, -ay * 0.35], ['cup', -side, ay * 0.55]);
  const [, x, z] = list.find(([name]) => name === 'bowl');
  // The last one of these lies on top of the others.
  for (let i = 0; i < 5; i++)
    list.push([
      'clementine',
      x + 0.125 * Math.cos(i * 1.26 + 0.4),
      z + 0.125 * Math.sin(i * 1.26 + 0.4),
      0.151,
    ]);
  list.push(['clementine', x + 0.01, z, 0.271]);
  return list;
}

function service(T, list) {
  const data = { position: [], normal: [], stuff: [], item: [] },
    index = [];
  const add = (geometry, stuff, item) => {
    const first = data.item.length;
    const { position, normal } = geometry.attributes;
    data.position.push(...position.array);
    data.normal.push(...normal.array);
    for (let i = 0; i < position.count; i++) {
      data.stuff.push(stuff);
      data.item.push(item);
    }
    for (const i of geometry.index.array) index.push(first + i);
    geometry.dispose();
  };
  list.forEach(([name], item) => {
    for (const [stuff, ...line] of things[name].parts)
      add(
        new T.LatheGeometry(
          line.map(([x, y]) => new T.Vector2(x, y)),
          name === 'clementine' ? 20 : 36,
        ),
        stuff,
        item,
      );
    if (things[name].ear)
      add(new T.TorusGeometry(0.038, 0.009, 8, 20).translate(0.137, 0.095, 0), porcelain, item);
  });
  const geometry = new T.BufferGeometry();
  for (const [key, values] of Object.entries(data))
    geometry.setAttribute(key, new T.Float32BufferAttribute(values, values.length / data.item.length));
  geometry.setIndex(index);
  return geometry;
}

const ease = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * t * (t * (6 * t - 15) + 10);
};

export const tablecloth = {
  name: 'tablecloth',
  proxy: 'ribbons',
  seconds: 7.8,
  calm: true,
  // Two cloths of different light and color, or the change is not seen at once.
  suits: (a, b) => 0.58 + 0.14 * Math.abs(a[3] - b[3]) + 0.12 * Math.abs(a[4] - b[4]),
  make(kit) {
    const { T, renderer } = kit;
    const pages = album(kit),
      deep = stage(kit);
    const vectors = (n) => Array.from({ length: n }, () => new T.Vector4());
    const own = {
      ...pages.uniforms,
      eye: { value: new T.Vector3(0, focal, 0) },
      right: { value: new T.Vector3(1, 0, 0) },
      above: { value: new T.Vector3(0, 0, -1) },
      ahead: { value: new T.Vector3(0, -1, 0) },
      open: { value: 0 }, // 1 while it is a table in a room
      slide: { value: 0 }, // how far the old cloth has gone
      gust: { value: 0 }, // the wind it makes
      drift: { value: new T.Vector2() },
      since: { value: 0 }, // seconds since it was pulled
      place: { value: vectors(most) }, // x, y, z, size
      sway: { value: vectors(most) },
      stand: { value: vectors(most) }, // x, z, radius and height of what throws a shadow
      lamps: { value: vectors(flames) }, // where the flames are, and how bright
    };
    const world = `${albumGLSL}
      uniform vec3 eye,right,above,ahead;
      uniform float open,slide,gust,since;
      uniform vec2 drift;             // the old cloth in the air: up, and away
      uniform vec4 lamps[${flames}];
      const float border=${border},drop=${drop},corner=${corner};
      vec2 table(){return aspect+border;}
      vec4 project(vec3 p){
        vec3 v=p-eye;
        float w=dot(v,ahead);
        return vec4(${focal.toFixed(2)}*vec2(dot(v,right),dot(v,above))/aspect,(24.*w-4.8)/23.8,w);
      }
      vec3 tinted(vec3 c,float l){return c*l/max(luma(c),.02);}
      // The light of the candles, and of a lamp that hangs over the table.
      vec3 glow(vec3 p,vec3 n){
        vec3 sum=vec3(0.);
        for(int i=0;i<${flames};i++){
          vec3 d=lamps[i].xyz-p;
          float r=dot(d,d);
          sum+=lamps[i].w*(.35+.65*max(dot(n,d)/sqrt(r+1e-4),0.))/(1.+7.*r);
        }
        return sum*vec3(1.,.62,.28);
      }
      // A cloth at a place on it: the picture, a braid of gold, and a border
      // woven in the deepest color of the picture.
      vec3 cloth(bool old,vec2 s,bool fine){
        vec2 uv=frame(vec2(s.x,-s.y)),o=abs(s)-aspect;
        float out_=max(o.x,o.y);
        vec3 pic=old?(fine?was(uv):wasSoft(uv,1.)):(fine?will(uv):willSoft(uv,1.));
        if(out_<0.)return pic;
        vec3 mean=old?wasSoft(vec2(.5),8.):willSoft(vec2(.5),8.);
        vec3 near=old?wasSoft(uv,6.):willSoft(uv,6.);
        vec3 c=max(vec3(0.),mix(vec3(luma(mean)),mix(mean,near,.5),1.7));
        c=min(tinted(c+vec3(.012,.008,.012),.105),vec3(.4));
        // A trellis with a flower in every window.
        vec2 g=vec2(s.x+s.y,s.x-s.y)*4.2,k=fract(g)-.5;
        float lattice=1.-ramp(.02,.06,.5-max(abs(k.x),abs(k.y)));
        float petals=length(k)-.2-.1*cos(4.*atan(k.y,k.x));
        c*=.86+(fine?.75:.4)*max(lattice,(1.-ramp(-.03,.03,petals))*ramp(.05,.09,length(k)));
        vec3 gold=vec3(.86,.6,.28);
        float along_=o.x>o.y?s.y:s.x;
        float braid=gauss((out_-.026)*62.)*(.7+.3*sin(along_*150.+sign(out_-.026)*1.5));
        braid+=gauss((out_-.06)*160.)+gauss((out_-border-.33)*40.);
        return mix(c,gold*.62,clamp(braid,0.,1.));
      }
      // The table as something above it sees it, for glass and brass.
      vec3 below(vec2 s){
        vec2 far=abs(s)-table();
        if(max(far.x,far.y)>0.)return vec3(.035,.022,.016);
        bool old=s.y+slide<table().y+drop;
        return cloth(old,old?s+vec2(0.,slide):s,false)*.85;
      }`;
    const back = kit.pass(
      `${world}
      void main(){
        // A dark dining room: boards, a wall, two tall windows with snow behind.
        vec2 v=plane(st);
        vec3 d=normalize(ahead*${focal.toFixed(2)}+right*v.x+above*v.y);
        vec3 c;
        const float ground=-1.7,wall=-8.;
        float t=d.y<0.?(ground-eye.y)/d.y:1e3;
        vec3 p=eye+d*t;
        vec3 warm=vec3(1.,.6,.3);
        if(p.z>wall){
          float board=p.x*1.6;
          float k=hash21(vec2(floor(board),3.));
          float seam=ramp(0.,.05,abs(fract(board)-.5)*-1.+.5);
          c=vec3(.26,.135,.07)*(.6+.6*k)*(.75+.25*noise(vec2(board*7.,p.z*1.2+9.*k)))*(.35+.65*seam);
          c*=.25+1.2*exp(-.03*dot(p.xz,p.xz));
          // Moonlight falls in through the windows.
          vec2 m=vec2(abs(p.x)-2.5,p.z-wall);
          c+=vec3(.05,.08,.15)*(1.-ramp(.5,.85,abs(m.x)))*exp(-.7*m.y);
          vec2 under=max(abs(p.xz)-table()+.1,0.);
          c*=.2+.8*ramp(0.,1.3,length(under));
        }else{
          p=eye+d*(wall-eye.z)/d.z;
          float y=p.y-ground;
          c=1.7*mix(vec3(.1,.052,.04),vec3(.055,.08,.074),ramp(1.18,1.24,y))*(.5+.8*exp(-.05*p.x*p.x));
          // Panels below, paper with a faint pattern above.
          vec2 b=vec2(abs(fract(p.x*.8)-.5),abs(y-.62));
          c*=1.+.5*gauss((max(b.x-.38,(b.y-.4)*.8))*40.)*step(y,1.18)+.9*gauss((y-1.21)*18.)+.8*gauss((y-.1)*12.);
          c*=1.+.16*cos(p.x*7.)*cos(y*5.)*step(1.24,y);
          vec2 w=vec2(abs(p.x)-2.5,y-2.75);
          float hole=(1.-ramp(.86,.94,abs(w.x)))*(1.-ramp(1.6,1.7,abs(w.y)));
          float bars=ramp(.015,.05,abs(w.x))*ramp(.015,.05,abs(fract(w.y*1.02+.5)-.5));
          vec3 night=vec3(.05,.085,.17)*(1.1-.12*w.y);
          for(int i=0;i<3;i++){
            float s=9.+5.*float(i);
            vec2 f=vec2(p.x+.1*sin(age+p.y*2.),p.y+age*(.35+.08*float(i)))*s*.5;
            vec2 id=floor(f);
            vec2 o=fract(f)-.5-.5*(vec2(hash21(id+float(i)),hash21(id+7.))-.5);
            night+=vec3(.17,.2,.26)*(1.-ramp(.05,.2,length(o)))*step(.45,hash21(id+3.));
          }
          c=mix(c,night,hole*bars);
          // A garland of small lights, out of focus.
          float x=p.x*2.2,id=floor(x);
          float hang=2.4-.4*cos(p.x*1.26);
          float l=length(vec2(fract(x)-.5,(y-hang+.25*(hash21(vec2(id,2.))-.5))*2.2));
          vec3 hue=mix(warm,mix(wasSoft(vec2(hash21(vec2(id,5.)),.5),6.),willSoft(vec2(hash21(vec2(id,5.)),.5),6.),ramp(.4,.6,q))+.12,.45);
          c+=hue*(1.-ramp(.22,.34,l))*(.45+.3*sin(age*2.+id*2.4)+.4*pulse.w*step(.5,fract(id*.5)));
          c+=warm*.03*exp(-1.5*(y-hang)*(y-hang));
        }
        c+=(hash21(gl_FragCoord.xy)-.5)/255.;
        gl_FragColor=vec4(mix(q<.5?was(st):will(st),c,ramp(0.,.02,open)),1.);
      }`,
      own,
    );

    // One grid for either cloth. It is laid out for the shape of the frame.
    const [across, down] = [150, 120];
    const linen = new T.PlaneGeometry(2, 2, across, down);
    const drape = `${world}
      uniform float older;
      varying vec3 at;
      varying vec2 home;
      varying float hangs;
      // Where the table ends the cloth hangs down in folds.
      vec3 laid(vec2 s){
        vec2 h=table()-corner,o=abs(s)-h;
        float d=length(max(o,0.))+min(max(o.x,o.y),0.)-corner;
        if(d<=0.)return vec3(s.x,0.,s.y);
        vec2 way=normalize(max(o,1e-5))*sign(s),rim=s-way*d;
        float a=rim.x*sign(way.y+.001)-rim.y*sign(way.x+.001)+.6*atan(way.y,way.x);
        float round_=min(d,.06),low=max(d-.05,0.);
        float fold=low*(.16*sin(a*13.+1.)+.1*sin(a*23.));
        return vec3(rim+way*(round_*.8+low*.1+fold),-low-.012*step(0.,d-.03)).xzy;
      }
      vec3 where(vec2 s){
        if(older<.5)return laid(s);
        vec2 m=s-vec2(0.,slide);
        vec3 p=laid(m);
        p.y+=.005;
        // Pulled over the far edge it does not hang: it sails up behind the
        // table with its picture upright, and the air fills it.
        float o=-m.y-table().y+.12;
        if(o<=0.||slide<=0.)return p;
        float free=ramp(0.,.45,slide)*ramp(0.,.25,o);
        float rise=1.28*(1.-exp(-1.7*o));
        float belly=.3*sin(min(o,3.)*1.05)*gauss(s.x*.45);
        float wave=min(o,1.)*(.09*sin(o*4.4-since*9.)+.05*sin(o*7.+s.x*2.6-since*12.));
        vec3 f=vec3(s.x*(1.-.05*min(o,2.))+.12*o*sin(since*1.7+.5),o*sin(rise),-table().y+.12-o*cos(rise)+belly+wave);
        f.y+=.05*sin(s.x*3.-since*6.)*min(o,1.);
        // Free of the table it drifts away through the room and comes down.
        f+=vec3(.5*hand,drift.x,-drift.y)*vec3(drift.y*.2,1.,1.);
        return mix(p,f,free);
      }
      void main(){
        home=position.xy*(table()+drop);
        at=where(home);
        hangs=max(max(abs(home.x)-table().x,home.y-table().y),0.);
        gl_Position=project(at);
      }`;
    const older = { value: 0 };
    const sheet = kit.mesh(
      linen,
      drape,
      `${world}
      uniform float older;
      uniform vec4 stand[${most}];
      varying vec3 at;
      varying vec2 home;
      varying float hangs;
      void main(){
        bool old=older>.5;
        vec3 c=cloth(old,home,true);
        if(open>0.){
          vec3 n=normalize(cross(dFdy(at),dFdx(at))),v=normalize(eye-at);
          n*=sign(dot(n,v)+1e-5);
          // Threads, and small creases that run along the pull.
          vec2 weave=home*190.;
          float fine=1.-ramp(.15,.45,fwidth(weave.x));
          float thread=(sin(weave.x)*sin(weave.y))*.05*fine;
          float pull=old?ramp(0.,.4,slide):0.;
          float crease=(fbm(home*vec2(2.2,1.4)+salt+(old?3.:9.))-.5)*.5+pull*.35*(noise(home*vec2(14.,1.5))-.5);
          float key=.72+.32*max(dot(n,normalize(vec3(-.35,.85,.4))),0.);
          float shade=1.;
          if(abs(at.y)<.03){
            for(int i=0;i<${most};i++){
              vec4 s=stand[i];
              if(s.z<=0.)continue;
              // It leans away from the lamp over the middle of the table.
              vec2 d=at.xz-s.xy,way=normalize(s.xy+vec2(.05,.4))*(.08+.42*s.w);
              float along_=clamp(dot(d,way)/dot(way,way),0.,1.);
              float r=length(d-way*along_)-s.z*mix(1.,.6,along_);
              shade*=1.-(.5-.34*along_)*(1.-ramp(-.05,.05+.13*along_,r));
              shade*=1.-.3*exp(-14.*max(length(d)-s.z,0.));
            }
          }
          vec3 lit=c*(key+thread+crease*.16)*shade;
          lit+=(c*.9+.02)*glow(at+n*.02,n)*1.5*mix(1.,shade,.5);
          // Light comes through the sail from the windows and the candles.
          float up=ramp(.05,.4,at.y);
          lit=mix(lit,c*(.78+.3*dot(n,normalize(vec3(-.5,.3,.8))))*(1.+crease*.3),up);
          lit*=mix(1.,.62,ramp(0.,.3,hangs)*(1.-up));
          c=mix(c,lit,open);
        }
        gl_FragColor=vec4(land(c),1.);
      }`,
      { ...own, older },
      { depth: true },
    );

    // A wide table and a long one, made now because it takes a while.
    const sets = [lay(16 / 9, 1), lay(1, 16 / 9)].map((list) => service(T, list));
    const dishes = new T.BufferGeometry();
    const dinner = kit.mesh(
      dishes,
      `${world}
      attribute float stuff,item;
      uniform vec4 place[${most}],sway[${most}];
      varying vec3 at,out_,self,level;
      varying float kind;
      vec3 turned(vec4 r,vec3 v){return v+2.*cross(r.xyz,cross(r.xyz,v)+r.w*v);}
      void main(){
        int i=int(item+.5);
        level=turned(sway[i],position)*place[i].w;
        at=place[i].xyz+level;
        out_=turned(sway[i],normal);
        self=position;kind=stuff;
        gl_Position=project(at);
      }`,
      `${world}
      varying vec3 at,out_,self,level;
      varying float kind;
      // What a ray from here meets: the table, or the room with its windows.
      vec3 around(vec3 p,vec3 r){
        if(r.y<-.02){
          vec2 s=p.xz-r.xz*(p.y/r.y);
          return mix(below(s),vec3(.07,.045,.035),ramp(1.5,5.,length(s-p.xz)));
        }
        vec2 w=vec2(abs(r.x)-.42,r.y-.42);
        float pane=(1.-ramp(.12,.15,abs(w.x)))*(1.-ramp(.24,.28,abs(w.y)))*ramp(.01,.03,abs(w.x))*ramp(.01,.03,abs(w.y));
        vec3 c=vec3(.1,.068,.056)+vec3(.62,.75,1.)*pane;
        return c+vec3(1.,.8,.55)*pow(max(r.y,0.),30.)*.8;
      }
      vec3 sparks(vec3 p,vec3 r,float hard){
        vec3 sum=vec3(0.);
        for(int i=0;i<${flames};i++)sum+=lamps[i].w*pow(max(dot(r,normalize(lamps[i].xyz-p)),0.),hard);
        return sum*vec3(1.,.75,.42);
      }
      void main(){
        vec3 v=normalize(eye-at),n=normalize(out_);
        n*=sign(dot(n,v)+1e-5);
        vec3 r=reflect(-v,n),mirror=around(at,r),fire=glow(at,n);
        float f=pow(1.-max(dot(n,v),0.),3.),day=.5+.5*dot(n,normalize(vec3(-.35,.85,.4)));
        vec3 c;
        if(kind<.5){
          // White porcelain with a line of gold and one of blue near its edge.
          float rad=length(self.xz);
          vec3 ware=vec3(.93,.9,.85);
          ware=mix(ware,vec3(.09,.17,.36),gauss((rad-.178)*110.)*step(self.y,.06));
          ware=mix(ware,vec3(.09,.17,.36),gauss((self.y-.095)*150.)*step(.06,self.y));
          c=ware*(.16+.5*day*day)+ware*fire*1.1+mirror*(.05+.6*f)+sparks(at,r,90.)*.9;
          float gold=max(ramp(.224,.227,rad),max(gauss((rad-.166)*200.)*step(self.y,.04),ramp(.144,.147,self.y)));
          c=mix(c,vec3(.95,.66,.3)*(mirror*1.2+.12+fire),gold);
        }else if(kind<1.5||abs(kind-4.)<.5){
          vec3 through=refract(-v,n,.82);
          c=around(at,through)*vec3(.92,.96,.95)*(1.-.4*f);
          // Wine keeps its level while the glass leans. We see it through the
          // wall, or look down through the glass on its surface.
          bool jug=kind>2.5;
          float top=(jug?.2:.375)*${scale},wide=(jug?.135:.108)*${scale},foot=(jug?.012:.232)*${scale};
          float over=level.y-top;
          vec3 red=vec3(.36,.012,.035);
          if(over<0.){
            if(level.y>foot){
              float clear=pow(max(dot(n,v),0.),2.);
              c=red*(.3+.8*day)+vec3(.55,.03,.05)*clear*(.12+luma(c))+fire*vec3(.5,.05,.04);
            }
          }else if(v.y>.01){
            vec2 dip=level.xz-v.xz*over/v.y;
            float rim=length(dip)/wide;
            c=mix(c,red*(.7+1.1*ramp(.75,1.,rim))+vec3(.3,.2,.2)*ramp(.6,1.,dip.y/wide)*.4,1.-ramp(.95,1.,rim));
          }
          c+=mirror*(.08+.85*f)+vec3(.62,.66,.7)*(.5*f+.02)+sparks(at,r,220.)*1.8+fire*.05;
          c+=vec3(.9,.95,1.)*.35*ramp(.552,.557,self.y)*step(self.y,.6);
        }else if(kind<2.5){
          c=vec3(1.,.7,.34)*(mirror*1.25+.03+.1*day+fire*.5)+vec3(1.,.8,.5)*sparks(at,r,50.);
        }else if(kind<3.5){
          float hot=exp(-11.*max((self.y>.25?.79:.165)-self.y,0.));
          c=vec3(.84,.76,.62)*(.2+.4*day)+vec3(1.,.55,.2)*(.12+.75*hot)+fire*.3;
          c=mix(c,vec3(.02),step(length(self.xz),.0045));
        }else if(kind<5.5){
          float pore=noise(self.xz*230.+self.y*170.);
          vec3 skin=mix(vec3(.95,.33,.03),vec3(1.,.45,.06),day)*(.88+.2*pore);
          skin=mix(skin,vec3(.14,.2,.05),1.-ramp(.007,.012,length(self.xz)+step(self.y,0.)));
          c=skin*(.18+.6*day*day)+skin*fire+(mirror*.1+sparks(at,r,24.)*.35)*(.5+pore)+vec3(1.,.4,.1)*.06*f;
        }else{
          c=vec3(.28,.09,.015)*(.6+.6*day)+mirror*(.1+.6*f)+sparks(at,r,200.)*1.4;
        }
        // The dark that lies close to the cloth.
        c*=.72+.28*ramp(0.,.05,at.y);
        c=c/(1.+.22*luma(c));
        gl_FragColor=vec4(land(c),1.);
      }`,
      own,
      { depth: true },
    );
    const quad = new T.PlaneGeometry(2, 2);
    const wicks = new T.InstancedBufferGeometry();
    wicks.index = quad.index;
    wicks.setAttribute('position', quad.attributes.position);
    wicks.instanceCount = flames;
    const fire = kit.mesh(
      wicks,
      `${world}
      varying vec2 at;
      varying float force,own_;
      void main(){
        vec4 l=lamps[gl_InstanceID];
        at=position.xy;own_=float(gl_InstanceID);force=l.w;
        // Always upright, and wide enough for its halo.
        vec3 p=l.xyz+(right*at.x+vec3(0.,1.,0.)*at.y)*.36;
        gl_Position=project(p);
        gl_Position.z-=.03*gl_Position.w;
      }`,
      `${world}
      varying vec2 at;
      varying float force,own_;
      void main(){
        vec2 p=at*.36;
        // The wind of the cloth lays it over, and it stands up again.
        float y=p.y+.028;
        float bend=(.02*sin(age*7.+own_*2.)+.015*sin(age*13.+own_*5.)+.5*gust*sin(own_*1.7+age*17.)*.5+.45*gust)*y*6.;
        p.x-=bend*y*2.;
        float tall=.105*(.72+.28*force)*(1.+.12*sin(age*9.+own_*3.));
        float k=clamp(y/tall,0.,1.);
        float wide=.0165*sqrt(k)*pow(1.-k,.75)*2.1;
        float in_=1.-ramp(wide*.55,wide+.002,abs(p.x));
        in_*=step(0.,y)*step(y,tall);
        vec3 c=mix(vec3(.9,.34,.05),vec3(1.,.86,.55),ramp(0.,.55,in_)*ramp(0.,.3,k))*in_*1.5;
        c+=vec3(.12,.2,.7)*gauss(length(vec2(p.x*1.3,y-.006))*70.)*.8;
        float r=length(at*vec2(1.,.9));
        c+=vec3(1.,.55,.22)*(.2*exp(-r*7.)+.05*exp(-r*2.6))*(1.-ramp(.6,1.,r));
        gl_FragColor=vec4(c*force*open,1.);
      }`,
      own,
      { depth: true, depthWrite: false, transparent: true, blending: T.AdditiveBlending },
    );
    const finish = kit.pass(
      `uniform sampler2D map;
      void main(){
        vec3 c=textureLod(map,st,0.).rgb;
        gl_FragColor=vec4(mix(mix(was(st),c,ramp(0.,.16,q)),will(st),ramp(.84,.99,q)),1.);
      }`,
      { map: { value: null } },
    );

    const tip = new T.Quaternion(),
      axis = new T.Vector3(),
      lift = new T.Vector3();
    const { eye, right, above, ahead, place, sway, stand, lamps } = own;
    let list, shape, nature, pulled, before;
    return ({ prev, next, pass, target, first }) => {
      const { q, age, duration, calm, sound } = pass;
      const { x: ax, y: ay } = kit.u.aspect.value;
      if (first) {
        pulled = null;
        before = 1;
        const rng = random(pass.salt * 1000 + 5);
        nature = Array.from({ length: most }, () => [rng(), rng(), rng()]);
      }
      if (shape !== ax / ay) {
        shape = ax / ay;
        list = lay(ax, ay);
        const set = sets[Number(ay > ax)];
        if (dishes.index !== set.index) {
          dishes.dispose();
          for (const [key, attribute] of Object.entries(set.attributes)) dishes.setAttribute(key, attribute);
          dishes.setIndex(set.index);
        }
      }
      const pace = duration / tablecloth.seconds;
      const beat = sound[3] > 0.3 && sound[3] > before + 0.02;
      before = sound[3];
      if (pulled === null && q > 0.3 && (beat || q > 0.375)) pulled = age;
      const since = pulled === null ? 0 : (age - pulled) / pace;
      own.since.value = since;

      // First a tug that does no harm. Then most of the way at once, and the
      // rest slower, for the cloth is in the air by then.
      const long = 2 * (ay + border) + drop;
      const tug = 0.05 * smooth(0.225, 0.25, q) * (1 - 0.3 * smooth(0.25, 0.28, q));
      const go = clamp(since / 0.5),
        fly = Math.max(0, since - 0.4);
      own.slide.value = pulled === null ? tug : tug + (long + 0.5) * go * go * (2.2 - 1.2 * go);
      own.drift.value.set(
        -2.5 * (1 - Math.exp(-3 * fly)) - 1.5 * Math.max(0, fly - 0.9) ** 2,
        6 * (1 - Math.exp(-2.1 * fly)),
      );
      own.gust.value = pulled === null ? 0 : Math.exp(-2.6 * since) * smooth(0, 0.12, since);

      // The camera: straight above, then a guest at the table.
      const away = calm ? 1 : ease(0, 0.27, q),
        home = calm ? 0 : ease(0.72, 0.985, q);
      const far = away * (1 - home);
      const wide = ax > ay ? 1.62 : 0.98;
      const steep = mix(Math.PI / 2, 0.56, far),
        distance = mix(focal, (focal * (ax + border * 0.8)) / wide + 0.7, far),
        round =
          far * (0.16 * Math.sin(1.1 * (q - 0.5) * 3) + (calm ? 0 : 0.012 * Math.sin(age * 1.3))) * pass.hand;
      ahead.value.set(
        -Math.sin(round) * Math.cos(steep),
        -Math.sin(steep),
        -Math.cos(round) * Math.cos(steep),
      );
      right.value.set(Math.cos(round), 0, -Math.sin(round));
      above.value.crossVectors(right.value, ahead.value);
      eye.value.set(0, 0.24 * far, -0.05 * far).addScaledVector(ahead.value, -distance);
      own.open.value = calm ? 1 : smooth(0, 0.12, q) * (1 - smooth(0.86, 0.985, q));

      let flame = 0;
      list.forEach(([name, x, z, y = 0.006], i) => {
        const thing = things[name],
          [a, b, c] = nature[i];
        // Each rocks on the edge of its foot, tall things slowly and far.
        const slim = Math.min(1, (thing.tall / thing.foot) * 0.2);
        const force = slim * (0.1 + 0.09 * a) * (calm ? 0.5 : 1);
        const t = Math.max(0, since - 0.1 * b);
        let lean = t > 0 ? force * Math.exp(-1.5 * t) * Math.sin(t * (15 - 7 * slim + 3 * c)) : 0,
          way = 1.57 + (a - 0.5) * 1.3;
        // One glass reels round on its rim like a coin before it comes to rest.
        if (i === 5 && t > 0) {
          lean = 0.3 * (calm ? 0.5 : 1) * smooth(0, 0.15, t) * Math.max(0, 1 - t / 2.3) ** 0.8;
          way = 1.57 + 5 * t + 2.1 * t * t;
        }
        if (pulled === null)
          lean +=
            0.02 * slim * Math.sin((q - 0.225) * 260) * smooth(0.225, 0.24, q) * (1 - smooth(0.25, 0.3, q));
        lift.set(0, scale * thing.foot * Math.abs(Math.sin(lean)), 0);
        tip.setFromAxisAngle(axis.set(Math.sin(way), 0, -Math.cos(way)), lean);
        let px = x,
          py = y,
          pz = z,
          size = scale;
        if (name === 'clementine') {
          tip.setFromAxisAngle(axis.set(a - 0.5, 0, b - 0.5).normalize(), 1.4 * c);
          lift.y = 0;
          if (i === list.length - 1) {
            // Over the brim, down to the cloth, across it and off the table.
            const run = Math.max(0, since - 0.55),
              free = calm ? 0 : run;
            const gone = 0.32 * free + 0.62 * free * free;
            // Between the cup and the plate.
            const route = [(ay > ax ? 0.13 : -0.05) * ax - x, ay + border - z];
            const [dx, dz] = route.map((v) => v / Math.hypot(...route));
            const reach = Math.min(gone, 9);
            px += dx * reach;
            pz += dz * reach;
            const rim = 0.06 * Math.exp(-(((reach - 0.2) / 0.08) ** 2));
            const fall = Math.max(0, (reach - 0.26) / 0.18);
            py = reach < 0.26 ? y + rim : Math.max(0.094, y + rim - 0.17 * fall * fall);
            const hop = clamp((reach - 0.46) / 0.42);
            if (reach > 0.46) py = 0.094 + 0.1 * hop * (1 - hop);
            const over = Math.max(0, pz - (ay + border));
            if (over > 0) py -= 3.4 * over * over;
            tip.setFromAxisAngle(axis.set(dz, 0, -dx), reach / 0.094);
            if (py < -1.6) size = 0;
          }
        }
        place.value[i].set(px + lift.x, py + lift.y, pz + lift.z, size);
        sway.value[i].set(tip.x, tip.y, tip.z, tip.w);
        const low = name !== 'clementine' || (py < 0.2 && py > 0);
        stand.value[i].set(px, pz, low ? scale * thing.foot : 0, scale * thing.tall);
        if (thing.flame) {
          lift
            .set(0, scale * thing.flame, 0)
            .applyQuaternion(tip)
            .add(place.value[i]);
          const flicker =
            0.86 + 0.08 * Math.sin(age * 11 + i * 3) + 0.06 * Math.sin(age * 23 + i) + 0.22 * sound[3];
          lamps.value[flame++].set(lift.x, lift.y, lift.z, flicker * (1 - 0.6 * own.gust.value));
        }
      });
      for (let i = list.length; i < most; i++) stand.value[i].set(0, 0, 0, 0);

      const solid = deep.open(next);
      pages.update(prev, next);
      renderer.autoClear = true;
      back(solid);
      renderer.autoClear = false;
      const bare = pulled !== null || q > 0.5;
      if (bare) {
        older.value = 0;
        sheet(solid);
      }
      if (own.drift.value.x > -7) {
        older.value = 1;
        sheet(solid);
      }
      if (own.open.value > 0) {
        dinner(solid);
        fire(solid);
      }
      if (calm) {
        finish.uniforms.map.value = solid.texture;
        finish(target);
      } else deep.show(target);
    };
  },
};
