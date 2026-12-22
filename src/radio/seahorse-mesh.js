// A seahorse in three levels of detail, drawn by one shader. Its line comes
// from a texture with one pose to a row, so every animal can move on its own.
import * as T from 'three';
import { shader, noCull } from '../world.js';
import { mix, smooth, TAU } from '../random.js';
import { stageGLSL } from './stage.js';
import { bones, cols } from './seahorse.js';

// Along the head from the nape to the lips: middle, half height, half width.
const skull = [
  [-0.085, -0.004, 0.02, 0.018],
  [-0.06, 0.012, 0.062, 0.042],
  [-0.02, 0.014, 0.08, 0.055],
  [0.03, 0.006, 0.075, 0.056],
  [0.075, -0.002, 0.052, 0.042],
  [0.115, -0.002, 0.029, 0.024],
  [0.16, 0.001, 0.0205, 0.018],
  [0.23, 0.004, 0.018, 0.016],
  [0.262, 0.006, 0.021, 0.018],
  [0.283, 0.008, 0.03, 0.022],
  [0.294, 0.009, 0.026, 0.019],
  [0.297, 0.009, 0.0, 0.0],
];
function head(u) {
  let i = 1;
  while (i < skull.length - 1 && skull[i][0] < u) i++;
  const a = skull[i - 1],
    b = skull[i],
    k = (u - a[0]) / (b[0] - a[0]),
    q = i > 9 ? k : smooth(0, 1, k) * 0.5 + k * 0.5;
  return [1, 2, 3].map((j) => mix(a[j], b[j], q));
}

// level 0 is for one that is larger than the screen, 3 for a curl of a few pixels.
function anatomy(level) {
  const position = [],
    normal = [],
    part = [],
    index = [];
  const grid = (nx, ny, kind, point) => {
    const from = part.length;
    for (let i = 0; i <= nx; i++)
      for (let j = 0; j <= ny; j++) {
        const [p, n = [0, 0, 1]] = point(i / nx, j / ny, i, j);
        position.push(...p);
        normal.push(...n);
        part.push(kind);
        if (i < nx && j < ny) {
          const a = from + i * (ny + 1) + j,
            b = a + ny + 1;
          index.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
  };
  const step = [0.25, 0.5, 2, 7][level],
    round = [48, 22, 10, 5][level];
  const at = [];
  for (let i = 0; i < cols; i += step) at.push(i);
  if (at.at(-1) !== cols - 1) at.push(cols - 1);
  grid(at.length - 1, round, 0, (u, v, i) => [[at[i], v * TAU, 0]]);
  const long = [60, 40, 14, 7][level];
  grid(long, [30, 20, 9, 5][level], 1, (u, v) => {
    const x = mix(-0.085, 0.297, u),
      a = v * TAU,
      [m, h, wide] = head(x),
      [m2, h2] = head(Math.min(0.297, x + 0.002)),
      slope = (m2 + h2 - m - h) / 0.002;
    const n = [-slope * 0.6, Math.cos(a) / Math.max(h, 0.004), Math.sin(a) / Math.max(wide, 0.004)],
      l = Math.hypot(n[1], n[2]);
    return [
      [x, m + h * Math.cos(a), wide * Math.sin(a)],
      [n[0], n[1] / l, n[2] / l],
    ];
  });
  if (level < 3)
    for (const side of [1, -1])
      grid(level > 1 ? 5 : 12, level > 1 ? 8 : 18, 2, (u, v) => {
        const a = u * 1.7,
          b = v * TAU;
        const n = [Math.sin(a) * Math.cos(b), Math.sin(a) * Math.sin(b), side * Math.cos(a)];
        return [[0.042 + 0.0225 * n[0], 0.022 + 0.0225 * n[1], side * 0.041 + 0.0225 * n[2]], n];
      });
  // The crown.
  for (let k = 0; k < (level > 2 ? 1 : 5); k++) {
    const a = [0, 0.75, -0.75, 0.35, -0.35][k],
      z = [0, 0, 0, 0.8, -0.8][k],
      high = [0.066, 0.045, 0.045, 0.045, 0.045][k];
    const up = [Math.sin(a) - 0.25, Math.cos(a), z];
    const l = Math.hypot(...up);
    grid(level > 1 ? 2 : 5, level > 1 ? 4 : 8, 3, (u, v) => {
      const r = 0.0165 * (1 - u) ** 0.8 * (1 - 0.35 * Math.sin(Math.PI * u)),
        b = v * TAU;
      const o = [Math.cos(b), 0, Math.sin(b)];
      return [up.map((x, i) => [-0.03, 0.076, 0][i] + (x / l) * high * u + r * o[i]), o];
    });
  }
  // The fins come last, for they let the rest shine through.
  if (level < 3) {
    grid(level > 1 ? 12 : 60, level > 1 ? 2 : 8, 4, (u, v) => [[u, v, 0]]);
    for (const side of [1, -1]) grid(level > 1 ? 5 : 18, level > 1 ? 2 : 6, 5, (u, v) => [[u, v, side]]);
  }
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  g.setAttribute('part', new T.Float32BufferAttribute(part, 1));
  g.setIndex(index);
  return g;
}

// A row after the poses holds the thickness and the rings of the body.
export function measures(data, row) {
  bones.forEach((b, i) => data.set([b.back, b.front, b.ring, i / cols], (row * cols + i) * 4));
}

const vertex = (rows) => /* glsl */ `
${stageGLSL}
uniform highp sampler2D poses;
attribute float part;
attribute vec4 place,look,more;
varying vec3 at,vN,vT;
varying vec4 skin;   // along, round, part, generation
varying vec4 life;   // glow, seed, roll, wide
vec4 bone(int i,float row){return texelFetch(poses,ivec2(i,int(row+.5)),0);}
void main(){
  float flip=look.y;
  vec3 p=vec3(0.),n=vec3(0.,0.,1.),t=vec3(1.,0.,0.);
  skin=vec4(0.,0.,part,look.w);
  vec4 top=bone(0,look.x);
  float thin=top.w;
  if(part<.5||part>3.5){
    float k=part<.5?position.x:part<4.5?mix(45.,75.,position.x):13.;
    // A smooth curve through the joints, for those seen from close by.
    int i=min(int(k),${cols - 2});
    float f=k-float(i);
    vec4 b=bone(i,look.x),e=bone(i+1,look.x),m=mix(bone(i,${rows}.),bone(i+1,${rows}.),f);
    if(f>0.){
      float l=distance(b.xy,e.xy),g=1.-f;
      vec2 mid=b.xy*g*g*(1.+2.*f)+e.xy*f*f*(3.-2.*f)+l*f*g*(g*vec2(cos(b.z),sin(b.z))-f*vec2(cos(e.z),sin(e.z)));
      b=vec4(mid,mix(b.zw,e.zw,f));
    }
    vec2 dir=vec2(cos(b.z),sin(b.z)),nor=vec2(-dir.y,dir.x);
    t=vec3(dir,0.);
    if(part<.5){
      float a=position.y,ca=cos(a),sa=sin(a);
      float swell=1.+more.y*bell((k-44.)/17.)*(ca<0.?.75:.12);
      float side=.5*(m.x+m.y),wide=.86*side;
      float r=ca>0.?m.x:m.y*swell;
      // Bony rings, with a knob where they cross the ridges.
      float ring=pow(abs(cos(pi*(m.z-.5))),7.);
      float ridge=pow(.5+.5*cos(3.5*2.*a),3.);
      float lump=1.+.07*ring+.09*ring*ridge+.24*ring*pow(max(0.,ca),18.);
      float tip=k>250.?(255.-k)/5.:1.;
      p=vec3(b.xy+nor*ca*r*lump*b.w*tip,sa*wide*mix(1.,swell,.7)*lump*b.w*tip);
      n=vec3(nor*ca/max(r,1e-4),sa/max(wide,1e-4));
      n=normalize(n);
      skin.x=m.z;skin.y=a;
      life.w=r;
    }else if(part<4.5){
      float u=position.x,v=position.y;
      float high=.15*pow(max(0.,sin(pi*mix(.06,.9,u))),.6)*thin*smoothstep(.45,.95,thin);
      float wave=sin(15.*u-13.*clock-1.5*v+more.z*6.);
      // All its rays spread from the middle of the back.
      float lead=bone(60,look.x).z-.5*(u-.5)+.35+.03*wave;
      vec2 away=vec2(-sin(lead),cos(lead));
      p=vec3(b.xy+nor*m.x*b.w*.8+away*high*v,.022*wave*v);
      n=normalize(vec3(-dir*.55*cos(15.*u-13.*clock),1.));
      skin.x=u;skin.y=v;life.w=1.;
    }else{
      float u=position.x,v=position.y,s=position.z;
      float beatOf=sin(17.*clock+more.z*9.);
      float a=mix(-1.15,1.05,u)+.2*beatOf;
      vec2 q=.07*v*(.75+.25*sin(pi*u))*thin*(dir*cos(a)+nor*sin(a));
      p=vec3(b.xy-nor*.02+q,s*(.043*b.w+.05*v*(.6+.3*beatOf*(u-.3))));
      n=normalize(vec3(-.4*dir,s));
      skin.x=u;skin.y=v;life.w=1.;
    }
  }else{
    vec4 nod=bone(int(look.x+.5),${rows + 1}.);
    float s=nod.x,a=top.z+pi+nod.y;
    vec2 u=vec2(cos(a),sin(a)),v=vec2(u.y,-u.x);
    p=vec3(top.xy+s*(u*(position.x+.02)+v*position.y),s*position.z);
    n=normalize(vec3(u*normal.x+v*normal.y,normal.z));
    t=vec3(u,0.);
    skin.x=position.x;
    skin.y=part<1.5?atan(position.z/.055,position.y/.08):position.y;
    life.w=position.z;
  }
  float c=cos(place.w),s=sin(place.w);
  mat2 turnIt=mat2(c,s,-s,c);
  p.x*=flip;n.x*=flip;t.x*=flip;
  p=vec3(turnIt*p.xy,p.z)*place.z+vec3(place.xy,look.z);
  vN=vec3(turnIt*n.xy,n.z);
  vT=vec3(turnIt*t.xy,t.z);
  life.xyz=vec3(more.x,more.z,more.w);
  at=p;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}
`;

const fragment = /* glsl */ `
${stageGLSL}
uniform vec3 coat[6];
uniform vec3 sea[3];
uniform vec4 focus;
varying vec3 at,vN,vT;
varying vec4 skin,life;
vec3 shine(vec3 n,vec3 v,vec3 base,float open,float gloss,float thin){
  const vec3 key=normalize(vec3(-.5,.72,.52)),back=normalize(vec3(.72,.34,-.55));
  float kd=dot(n,key);
  float web=noise(at.xy*3.1+vec2(.31*clock,.2*clock))-noise(at.yx*3.3-vec2(.27*clock,-.13*clock)+7.);
  float caustic=1.+.55*bell(web*9.)*sat(n.y*.6+.5);
  vec3 light=vec3(1.28,1.13,.94)*1.28*sat(kd*.82+.18)*caustic;
  light+=mix(sea[1]*.9,sea[2]*1.25,.5+.5*n.y)*.62;
  vec3 c=base*light*mix(.34,1.,open);
  // Light that has gone through the flesh comes out warmer.
  c+=base*sqrt(base+.002)*(.16+.3*thin)*sat(.55-kd);
  float edge=pow(1.-sat(dot(n,v)),3.);
  c+=sea[2]*1.5*edge*(.35+.65*sat(n.y*.5+.6))*open;
  c+=vec3(1.,.9,.72)*pow(sat(dot(n,back)+.25),3.)*edge*1.2;
  vec3 h=normalize(key+v);
  c+=vec3(1.,.95,.86)*gloss*(pow(sat(dot(n,h)),70.)*.6+.07*pow(sat(dot(n,h)),9.));
  return c;
}
void main(){
  vec3 v=normalize(cameraPosition-at),n=normalize(vN),t=normalize(vT);
  float kind=skin.z,odd=mod(floor(skin.w+.5),2.);
  vec3 dark=odd<.5?coat[0]:coat[3],pale=odd<.5?coat[1]:coat[4],gilt=odd<.5?coat[2]:coat[5];
  float seat=atan(at.y-focus.y,at.x-focus.x)/tau;
  vec3 note=chordAt(min(1.,.34*length(at.xy-focus.xy)),seat);
  float song=sat(dot(max(note,0.),vec3(.7,.6,.6)));
  float alpha=1.;
  vec3 c;
  if(kind<.5){
    vec3 b=cross(n,t);
    float q=skin.x,a=skin.y,foot=max(fwidth(q),1e-4);
    float seen=1./(1.+sq(foot*3.2));
    float d=fract(q)-.5;
    float ring=exp(-d*d*42.),slope=-84.*d*ring;
    float ridge=pow(.5+.5*cos(7.*a),3.),lean=-10.5*sin(7.*a)*pow(.5+.5*cos(7.*a),2.);
    n=normalize(n-seen*(t*slope*(.105+.12*ridge)+b*lean*.045*(.35+ring)));
    float open=mix(.72,.36+.64*sat(ring+.55*ridge+.25),seen);
    // The learned braid gives it its markings: freckles in bands.
    vec4 mark=fieldAt(neuralB,field3,8,vec2(.42*q+17.*life.y,1.1*cos(a)+3.));
    float belly=smoothstep(.35,-.75,cos(a)+.22*mark.x);
    vec3 base=mix(dark,pale,belly*.85);
    base=mix(base,dark*.45,.5*smoothstep(.15,.75,mark.y)*(1.-belly));
    vec2 cell=vec2(q*2.,a*7./pi);
    vec2 dot2=fract(cell)-.5;
    float freck=smoothstep(.3,.16,length(dot2+.18*mark.zw))*step(.52,hash21(floor(cell)+floor(31.*life.y)));
    base=mix(base,gilt,.6*freck*seen*(1.-belly*.6)*smoothstep(.0008,.004,foot));
    base=mix(base,gilt,.5*ring*(.25+.75*ridge)*mix(.4,1.,seen));
    c=shine(n,v,base,open,.5+.5*ring,sat(1.3-9.*life.w));
    // Every ring is one note of the scale.
    float own=lightBand(int(floor(q)));
    c+=gilt*(.03+.8*own*own+1.3*song)*ring*(.3+.7*ridge)*(.2+.8*sat(1.-dot(n,v)*.55))*(.5+life.x);
  }else if(kind<1.5){
    float u=skin.x,a=skin.y;
    float snout=smoothstep(.09,.13,u);
    float line=bell(fract(u*(snout>.5?46.:0.))*6.-3.)*snout;
    vec2 g=vec2(u+.012,life.w);
    // The gill cover is a shell with fine rays.
    float r=length((vec2(u+.012,cos(a)*.08+.02))*vec2(1.,1.1));
    float rays=.5+.5*sin(26.*atan(cos(a)*.08+.02,u+.012));
    float cover=smoothstep(.052,.046,r);
    n=normalize(n+t*(.25*bell((r-.049)*150.)-.18*line)+.09*rays*cover*vec3(0.,1.,0.));
    float belly=smoothstep(.4,-.8,cos(a));
    vec3 base=mix(dark,pale,.2+.65*belly+.2*snout);
    base=mix(base,gilt,.4*line+.35*bell((r-.049)*170.)+.16*rays*cover);
    float freck=step(.68,hash21(floor(vec2(u*110.,a*5.))+floor(31.*life.y)))*smoothstep(.45,.2,length(fract(vec2(u*110.,a*5.))-.5));
    base=mix(base,gilt,.55*freck*(1.-snout));
    float around=length(vec2(u-.042,cos(a)*.075-.018));
    base=mix(base,dark*.35,.7*bell((around-.03)*110.));
    c=shine(n,v,base,.94-.25*bell((r-.054)*130.),.9,.35);
    c+=gilt*song*.5*(line+rays*cover*.4);
  }else if(kind<2.5){
    vec2 g=(vec2(skin.x,skin.y)-vec2(.042,.022))/.0225;
    float r=length(g+vec2(-.05,.02)),a=atan(g.y,g.x);
    vec3 ring=mix(gilt*1.25,pale*.7,.5+.5*sin(19.*a+3.*sin(5.*a)))*(.55+.6*smoothstep(.9,.45,r));
    vec3 base=mix(vec3(.004,.005,.01),ring,smoothstep(.4,.46,r));
    base=mix(base,dark*.12,smoothstep(.78,.9,r));
    c=base*(.55+.8*sat(dot(n,vec3(-.5,.72,.52))));
    c+=vec3(1.,.97,.9)*1.8*smoothstep(.94,.975,dot(n,normalize(vec3(-.42,.62,.75))));
    c+=sea[2]*.5*smoothstep(.93,.97,dot(n,normalize(vec3(.4,-.45,.8))));
  }else if(kind<3.5){
    c=shine(n,v,mix(dark,gilt,smoothstep(.07,.13,skin.y)),.95,.9,.8)+gilt*song*.7;
  }else{
    float u=skin.x,e=skin.y;
    if(dot(n,v)<0.)n=-n;
    float ray=pow(.5+.5*cos(tau*u*(kind<4.5?15.:9.)),2.);
    vec3 base=mix(pale,gilt,.35+.5*ray);
    c=shine(n,v,base,1.,.5,1.)*1.05+gilt*(.12+.55*song)*ray;
    alpha=(.32+.5*ray*(1.-.35*e)+.4*smoothstep(.86,.98,e))*smoothstep(1.02,.93,e);
  }
  // Far down it is the color of the water.
  c=mix(c,c*.16+mix(sea[0],sea[1],.55)*.55,life.z);
  gl_FragColor=vec4(max(c,vec3(0.)),alpha);
}
`;

export function herd(w, rows, texture, own, sizes) {
  const uniforms = Object.assign(w.uniforms, { poses: { value: texture }, ...own });
  const material = shader(uniforms, vertex(rows), fragment, {
    transparent: true,
    side: T.DoubleSide,
    forceSinglePass: true,
  });
  return sizes.map((most, level) => {
    const g = anatomy(level);
    const attributes = ['place', 'look', 'more'].map((name) => {
      const a = new T.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(T.DynamicDrawUsage);
      g.setAttribute(name, a);
      return a;
    });
    g.instanceCount = 0;
    w.scene.add(noCull(g, material, 6 - level));
    const [place, look, more] = attributes;
    let n = 0;
    return {
      most,
      clear: () => (n = 0),
      add(x, y, size, turn, row, flip, z, generation, glow, belly, seed, haze) {
        if (n >= most) return;
        place.array.set([x, y, size, turn], n * 4);
        look.array.set([row, flip, z, generation], n * 4);
        more.array.set([glow, belly, seed, haze], n * 4);
        n++;
      },
      send() {
        g.instanceCount = n;
        for (const a of attributes) {
          a.clearUpdateRanges();
          a.addUpdateRange(0, n * 4);
          a.needsUpdate = n > 0;
        }
      },
    };
  });
}
