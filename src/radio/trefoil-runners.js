import * as T from 'three';
import { uniform } from '../world.js';
import { TAU, clamp, mix, smooth } from '../random.js';

// The cats that run round the band. Each is a few dozen cones, melted into one
// body: the same sum gives the vertices their place and the pixels their light.
export const cats = 4;
export const size = 0.72;
const bones = 27;
// How far one goes in a cycle of its legs, in its own lengths.
const stride = 1.12;

const knee = (a, b, l1, l2, bend) => {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    d = Math.max(0.05, Math.hypot(dx, dy)),
    reach = Math.min(d, 0.995 * (l1 + l2)),
    along = (l1 * l1 - l2 * l2 + reach * reach) / (2 * reach),
    off = Math.sqrt(Math.max(0, l1 * l1 - along * along)) * bend;
  return [a[0] + (dx * along - dy * off) / d, a[1] + (dy * along + dx * off) / d];
};

export class Runners {
  constructor(w) {
    this.data = new Float32Array(bones * 2 * cats * 4);
    this.map = new T.DataTexture(this.data, bones * 2, cats, T.RGBAFormat, T.FloatType);
    this.heads = Array.from({ length: cats }, () => new T.Vector4());
    w.uniforms.boneMap = uniform(this.map);
    w.uniforms.heads = uniform(this.heads);
  }
  // far: how far they have gone, look: to which side they turn their faces.
  pose(far, t, look, punch) {
    for (let who = 0; who < cats; who++)
      this.one(who, far / (stride * size) + 0.31 * who, t + 3.7 * who, look, punch);
    this.map.needsUpdate = true;
  }
  one(who, step, t, look, punch) {
    let at = who * bones * 8;
    const bone = (ax, ay, az, ra, bx, by, bz, rb) => {
      this.data.set([ax, ay, az, ra, bx, by, bz, rb], at);
      at += 8;
    };
    const wave = (k) => Math.sin(TAU * (2 * step + k));
    const bob = 0.022 * wave(0),
      rock = 0.02 * wave(0.25);
    const hip = [-0.42, 0.76 + bob - rock],
      chest = [0.4, 0.78 + bob + rock];
    bone(hip[0], hip[1], 0, 0.2, -0.05, 0.82 + bob, 0, 0.18);
    bone(-0.05, 0.82 + bob, 0, 0.18, chest[0], chest[1], 0, 0.195);
    const hx = 0.7 + 0.012 * wave(0.4),
      hy = 1.2 + 0.7 * bob + 0.03 * punch;
    bone(chest[0] + 0.06, chest[1] + 0.08, 0, 0.16, hx - 0.05, hy - 0.12, 0, 0.17);
    // The head looks over its shoulder at us.
    const yaw = look * (0.75 + 0.2 * Math.sin(0.7 * t)),
      c = Math.cos(yaw),
      s = Math.sin(yaw);
    const head = (x, y, z) => [hx + c * x - s * z, hy + y, s * x + c * z];
    bone(...head(-0.02, 0, 0.045), 0.262, ...head(-0.02, 0, -0.045), 0.262);
    bone(...head(0.185, -0.1, 0.05), 0.095, ...head(0.185, -0.1, -0.05), 0.095);
    for (const z of [1, -1]) bone(...head(-0.03, 0.15, 0.16 * z), 0.12, ...head(0.0, 0.42, 0.235 * z), 0.02);
    this.heads[who].set(hx, hy, c, s);
    for (let i = 0; i < 4; i++) {
      const hind = i < 2,
        z = (i % 2 ? -1 : 1) * 0.115;
      const phase = (((step + [0, 0.5, 0.25, 0.75][i]) % 1) + 1) % 1,
        duty = 0.6,
        swing = clamp((phase - duty) / (1 - duty));
      const go = phase < duty ? 0.5 - phase / duty : smooth(0, 1, swing) - 0.5;
      const lift = Math.sin(Math.PI * swing);
      const top = hind ? [hip[0] - 0.02, hip[1] - 0.06] : [chest[0] + 0.02, chest[1] - 0.08];
      const foot = [top[0] + (hind ? -0.02 : 0.05) + 0.66 * go, 0.055 + 0.17 * lift];
      const wrist = [foot[0] - (hind ? 0.12 : 0.03) - 0.08 * lift, foot[1] + (hind ? 0.21 : 0.13)];
      const bend = knee(top, wrist, hind ? 0.32 : 0.29, hind ? 0.29 : 0.28, hind ? 1 : -1);
      bone(top[0], top[1], 0.8 * z, hind ? 0.16 : 0.125, bend[0], bend[1], z, hind ? 0.095 : 0.075);
      bone(bend[0], bend[1], z, hind ? 0.09 : 0.072, wrist[0], wrist[1], z, 0.052);
      bone(wrist[0], wrist[1], z, 0.052, foot[0], foot[1] + 0.01, z, 0.055);
      bone(foot[0], foot[1], z, 0.06, foot[0] + 0.085, foot[1] - 0.005, z, 0.052);
    }
    let x = hip[0] - 0.13,
      y = hip[1] + 0.08,
      z = 0;
    for (let i = 0; i < 4; i++) {
      const q = i / 4;
      const a = 2.75 - 1.5 * smooth(0, 0.7, q) + 0.55 * smooth(0.6, 1, q) + 0.16 * Math.sin(2.3 * t - 3 * q);
      const u = x + 0.2 * Math.cos(a),
        v = y + 0.2 * Math.sin(a),
        k = z + 0.07 * q * Math.sin(1.7 * t - 2 * q);
      bone(x, y, z, 0.07 - 0.016 * q, u, v, k, 0.066 - 0.016 * q);
      [x, y, z] = [u, v, k];
    }
  }
}

export const runnersGLSL = {
  count: cats * bones,
  code: /* glsl */ `
    uniform highp sampler2D boneMap;
    uniform vec4 heads[${cats}];
    uniform float pace;
    // Distance to the skin, the way out of it, and which bone is near: how
    // much body, leg or tail this is.
    float skin(vec3 p,int who,out vec3 n,out vec3 part){
      float sum=0.;n=vec3(0.);part=vec3(0.);
      for(int i=0;i<${bones};i++){
        vec4 a=texelFetch(boneMap,ivec2(2*i,who),0),b=texelFetch(boneMap,ivec2(2*i+1,who),0);
        vec3 d=b.xyz-a.xyz,q=p-a.xyz;
        float h=clamp(dot(q,d)/max(dot(d,d),1e-5),0.,1.);
        q-=d*h;
        float l=length(q),e=l-mix(a.w,b.w,h),k=exp(-34.*e);
        sum+=k;n+=k*q/max(l,1e-4);
        if(i>=7&&i<23){int j=(i-7)&3;part.x+=k*(float(j)+h)*.25;}
        if(i>=23)part.y+=k*(float(i-23)+h)*.25;
        if(i<2)part.z+=k;
      }
      part/=max(sum,1e-20);
      n=normalize(n+1e-6);
      return -log(max(sum,1e-20))/34.;
    }
    // From the cat's own space to its place on the band, with which it bends.
    vec3 seat(vec3 q,int who,out vec3 ahead,out vec3 up,out vec3 beside){
      float place=fract(float(who)/${cats}.+pace);
      vec4 c=along(place,0),c2=along(place+.004,0);
      float reach=length(c2.xyz-c.xyz)/.004,big=${size}*mix(1.,.55,omen.x)*mix(.55,1.,smoothstep(.05,.3,c.w));
      place+=q.x*big/max(reach,1.);
      c=along(place,0);c2=along(place+.004,0);
      vec4 e=along(place,1),n=along(place,2);
      up=-normalize(n.xyz);ahead=normalize(c2.xyz-c.xyz);beside=normalize(cross(ahead,up));
      return c.xyz+up*(mix(e.w,.045,smoothstep(.05,.3,c.w))+big*q.y)+big*beside*q.z;
    }
  `,
  // The whiskers, six to a cat.
  whiskers: /* glsl */ `
    int who=idx/6,k=idx%6;
    float s=k<3?1.:-1.,row_=float(k%3)-1.,t=st.x;
    vec4 H=heads[who];
    vec3 h=vec3(.23-.10*t*t,-.095-.05*row_*(.3+t)+.07*t*(1.-t)+.02*sin(3.*swift+id)*t,s*(.10+.34*t));
    vec3 q=vec3(H.xy,0.)+vec3(H.z*h.x-H.w*h.z,h.y,H.w*h.x+H.z*h.z);
    q.y+=(2.*st.y-1.)*.007*(1.-.8*t);
    p=seat(q,who,axisX,axisY,axisZ);
    alpha=.85;
  `,
  vertex: /* glsl */ `
    int k=idx%${bones},who=idx/${bones};
    vec4 a=texelFetch(boneMap,ivec2(2*k,who),0),b=texelFetch(boneMap,ivec2(2*k+1,who),0);
    // A capsule round the bone, drawn on to the skin.
    vec3 d=b.xyz-a.xyz;float l=max(length(d),1e-4);d/=l;
    vec3 x=normalize(cross(d,abs(d.z)>.8?vec3(1.,0.,0.):vec3(0.,0.,1.))),y=cross(d,x);
    float t=st.y*3.-1.,turned=st.x*tau;
    float end=t<0.?t:t>1.?t-1.:0.,ring=cos(end*pi*.5);
    float r=mix(a.w,b.w,clamp(t,0.,1.));
    vec3 q=a.xyz+d*(l*clamp(t,0.,1.)+r*sin(end*pi*.5))+(x*cos(turned)+y*sin(turned))*r*ring;
    vec3 nn,part;
    for(int i=0;i<3;i++){float e=skin(q,who,nn,part);q-=nn*e;}
    skin(q,who,nn,part);
    p=seat(q,who,axisX,axisY,axisZ);
    face=axisX*nn.x+axisY*nn.y+axisZ*nn.z;
    lie=vec4(q,float(who)+.01);
    open=shelter(p+axisY*.12,face);
    open.x*=mix(.55,1.,smoothstep(0.,.8,q.y));
  `,
  fragment: /* glsl */ `
    vec3 pos=at,v=eyeFor(pos),part,n;
    int who=int(lie.w);
    skin(lie.xyz,who,n,part);
    vec4 H=heads[who];
    // Hair lies backwards.
    vec3 q=lie.xyz;
    float hair=noise(vec2(q.x*9.+q.y*5.,q.y*46.-q.x*20.+q.z*31.))-.5;
    n=normalize(n+.22*hair*vec3(.4,.7,.6));
    vec3 h=q-vec3(H.xy,0.);
    h=vec3(H.z*h.x+H.w*h.z,h.y,-H.w*h.x+H.z*h.z);
    float isHead=smoothstep(.40,.33,length(h-vec3(.02,.06,0.)));
    // Ginger, white with patches, gray, and cream with dark points.
    vec3 coat,dark,pale;
    float marks=0.,socks=smoothstep(.62,.72,part.x);
    float wavy=q.x*21.+2.*q.y+1.6*sin(q.y*7.);
    float stripe=smoothstep(.15,.55,sin(wavy+.8*sin(q.y*9.+q.x*4.)))*smoothstep(.62,.85,q.y+.1*sin(q.x*11.));
    stripe=max(stripe*part.z,smoothstep(.2,.6,sin(part.y*34.))*step(.01,part.y));
    stripe=max(stripe,smoothstep(.2,.6,sin(part.x*30.))*step(.02,part.x)*(1.-part.z)*.8);
    stripe=max(stripe*(1.-isHead),isHead*smoothstep(.35,.7,cos(h.z*46.))*smoothstep(.08,.15,h.y)*step(abs(h.z),.12));
    if(who==0){coat=vec3(.83,.36,.10);dark=vec3(.50,.15,.035);pale=vec3(.95,.86,.73);marks=stripe;}
    else if(who==1){coat=vec3(.90,.87,.81);pale=coat;float m=noise(q.xy*3.1+q.z*2.+4.);dark=m>.5?vec3(.75,.33,.10):vec3(.16,.12,.12);marks=smoothstep(.62,.66,noise(q.xy*2.6+vec2(q.z*3.,7.))+.12*part.z);}
    else if(who==2){coat=vec3(.36,.40,.47);dark=vec3(.13,.15,.20);pale=vec3(.88,.88,.88);marks=stripe;}
    else{coat=vec3(.86,.74,.58);dark=vec3(.24,.13,.09);pale=coat;marks=max(max(smoothstep(.35,.8,part.x),smoothstep(.1,.5,part.y)),isHead*max(smoothstep(.02,.16,h.x-.5*abs(h.z)-.4*max(h.y,0.)),smoothstep(.24,.31,h.y)));}
    vec3 c=mix(coat,dark,marks);
    if(who!=3)c=mix(c,pale,max(socks,max(isHead*smoothstep(.15,.21,h.x-.9*max(0.,h.y+.05)),smoothstep(-.35,-.75,n.y)*part.z*.8)));
    // Inside of the ears, nose, mouth and eyes.
    c=mix(c,vec3(.85,.42,.38),smoothstep(.22,.27,h.y)*smoothstep(.01,.04,h.x)*smoothstep(.075,.05,abs(abs(h.z)-.195-.12*(h.y-.28)))*isHead*.8);
    float snout=step(.1,h.x)*isHead;
    c=mix(c,vec3(.62,.2,.2),snout*smoothstep(.034,.024,length(vec2(h.z*.8,h.y+.055))));
    c=mix(c,vec3(.15,.07,.06),snout*smoothstep(.010,.004,abs(h.y+.128-9.*h.z*h.z+.8*abs(h.z)))*step(abs(h.z),.1));
    vec2 eye=vec2(abs(h.z)-.125,h.y-.045);
    float blink=smoothstep(.0,.02,abs(fract(.17*clock+.29*lie.w)-.5));
    eye.y/=mix(.12,1.,blink);
    float ball=snout*smoothstep(.077,.069,length(eye*vec2(1.,1.1))),rim=snout*smoothstep(.092,.082,length(eye*vec2(1.,1.1)));
    vec3 iris=who==3?vec3(.18,.5,.85):who==1?vec3(.35,.68,.25):vec3(.95,.66,.12);
    c=mix(c,vec3(.06,.03,.03),rim);
    c=mix(c,mix(vec3(.01),iris,smoothstep(.022,.03,length(eye*vec2(1.25,.72)))),ball);
    vec3 N=normalize(axisX*n.x+axisY*n.y+axisZ*n.z);
    float nv=sat(dot(N,v));
    vec3 light=vec3(1.,.95,.88)*(.75*sat(.75*dot(N,keyWay)+.25)*open.y)+fill(N)*open.x;
    vec3 lit=c*light;
    // The low sun shines through the hair at the edge.
    float back=sat(.55+dot(N,sun.xyz)*.75)*pow(1.-nv,2.4);
    lit+=sunHue*mix(c,vec3(1.),.35)*back*1.5*(.4+.6*open.y)*(1.+1.2*hair);
    lit+=vec3(1.,.97,.9)*(ball*smoothstep(.02,.012,length(eye-vec2(-.018,.022)))*1.3);
    gl_FragColor=vec4(lit,1.);
  `,
};
