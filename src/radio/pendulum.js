import * as T from 'three';
import { noCull, shader, uniform } from '../world.js';
import { mix, random, smooth } from '../random.js';
import { gradual } from '../gradual.js';
import { additive, batch, scatter, sheet, stageGLSL, studio } from './stage.js';
import { omens } from './dream.js';
import { Wave, count } from './pendulum-wave.js';
import { Tale, boughGLSL, nest } from './pendulum-tale.js';
import { Wings, wingGLSL } from './pendulum-wings.js';
import { airGLSL, garden } from './pendulum-garden.js';

const great = 2; // the wings that the swarm puts together
const row = /* glsl */ `
uniform vec4 ball[${count}];   // place and size
uniform vec4 way[${count}];    // where it points, how far it is skin and not lacquer
uniform vec4 state[${count}];  // how flat, its thread, its note, 0
uniform vec4 fly;              // place and size
uniform vec4 bank;             // roll, pitch, yaw, how far the wings are open
uniform float leafy;           // how far it is a leaf
uniform vec4 beatOf;           // where the wings are in their beat, which wings, spent, how far they are there
vec3 hueOf(float x){
  vec3 c=mix(dye[0],dye[1],smoothstep(0.,.5,x));
  return mix(c,dye[2],smoothstep(.5,1.,x));
}
// The back of whatever points along f, also where it hangs head down.
vec3 upFor(vec3 f){return vec3(0.,1.,.02-f.y);}
// It looks round while it walks, and mostly at us.
vec3 gaze(vec3 f){return normalize(f+vec3(0.,.05,1.2+.3*sin(.7*clock)));}
vec3 flown(vec3 p){
  p.xy=turn(bank.x)*p.xy;
  p.yz=turn(bank.y)*p.yz;
  p.xz=turn(-bank.z)*p.xz;
  return p;
}
`;

export const pendulum = gradual(function* (models, seed) {
  const w = studio(models, seed, 'pendulum', { bloom: 0.1, exposure: 1 });
  w.palette(
    [0x85364b, 0xd19841, 0x22808e],
    [0x363c8b, 0xa9546c, 0xd2a54f],
    [0x254e95, 0x289184, 0xd5b765],
    [0xca7642, 0x903855, 0x2d528c],
  );
  const u = w.uniforms;
  const quiet = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const swing = new Wave(w.design, quiet),
    tale = new Tale(w.design, quiet);
  const now = { push: new Float32Array(count), ranks: swing.ranks, wide: 1.2 };
  const list = () => uniform(Array.from({ length: count }, () => new T.Vector4()));
  Object.assign(u, {
    ball: list(),
    way: list(),
    state: list(),
    fly: uniform(new T.Vector4()),
    bank: uniform(new T.Vector4()),
    beatOf: uniform(new T.Vector4()),
    shell: uniform(new T.Vector4()),
    leafy: uniform(0),
  });
  // Every ball opens, and is a butterfly.
  const omen = omens(w, {
    rest: 40, first: 34, rise: 1, hold: 17, fall: 1,
    ready: () => swing.reunions > 0 && tale.resting && !tale.playing,
  });
  w.simulations.push((dt) => tale.perform(dt, swing, w.meter, omen.value.x > 0));
  garden(w);
  yield;
  balls(w);
  threads(w);
  face(w);
  shell(w);
  yield;
  const wings = butterfly(w);
  yield;
  yield* swarm(w, seed);

  const view = [];
  const show = (_, k) => {
    const v = w.movement.pose;
    swing.read(k, now);
    now.wide = (0.36 + w.musicActivity) * (1 + 0.06 * v[9] + 0.095 * w.meter.drive);
    const t = tale.read(k, now);
    const { x: rare, y: age } = omen.value;
    tale.balls.forEach((b, i) => {
      // While its butterfly is out there is no ball.
      const away = rare && smooth(0.4, 1, age - 0.035 * i) * smooth(17.7, 16.9, age - 0.03 * i);
      u.ball.value[i].set(...b.at, b.size * (1 - away));
      u.way.value[i].set(...b.way, b.skin);
      u.state.value[i].set(b.flat, b.thread * (1 - away), now.push[i], 0);
    });
    const { fly } = tale;
    u.leafy.value = rare ? 0 : fly.leaf;
    if (rare) {
      // The great one: first only a place for each of the swarm, then itself.
      u.fly.value.set(0.2 * Math.sin(0.5 * age), 0.3 + 0.2 * Math.sin(2.1 * age + 2.4), 1.9, 0.76);
      u.bank.value.set(0.07 * Math.sin(0.6 * age), -0.34 + 0.12 * Math.sin(0.7 * age), 0.34 * Math.sin(0.5 * age), 1);
      const whole = smooth(9, 10.8, age) * smooth(15.2, 13.9, age);
      u.beatOf.value.set(2.1 * age, great, 0, whole);
      wings(whole > 0 ? great : -1);
    } else {
      u.fly.value.set(...fly.at, fly.size);
      u.bank.value.set(fly.roll, fly.pitch, fly.yaw, fly.open);
      u.beatOf.value.set(fly.phase, tale.wings.kind, fly.spent, 1);
      wings(fly.size > 0.002 ? tale.wings.kind : -1);
    }
    u.shell.value.set(...tale.shell(t));
    tale.camera(t, view);
    // Never quite still, and further out for the swarm.
    const back = smooth(0, 4, age) * smooth(19, 15, age),
      drift = quiet ? 0.1 : 0.16 + 0.48 * w.musicActivity;
    const eye = [
      view[0] + drift * (0.7 * Math.sin(0.19 * w.time) + 0.5 * v[4]),
      mix(view[1], 2.2, back) + drift * 0.3 * Math.sin(0.23 * w.time + 1) + 0.25 * v[5],
      view[2] + 0.4 * v[6] + 1.6 * back,
    ];
    w.view(eye, [view[3], mix(view[4], 0.1, back), view[5]], view[6], 1.62);
    w.aperture = 2.4;
  };
  w.updates.push(show);
  const foot = new T.Vector3(),
    head = new T.Vector3();
  // The title hangs among the threads, above the balls.
  w.perch = (k) => {
    if (tale.hanging(tale.time) < 0.5 || omen.value.x > 0.05) return null;
    foot.set(mix(-5.4, 5.4, k), -0.35, 0);
    head.set(foot.x, 0.72, 0);
    return [foot, head];
  };
  return w;
});

// Lacquer in the row, velvet on the bough, a spot of enamel on the wing.
function balls(w) {
  batch(
    w,
    new T.SphereGeometry(1, 40, 26),
    count,
    /* glsl */ `
    vec4 b=ball[idx],d=way[idx],s=state[idx];
    vec3 f=normalize(d.xyz);
    if(id>22.5)f=normalize(mix(f,gaze(f),d.w));
    vec3 r=normalize(cross(f,upFor(f))),v2=cross(r,f);
    own=vec3(dot(position,f),dot(position,v2),dot(position,r));
    float skin=d.w*step(id,22.5);
    vec3 q=position+f*dot(position,f)*(-.72*s.x-.12*skin);
    nn=normalize(position+f*dot(position,f)*1.5*s.x);
    // Segments are drawn up into a soft ridge.
    p=b.xyz+q*b.w*(1.+.025*sat(s.z)*(1.-s.x));
    paint=hueOf(id/23.);
    alpha=id;
    how=vec3(d.w,s.x,s.z);
  `,
    {
      code: row + 'varying vec3 nn,own,how;',
      fragmentCode: airGLSL + 'varying vec3 nn,own,how;',
      fragment: /* glsl */ `
    vec3 n=normalize(nn),v=normalize(cameraPosition-at);
    float nv=sat(dot(n,v)),note=how.z;
    vec3 r=reflect(-v,n),key=normalize(KEY);
    vec3 deep=paint*(.35+.65*paint);
    // Lacquer: the garden in it, and light gathered on the far side.
    float gather=pow(sat(.5-.5*dot(refract(-v,n,.7),key)),2.);
    // The low sun stands behind them, and each is a drop of colored light.
    float behind=pow(sat(.5-.5*dot(refract(-v,n,.7),-normalize(SUN))),3.)+.6*pow(sat(dot(refract(-v,n,.72),normalize(SUN))),5.);
    vec3 glass=deep*(.24+.42*sat(dot(n,key)))+paint*(.5*gather+.35*note)+paint*paint*hour[3]*.95*behind;
    glass*=.62+.38*smoothstep(-1.,.5,n.y)+.3*behind;
    glass+=mirrored(r)*(.044+.54*pow(1.-nv,4.));
    // Velvet, with a pale belly, a line along the side and dots.
    vec3 o=normalize(own);
    vec3 fur=mix(paint*.85,vec3(1.,.93,.66),smoothstep(-.15,-.75,o.y));
    float grain=noise(o.xy*26.)*.5+noise(o.zy*31.)*.5;
    if(alpha<22.5){
      fur=mix(fur,vec3(.04,.02,.05),.9*smoothstep(.3,.24,length(vec2(o.x*1.1,o.y-.18))));
      fur=mix(fur,mix(vec3(1.,.95,.7),paint*1.5,.3),smoothstep(.17,.12,length(vec2(o.x*1.1,o.y-.18))));
      fur=mix(fur,vec3(1.,.93,.66),.8*smoothstep(.09,.04,abs(o.y+.32+.05*sin(o.x*9.))));
      fur=mix(fur,paint*.35,smoothstep(.66,.9,abs(o.x))*.55);
    }else{
      // A smooth dark helmet with a pale seam down the brow, like the real one.
      float side=abs(o.z);
      vec3 cap=mix(paint*.42,paint*.95,smoothstep(-.2,.75,o.y))+.02;
      cap=mix(cap,vec3(1.,.9,.66),.75*smoothstep(.055,.02,abs(side-.2*sat(.5-o.y)))*smoothstep(.98,.7,o.y)*step(.1,o.x)*step(-.45,o.y));
      cap=mix(cap,vec3(1.,.9,.7),.6*smoothstep(-.35,-.62,o.y));
      vec3 cheek=normalize(vec3(.6,-.34,.72));
      cap=mix(cap,vec3(1.,.42,.3),.45*bell(5.5*length(vec3(o.x,o.y,side)-cheek)));
      vec2 m=vec2(atan(o.z,o.x),o.y);
      float smile=abs(m.y+.52-1.*m.x*m.x);
      fur=mix(cap,vec3(.1,.02,.03),smoothstep(.035,.012,smile)*smoothstep(.4,.33,abs(m.x)));
    }
    fur*=.85+.3*grain;
    vec3 velvet=daylit(fur,n,v)+fur*(.14+.3*pow(1.-nv,2.)+.4*note);
    // Skin so thin that the sun gets in at the edges.
    velvet+=paint*hour[3]*1.1*pow(1.-nv,2.2)*sat(.55+dot(n,normalize(SUN)));
    if(alpha>22.5)velvet+=mirrored(r)*(.05+.4*pow(1.-nv,4.));
    // Enamel in a dark setting.
    vec3 spot=paint*(.75+.5*sat(dot(n,key))+.5*note);
    float rim=length(own.yz);
    spot=mix(spot,vec3(1.,.95,.86),smoothstep(.5,.36,rim)*.75);
    spot=mix(spot,vec3(.02,.015,.025),smoothstep(.84,.93,rim));
    spot+=mirrored(r)*.06;
    vec3 c=mix(mix(glass,velvet,how.x),spot,how.y);
    gl_FragColor=vec4(c,1.);
  `,
    },
  );
  // Short hair, so that velvet has an edge of light, and three pairs of feet
  // for every six segments.
  sheet(
    w,
    count * 34,
    1,
    3,
    /* glsl */ `
    float k=mod(id,${count}.),j=floor(id/${count}.);
    int i=int(k);
    float grown=way[i].w*step(k,22.5);
    vec3 f=normalize(way[i].xyz),r=normalize(cross(f,upFor(f))),v2=cross(r,f);
    float a=(j/33.-.5)*3.9,along=(hash21(vec2(id,1.))-.5)*1.3;
    vec3 d=normalize(v2*cos(a)+r*sin(a)+f*along);
    float len=(.09+.2*hash21(vec2(id,4.)))*(1.+.7*state[i].z);
    vec3 side=normalize(cross(d,cameraPosition-ball[i].xyz));
    p=ball[i].xyz+d*ball[i].w*(.94+len*st.y*2.2*grown)+f*st.y*st.y*.06*sin(id)-vec3(0.,.05*st.y*st.y,0.);
    p+=side*position.x*.022*(1.-st.y)*grown;
    if(grown<=0.)p=vec3(0.,-99.,0.);
    paint=mix(hueOf(k/23.),vec3(1.,.9,.7),.5*st.y+.2);
    nn=d;
  `,
    {
      code: row + 'varying vec3 nn;',
      fragmentCode: airGLSL + 'varying vec3 nn;',
      fragment: `gl_FragColor=vec4(daylit(paint,normalize(nn),normalize(cameraPosition-at))+paint*hour[3]*.45,1.);`,
    },
  );
  batch(
    w,
    new T.SphereGeometry(1, 14, 10),
    2 * 14,
    /* glsl */ `
    float side=mod(id,2.)*2.-1.,j=floor(id/2.);
    float k=j<3.?20.-j:14.-(j-3.)*1.;
    int i=int(k);
    float grown=way[i].w;
    vec3 f=normalize(way[i].xyz),r=normalize(cross(f,upFor(f))),v2=cross(r,f);
    vec3 q=position*vec3(.1,.2,.1)*(j<3.?vec3(.7,1.1,.7):vec3(1.1,.8,1.1));
    q+=vec3(0.,-.92*ball[i].w,side*.62*ball[i].w);
    p=ball[i].xyz+(f*q.x+v2*q.y+r*q.z)*grown;
    nn=normal;
    paint=hueOf(k/23.)*(j<3.?.25:.8);
  `,
    {
      code: row + 'varying vec3 nn;',
      fragmentCode: airGLSL + 'varying vec3 nn;',
      fragment: `gl_FragColor=vec4(daylit(paint,normalize(nn),normalize(cameraPosition-at)),1.);`,
    },
  );
}

// Eyes and feelers of the caterpillar.
function face(w) {
  const frame = /* glsl */ `
    vec4 b=ball[23];
    vec3 f=normalize(way[23].xyz);
    f=gaze(f);
    vec3 r=normalize(cross(f,upFor(f))),v2=cross(r,f);
    float grown=smoothstep(.5,1.,way[23].w);
  `;
  batch(
    w,
    new T.SphereGeometry(1, 28, 20),
    2,
    /* glsl */ `
    ${frame}
    float side=id*2.-1.;
    vec3 at2=normalize(f*.8+v2*.2+r*side*.55);
    float blink=1.-smoothstep(.991,.997,abs(sin(.43*clock)));
    vec3 q=position*vec3(1.,mix(.12,1.,blink),1.)*.36*b.w*grown;
    p=b.xyz+at2*b.w*.84+r*q.x+v2*q.y+f*q.z;
    own=vec3(position.x*side,position.y,position.z);
    nn=normalize(r*normal.x+v2*normal.y+f*normal.z);
    alpha=blink;
    paint=hueOf(1.);
  `,
    {
      code: row + 'varying vec3 nn,own;',
      fragmentCode: airGLSL + 'varying vec3 nn,own;',
      fragment: /* glsl */ `
    vec3 n=normalize(nn),v=normalize(cameraPosition-at);
    vec3 c;
    vec2 q=own.xy/max(.2,own.z)-vec2(-.1,.02);
    // Dark and deep, warm where the light gathers, with the window of the sky.
    float r=length(q),low=smoothstep(.35,-.7,own.y)*smoothstep(1.,.45,length(own.xy));
    c=mix(vec3(.012,.008,.014),mix(vec3(.55,.2,.06),paint,.35),.75*low*low);
    c+=mirrored(reflect(-v,n))*(.015+.35*pow(1.-sat(dot(n,v)),4.));
    c=mix(c,paint*.35,smoothstep(.75,1.,length(own.xy)));
    if(own.z>0.)c+=1.3*smoothstep(.31,.21,length((q-vec2(-.24,.3))*vec2(1.,1.2)))+.4*smoothstep(.12,.06,length(q-vec2(.26,-.26)));
    c=mix(paint,c,smoothstep(.2,.6,alpha));
    gl_FragColor=vec4(c,1.);
  `,
    },
  );
  sheet(
    w,
    2,
    10,
    8,
    /* glsl */ `
    ${frame}
    float side=id*2.-1.,s=st.x,a=tau*st.y;
    vec3 out2=normalize(v2*(1.-.35*s)+r*side*(.35+.5*s)+f*(.1+.75*s*s+.12*sin(1.9*clock+id)));
    vec3 c=cross(out2,r);
    nn=r*cos(a)+c*sin(a);
    p=b.xyz+out2*b.w*(.9+.95*s)+nn*(.028+.075*smoothstep(.78,.95,s)*sqrt(max(0.,1.-sq((s-.9)*10.))))*grown;
    if(grown<=0.)p=vec3(0.,-99.,0.);
    paint=mix(vec3(.05,.03,.06),hueOf(.45),smoothstep(.75,.85,s));
  `,
    {
      code: row + 'varying vec3 nn;',
      fragmentCode: airGLSL + 'varying vec3 nn;',
      fragment: `gl_FragColor=vec4(daylit(paint,normalize(nn),normalize(cameraPosition-at))+paint*.15,1.);`,
    },
  );
}

function threads(w) {
  // Two to a ball, so that it can only swing one way.
  sheet(
    w,
    count * 2,
    1,
    1,
    /* glsl */ `
    int i=int(floor(id/2.));
    float side=mod(id,2.)*2.-1.,x=(float(i)-11.5)*.55,there=state[i].y;
    // The two anchors straddle the pivot along its axis. Both threads
    // keep the same length as the bob follows its circle in the yz plane.
    vec3 a=ball[i].xyz,b=bough(x)+vec3(side*.135,0.,0.);
    p=mix(b,a,st.y*there);
    vec3 way2=normalize(cross(b-a,cameraPosition-p)+vec3(1e-6));
    // Never thinner than a pixel can show.
    p+=way2*position.x*2.*max(.009,.0007*distance(cameraPosition,p))*step(.01,there);
    paint=mix(vec3(.9,.88,.8),hueOf(float(i)/23.),.4)*(.75+.8*state[i].z);
  `,
    { code: row + boughGLSL, fragment: 'gl_FragColor=vec4(paint*(1.-.5*sq(2.*st.x-1.)),1.);' },
  );
  // A line of light from ball to ball keeps the wave one wave.
  sheet(
    w,
    23,
    1,
    1,
    /* glsl */ `
    vec3 a=ball[idx].xyz,b=ball[idx+1].xyz;
    p=mix(a,b,st.x);
    vec3 side=normalize(cross(b-a,cameraPosition-p)+1e-6);
    p+=side*position.y*.07;
    float near=1.-smoothstep(.75,1.5,distance(a,b));
    alpha=near*step(.05,ball[idx].w)*step(.05,ball[idx+1].w)*.55*state[idx].y*state[idx+1].y*(1.-way[idx].w);
    paint=hueOf((id+st.x)/23.);
  `,
    {
      order: 4,
      code: row,
      material: additive,
      fragment: 'float d=abs(2.*st.y-1.);gl_FragColor=vec4(paint,alpha*bell(2.*d));',
    },
  );
}

// The shell it sleeps in. The colors of the balls show through as rings.
function shell(w) {
  sheet(
    w,
    1,
    72,
    64,
    /* glsl */ `
    float v=st.x,a=tau*st.y;
    // The stalk, the rings of the tail, a gold crown, and the case of the wings.
    float r=.07*smoothstep(0.,.01,v)+.45*smoothstep(.03,.25,v)+.12*smoothstep(.24,.42,v);
    r*=sqrt(max(0.,1.-pow(max(0.,(v-.46)/.54),2.7)));
    r*=1.+.03*sin(v*96.)*smoothstep(.05,.12,v)*smoothstep(.27,.22,v);
    r+=.035*bell((v-.285)*60.);
    // It opens down the front, and what is left hangs there, thin and clear.
    float torn=shell.y*smoothstep(.2,.7,v);
    float front=sat(sin(a));
    r*=1.+.35*torn*front;
    vec3 n=vec3(cos(a),0.,sin(a));
    float y=-3.2*v;
    p=bough(${nest.toFixed(1)})+vec3(0.,-girth(${nest.toFixed(1)})+.05+y,0.)+n*r*(1.-.4*shell.w);
    // It hangs from one thread, and keeps time with the row it came from.
    p.x+=.2*sin(beatOf.x)*v*(1.-shell.y);
    nn=normalize(n+vec3(0.,1.5*pow(max(0.,v-.4),1.4)*-1.6+.8*smoothstep(.27,.05,v),0.));
    paint=vec3(v,a,front);
    if(shell.x<.001||shell.w>.999)p=vec3(0.,-99.,0.);
  `,
    {
      order: 3,
      code: row + boughGLSL + 'uniform vec4 shell;varying vec3 nn;',
      material: { transparent: true, side: T.BackSide },
      fragmentCode: row + wingGLSL + airGLSL + 'uniform vec4 shell;varying vec3 nn;',
      fragment: /* glsl */ `
    float v=paint.x,a=paint.y;
    // Spun from the top down.
    float weave=.5+.5*sin(a*3.+v*60.);
    float spun=smoothstep(v-.02,v+.02,shell.x*1.12-.08*weave);
    if(spun<.02)discard;
    vec3 n=normalize(nn),e=normalize(cameraPosition-at);
    if(dot(n,e)<0.)n=-n;
    float nv=sat(dot(n,e));
    float ring=sat((v-.13)/.78);
    vec3 own=hueOf(ring);
    float ripe=shell.z;
    float back=sat(.35+dot(-n,normalize(SUN)));
    // Milky jade, lit from behind, that clears as it ripens.
    vec3 jade=mix(own,vec3(.42,.68,.36),.55)*(.55+.2*noise(vec2(a*7.,v*22.)));
    float seg=v*34.,line=smoothstep(.2,.02,abs(fract(seg)-.5))*smoothstep(.29,.25,v);
    vec3 c=daylit(jade,n,e)*(.75-.35*ripe)+jade*hour[3]*(.35+.9*pow(1.-nv,1.6))*back;
    c*=1.-.45*line;
    c+=own*.35*lightBand(int(mod(v*24.,12.)))*nv;
    // Under the skin, folded small: the wings it is going to have.
    float phi=atan(sin(a-pi*.5),cos(a-pi*.5)),half2=phi<0.?-1.:1.;
    vec2 q=vec2(1.62-abs(phi),(v-.315)*4.1);
    float th=atan(max(q.y,0.),q.x),lim=min(1.56/max(.05,cos(th)),2.55-.35*sin(3.*th));
    vec3 look=vec3(length(q)/lim,.16+.8*sat(th/1.5),0.);
    vec2 on=vec2(4.4*look.x*sin(th+.35),3.*look.x*cos(th)-.4);
    vec3 wing=wingPaint(vec3(look.x,1.-look.y,0.),half2,on,beatOf.y,0.,.4*lightBand(int(look.y*11.)));
    float in2=smoothstep(1.02,.97,look.x)*smoothstep(-.02,.03,q.y);
    // The seam between the two, and a soft line round each.
    float seam=max(smoothstep(.05,.01,abs(phi)),smoothstep(.05,.0,abs(look.x-1.)))*smoothstep(.3,.34,v);
    vec3 glow2=wing*(.3+hour[3]*(.45+1.1*back));
    c=mix(c,glow2,in2*mix(.16,.95,ripe));
    c*=1.-.4*seam;
    float gloss=pow(sat(dot(reflect(-e,n),normalize(KEY+vec3(0.,0.,.5)))),36.);
    c+=mirrored(reflect(-e,n))*(.04+.5*pow(1.-nv,3.))+gloss*.7;
    c+=own*hour[3]*pow(1.-nv,2.5)*.7;
    // Gold, as on the real thing.
    float crown=smoothstep(.04,.026,length(vec2((fract(a*18./tau)-.5)*.3,(v-.287)*2.6)));
    crown+=smoothstep(.05,.035,length(vec2((fract(a*5./tau)-.5)*.75,(v-.955)*2.8)));
    vec3 gold=vec3(1.,.62,.16)*(.35+1.1*sat(dot(n,normalize(KEY))))+vec3(1.,.9,.6)*pow(sat(dot(reflect(-e,n),normalize(KEY))),20.);
    c=mix(c,gold,sat(crown));
    float slit=smoothstep(.0,.06,shell.y*.9*smoothstep(.12,.4,v)-abs(a-pi*.5)*.55);
    float clear=mix(.97,.3+.5*pow(1.-nv,2.),smoothstep(0.,.8,shell.y));
    gl_FragColor=vec4(c,clear*spun*(1.-slit)*(1.-shell.w));
  `,
    },
  );
}

const wingCode = row + wingGLSL;
const wingBody = /* glsl */ `
  float side=mod(float(gl_InstanceID),2.)*2.-1.;
`;

function butterfly(w) {
  const all = [0, 1, 2].map((kind) => {
    const g = new T.InstancedBufferGeometry().copy(new Wings(kind).geometry(18, 64));
    g.instanceCount = 2;
    const mesh = noCull(
      g,
      shader(
        w.uniforms,
        /* glsl */ `
        ${stageGLSL}
        ${wingCode}
        attribute vec3 look;
        varying vec3 at,nn,vLook;
        varying vec2 flat2;
        varying float vSide;
        varying vec2 blade;
        void main(){
          ${wingBody}
          float a=mix(raised(position.x,look.z,beatOf.x,bank.w),1.5,leafy);
          // Fresh wings are still crumpled.
          float soft=1.-bank.w;
          vec2 q=mix(position.xy,leafAt(look,blade),leafy)*mix(vec2(1.),vec2(.55,.5),soft);
          float pleat=.09*soft*sin(look.y*46.)*look.x+.035*sin(look.y*tau*8.)*look.x*look.x;
          // A wave runs along the edge, as it ran through the row.
          pleat+=.13*sin(beatOf.x-6.*look.y)*look.x*look.x*bank.w;
          // Cupped a little, like a sail.
          pleat=(pleat-.3*look.x*(1.-look.x)*bank.w)*(1.-leafy);
          vec3 p=vec3(side*(q.x*cos(a)-pleat*sin(a)),q.y,q.x*sin(a)+pleat*cos(a)+position.z);
          nn=flown(vec3(-side*sin(a),.1*sin(look.y*46.)*soft,cos(a)));
          at=fly.xyz+flown(p)*fly.w;
          flat2=position.xy;vLook=look;vSide=side;
          gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
        }
      `,
        /* glsl */ `
        ${stageGLSL}
        ${wingCode}
        ${airGLSL}
        varying vec3 at,nn,vLook;
        varying vec2 flat2;
        varying float vSide;
        varying vec2 blade;
        void main(){
          // It spreads from the body to the hem.
          if(vLook.x>beatOf.w*1.12-.1*noise(flat2*3.))discard;
          vec3 n=normalize(nn),v=normalize(cameraPosition-at);
          if(dot(n,v)<0.)n=-n;
          // The skin dips between the veins.
          float dip=vLook.z<.5?9.:8.;
          vec3 along=normalize(cross(n,vec3(.2,.9,.3)));
          n=normalize(n+along*.3*sin(tau*vLook.y*dip)*smoothstep(.2,.7,vLook.x)*(1.-leafy));
          float shine=pow(sat(dot(reflect(-v,n),normalize(vec3(-.2,.35,1.)))),3.);
          vec3 c=wingPaint(vLook,vSide,flat2,beatOf.y,shine,.25*lightBand(int(vLook.y*11.)));
          c=mix(c,vec3(dot(c,vec3(.3,.5,.2)))*vec3(1.05,1.,.9),.4*beatOf.z);
          // The sun behind it makes a window of it: deep color, bright in the
          // middle of every pane, and scales like dust in the light.
          float pane=.62+.5*cos(tau*vLook.y*dip+pi)*smoothstep(.3,.7,vLook.x)+.3*bell(2.6*(vLook.x-.5));
          float back=sat(.38+.75*dot(-n,normalize(SUN)));
          vec3 lit=daylit(c,n,v)*.62+c*.1;
          lit+=c*(.35+.9*c)*hour[3]*2.*back*pane*(.85+.3*noise(flat2*vec2(17.,23.)));
          lit+=hour[3]*.5*pow(sat(dot(-v,normalize(SUN))),5.)*c;
          lit+=mirrored(reflect(-v,n))*.05;
          if(leafy>0.)lit=mix(lit,leafLit(blade.x,sat(blade.y),.55,n,v),smoothstep(.35+.3*noise(flat2*4.),.75+.2*noise(flat2*4.),leafy));
          gl_FragColor=vec4(lit,1.);
        }
      `,
        { side: T.DoubleSide, forceSinglePass: true },
      ),
    );
    w.scene.add(mesh);
    return mesh;
  });
  // Head, thorax and tail, then the feelers.
  const body = batch(
    w,
    new T.SphereGeometry(1, 28, 20),
    5,
    /* glsl */ `
    float eye=step(2.5,id),side=id<3.5?-1.:1.;
    vec3 c=id<.5?vec3(0.,.12,.1):id<1.5?vec3(0.,-1.05,.02):id<2.5?vec3(0.,.72,.14):vec3(side*.13,.8,.22);
    vec3 r=id<.5?vec3(.27,.5,.27):id<1.5?vec3(.17,.92,.17):id<2.5?vec3(.2,.2,.2):vec3(.1);
    nn=flown(normalize(position/r));
    r.xz*=1.-.55*leafy;c.z*=1.-leafy;
    own=position;own.y=c.y+position.y*r.y;
    p=fly.xyz+flown(c+position*r)*fly.w;
    alpha=id;
    paint=hueOf(.5);
  `,
    {
      code: row + 'varying vec3 nn,own;',
      fragmentCode: airGLSL + 'uniform float leafy;varying vec3 nn,own;',
      fragment: /* glsl */ `
    vec3 n=normalize(nn),v=normalize(cameraPosition-at);
    float hair=noise(vec2(atan(own.x,own.z)*9.,own.y*11.));
    vec3 hue=mix(vec3(.03,.022,.035),paint*.5,.25+.5*hair*step(alpha,.5));
    if(alpha>.5&&alpha<1.5)hue=mix(hue,mix(paint,vec3(1.,.85,.5),.5),smoothstep(.62,.8,sin(own.y*19.))*.8);
    hue=mix(hue,vec3(.1,.075,.03),leafy);
    vec3 c=daylit(hue,n,v);
    if(alpha>2.5)c=vec3(.03)+mirrored(reflect(-v,n))*.5;
    gl_FragColor=vec4(c,1.);
  `,
    },
  );
  const feelers = sheet(
    w,
    2,
    16,
    6,
    /* glsl */ `
    float side=id*2.-1.,s=st.x,a=tau*st.y;
    vec3 c=vec3(side*(.07+.75*s*s+.1*s),.86+1.35*s-.2*s*s,.2+.4*s+.05*sin(beatOf.x-2.*s)*s);
    vec3 n=vec3(cos(a),.3*sin(a),sin(a));
    p=fly.xyz+flown(c*vec3(1.,mix(.8,1.,bank.w),1.)+n*(.018+.05*smoothstep(.86,.95,s)*(1.-smoothstep(.97,1.,s)))*(1.-leafy))*fly.w;
    paint=mix(vec3(.03,.02,.03),hueOf(.5),smoothstep(.86,.9,s));
  `,
    { code: row, fragment: 'gl_FragColor=vec4(paint,1.);' },
  );
  // The colors of the wings go on through the air behind them, as light does
  // that has come through a church window.
  const shafts = all.map((_, kind) => {
    const g = new T.InstancedBufferGeometry().copy(new Wings(kind).geometry(8, 40));
    g.instanceCount = 2 * 9;
    const mesh = noCull(
      g,
      shader(
        w.uniforms,
        /* glsl */ `
        ${stageGLSL}
        ${wingCode}
        ${airGLSL}
        attribute vec3 look;
        varying vec3 vLook;
        varying float vSide,fade;
        void main(){
          ${wingBody}
          float k=floor(float(gl_InstanceID)/2.)+1.;
          float a=raised(position.x,look.z,beatOf.x,bank.w);
          vec3 p=fly.xyz+flown(vec3(side*position.x*cos(a),position.y,position.x*sin(a)))*fly.w;
          p+=normalize(vec3(.42,-.42,.5))*k*.34*fly.w;
          vLook=look;vSide=side;
          fade=(1.-k/10.)*smoothstep(.75,1.,bank.w)*(1.-leafy)*beatOf.w*(1.-beatOf.z);
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }
      `,
        /* glsl */ `
        ${stageGLSL}
        ${wingCode}
        ${airGLSL}
        varying vec3 vLook;
        varying float vSide,fade;
        void main(){
          float s=vLook.x;
          vec3 c=hueOf(mix(vSide<0.?.42:.58,rowOf(vLook,vSide),smoothstep(.05,.8,s)));
          float pane=smoothstep(.1,.3,s)*smoothstep(.86,.7,s)*(.5+.5*cos(tau*vLook.y*(vLook.z<.5?9.:8.)+pi));
          gl_FragColor=vec4(c*hour[3]*(.05+.05*punch.x)*pane*fade,1.);
        }
      `,
        { ...additive, side: T.DoubleSide, forceSinglePass: true },
      ),
      6,
    );
    w.scene.add(mesh);
    return mesh;
  });
  return (kind) => {
    all.forEach((mesh, i) => (mesh.visible = shafts[i].visible = i === kind));
    body.visible = feelers.visible = kind >= 0;
  };
}

// Now and then all twenty-four open at once. They fly up as one wave, a river
// of wings follows them, and together they are one great butterfly.
function* swarm(w, seed) {
  const each = 9,
    n = count * each;
  const rng = random(seed ^ 0x5ca1e);
  const small = new T.InstancedBufferGeometry().copy(new Wings(1).geometry(4, 22));
  const wings = new Wings(great);
  small.instanceCount = 2 * n;
  const seat = new Float32Array(4 * 2 * n),
    taken = [[], []];
  // Each sits as far from the others of its side as it can.
  for (let i = 0; i < n; i++) {
    const spot = wings.spot(i % count);
    let best = [spot.x, spot.y, spot.wing + 0.99 * spot.s, spot.t],
      side = spot.side;
    if (i >= count) {
      side = i % 2 ? 1 : -1;
      let gap = -1;
      for (let k = 0; k < 14; k++) {
        const wing = +(rng() > 0.58),
          s = 0.1 + 0.86 * Math.sqrt(rng()),
          t = 0.08 + 0.82 * rng(),
          [x, y] = wings.at(wing, s, t);
        const free = Math.min(...taken[+(side > 0)].map((p) => Math.hypot(p[0] - x, p[1] - y)));
        if (free > gap) [gap, best] = [free, [x, y, wing + 0.99 * s, t]];
      }
    }
    taken[+(side > 0)].push(best);
    for (let k = 0; k < 2; k++) seat.set([side * best[0], ...best.slice(1)], 4 * (2 * i + k));
  }
  yield;
  small.setAttribute('seat', new T.InstancedBufferAttribute(seat, 4));
  const mesh = noCull(
    small,
    shader(
      w.uniforms,
      /* glsl */ `
      ${stageGLSL}
      ${wingCode}
      uniform vec4 omen;
      attribute vec3 look;
      attribute vec4 seat;
      varying vec3 at,nn,vLook;
      varying vec2 flat2,shade;
      varying float vSide,glow;
      // Up from the row, and the wave goes on in the air: a carpet of wings, a
      // thread of it for every ball.
      vec3 river(float s,float k,float j,vec3 h){
        vec3 a=vec3((k-11.5)*.55,-1.7,0.);
        float go=1.5*s-.46*k;
        vec3 b=vec3((k-11.5)*.56+.35*sin(.5*go)+(h.x-.5)*.3,.35+1.3*sin(go)+.42*(j-4.)+.25*sin(.7*s+k*.2),1.7+1.1*cos(go)-.3*(j-4.));
        b.yz+=(h.yz-.5)*.34;
        return mix(a,b,smoothstep(0.,1.6,s));
      }
      void main(){
        float i=floor(float(gl_InstanceID)/2.),side=mod(float(gl_InstanceID),2.)*2.-1.;
        float k=mod(i,${count}.),j=floor(i/${count}.),t=omen.y;
        vec3 h=j<.5?vec3(.5):vec3(hash21(vec2(i,1.)),hash21(vec2(i,2.)),hash21(vec2(i,3.)));
        float s=max(0.,t-.3-.035*k-.1*j);
        float form=smoothstep(4.8+.02*k+.06*j,7.6+.02*k+.06*j,t);
        float back=smoothstep(14.4+.03*k,17.9+.03*k,t);
        // Its place on the wing of the great one.
        float half2=sign(seat.x),reach=fract(seat.z)/.99,a2=raised(abs(seat.x),floor(seat.z),beatOf.x,1.);
        vec3 spot=vec3(seat.x*cos(a2),seat.y,abs(seat.x)*sin(a2)+.06);
        vec3 seated=fly.xyz+flown(spot)*fly.w;
        vec3 c0=river(s,k,j,h),d=river(s+.1,k,j,h)-c0;
        vec3 c=mix(c0,seated,form);
        float size=mix(.062+.03*h.y,.043,form)*smoothstep(0.,.8,s)*(j<.5?1.35:1.);
        // They melt into it as it spreads, and leave it from the hem inward.
        size*=1.-smoothstep(reach-.12,reach+.02,beatOf.w*1.08-.02);
        if(j<.5){
          // The first of them come home and close their wings.
          c=mix(c,ball[int(k)].xyz,back);
          size*=1.-smoothstep(.7,1.,back);
        }else{
          c+=vec3((h.x-.5)*26.,9.+6.*h.y,-12.*h.z)*back*back;
          size*=1.-back;
        }
        if(t<0.||omen.x<=0.)size=0.;
        float phase=(9.+2.*h.z)*clock+k*.5+h.x*tau;
        float a=mix(raised(position.x,look.z,phase,1.),.2+.24*sin(phase),form);
        vec3 q=vec3(side*position.x*cos(a),position.y,position.x*sin(a));
        vec3 dn=vec3(-side*sin(a),0.,cos(a));
        // Nose first along the river, then side by side on the wing.
        float lean2=mix(clamp(d.x*2.2,-1.1,1.1)+(h.y-.5)*.8,half2*.3,form);
        q.xy=turn(-lean2)*q.xy;dn.xy=turn(-lean2)*dn.xy;
        q.yz=turn(.35*(1.-form))*q.yz;dn.yz=turn(.35*(1.-form))*dn.yz;
        mat3 lie=mat3(cos(a2),0.,half2*sin(a2),0.,1.,0.,-half2*sin(a2),0.,cos(a2));
        q=mix(q,flown(lie*q),form);dn=mix(dn,flown(lie*dn),form);
        at=c+q*size;
        nn=dn;flat2=position.xy;vLook=look;vSide=side;
        glow=mix(k/23.,mix(.5+.08*half2,rowOf(vec3(reach,seat.w,floor(seat.z)),half2),smoothstep(.05,.8,reach)),form);
        // Together they have the dark hem and the pale eyes of a single wing.
        vec2 e=vec2(abs(seat.x),seat.y)-(seat.z<1.?vec2(3.15,1.95):vec2(2.3,-1.35));
        shade=form*vec2(j<.5?0.:smoothstep(.8,.86,reach),smoothstep(.75,.6,length(e)));
        gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
      }
    `,
      /* glsl */ `
      ${stageGLSL}
      ${wingCode}
      ${airGLSL}
      varying vec3 at,nn,vLook;
      varying vec2 flat2,shade;
      varying float vSide,glow;
      void main(){
        vec3 n=normalize(nn),v=normalize(cameraPosition-at);
        if(dot(n,v)<0.)n=-n;
        vec3 hue=mix(mix(hueOf(sat(glow)),vec3(1.,.9,.7),shade.y),hueOf(sat(glow))*.12+vec3(.01,.008,.02),shade.x);
        float s=vLook.x;
        vec3 c=mix(hue*.8,hue*1.25+.05,smoothstep(.1,.6,s));
        float n2=vLook.z<.5?5.:4.;
        float vein=smoothstep(.09,.03,(.5-abs(fract(vLook.y*n2)-.5))*s)*step(.4,s);
        c=mix(c,vec3(.02,.015,.03),max(.7*vein,smoothstep(.86,.93,s)));
        c+=vec3(1.,.95,.85)*.7*smoothstep(.04,.02,abs(s-.95))*step(.5,fract(vLook.y*n2*2.));
        c=mix(c,vec3(.02,.015,.03),smoothstep(.12,.06,abs(flat2.x))*.9);
        float back=sat(.4+.7*dot(-n,normalize(SUN)));
        gl_FragColor=vec4(daylit(c,n,v)*.75+c*(.12+hour[3]*1.15*back),1.);
      }
    `,
      { side: T.DoubleSide, forceSinglePass: true },
    ),
  );
  w.scene.add(mesh);
  w.updates.push(() => (mesh.visible = w.uniforms.omen.value.x > 0));
  // Gold dust off the wings of both.
  scatter(
    w,
    500,
    /* glsl */ `
    float k=mod(id,${count}.),age=fract(id*.279+.33*clock);
    vec3 a=ball[int(k)].xyz;
    vec3 loose=vec3(hash21(vec2(id,1.)),hash21(vec2(id,2.)),hash21(vec2(id,3.)))-.5;
    p=a+loose*(.3+1.1*age)+vec3(0.,-.8*age*age,.1);
    paint=mix(hueOf(k/23.),vec3(1.,.9,.6),.5);
    size=.02+.02*hash21(vec2(id,5.));
    alpha=(1.-age)*smoothstep(0.,.1,age)*1.3*state[int(k)].x*(1.-leafy);
  `,
    { points: true, code: row, order: 7 },
  );
}
