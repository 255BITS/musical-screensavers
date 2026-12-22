import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { shader, noCull, uniform } from '../world.js';
import { Parts, brass, gold, metal, wood, RIGHT } from '../craft.js';
import { mix } from '../random.js';
import { studio, stageGLSL, backdrop, additive } from './stage.js';
import { omens } from './dream.js';
import { Band, bed, bars, columns, lines, pads, pitch, spot, flyers, rollers } from './marble-band.js';

const f = (x) => x.toFixed(4);
const orbs = flyers + rollers;
const skins = 4,
  cymbals = 3;

// What glass sees: the club behind the camera, the lamps, and the bed below.
const clubGLSL = /* glsl */ `
uniform highp sampler2D bedMap;
uniform vec4 orbs[${orbs}],pads[${pads.length}];
uniform float hits[${pads.length}];
uniform float open_;
vec3 club(vec3 r){
  vec3 side=mix(dye[1],dye[2],smoothstep(-.8,.8,r.x));
  vec3 c=mix(vec3(.045,.02,.014),side*.1,smoothstep(-.3,.5,r.y));
  c+=side*.3*exp(-9.*abs(r.y-.06));
  // One wide lamp over the table and a row of small ones along the wall.
  vec2 q=r.xz/max(.05,r.y);
  c+=step(.05,r.y)*smoothstep(.62,.5,abs(q.x+.45))*smoothstep(.34,.24,abs(q.y+.25))*vec3(1.,.86,.66)*2.3;
  float a=atan(r.x,-r.z)*3.5,k=floor(a);
  vec2 lamp=vec2(fract(a)-.5,(r.y-.24-.07*sin(k*2.4))*3.5);
  c+=ramp(hash21(vec2(k,3.)))*exp(-dot(lamp,lamp)*70.)*2.4;
  return c;
}
vec3 marbleHue(vec2 p,float h){return ramp(sat(.5+p.x*.085+.07*p.y+.14*(h-.5)));}
vec3 below(vec3 o,vec3 r){
  if(r.y>-.02)return club(r);
  vec2 q=o.xz-r.xz*(o.y-.08)/r.y;
  if(abs(q.x)>${f(bed.x)}||abs(q.y)>${f(bed.z)})
    return vec3(.12,.045,.02)*exp(-.12*length(q));
  float row=floor(q.y/${f(pitch * 0.8660254)}+${f(lines / 2)});
  float odd=mod(row,2.)*.5-.25;
  float col=floor(q.x/${f(pitch)}-odd+${f(columns / 2)});
  vec4 s=texelFetch(bedMap,ivec2(clamp(col,0.,${f(columns - 1)}),clamp(row,0.,${f(lines - 1)})),0);
  float on=.5-.5*cos(s.x);
  return mix(vec3(.012,.014,.03),marbleHue(q,.5)*1.1,on);
}
// Where a ray meets a ball, or -1.
float meet(vec3 o,vec3 r,float size,out float rim){
  float b=dot(o,r),h=b*b-dot(o,o)+size*size;
  rim=h/(size*size);
  return h<0.?-1.:-b-sqrt(h);
}
`;

// A ball needs no triangles: a square that faces the eye, and a ray for each dot.
function squares(n) {
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.instanceCount = n;
  return g;
}
const facing = /* glsl */ `
  vec3 toward=normalize(cameraPosition-middle);
  vec3 across=normalize(cross(vec3(0.,1.,0.),toward)),upward=cross(toward,across);
  at=middle+(across*position.x+upward*position.y)*size*1.12;
  gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
`;

function smallOnes(w) {
  w.scene.add(
    noCull(
      squares(columns * lines),
      shader(
        w.uniforms,
        /* glsl */ `
        ${stageGLSL}
        uniform highp sampler2D bedMap;
        varying vec3 at,middle;
        varying vec4 how;
        varying float own;
        void main(){
          int row=gl_InstanceID/${columns},col=gl_InstanceID%${columns};
          how=texelFetch(bedMap,ivec2(col,row),0);
          own=hash21(vec2(float(col),float(row)));
          float size=${f(pitch / 2)};
          middle=vec3(
            (float(col)-${f((columns - 1) / 2)}+(float(row&1)*.5-.25))*${f(pitch)},
            size+.17*how.z,
            (float(row)-${f((lines - 1) / 2)})*${f(pitch * 0.8660254)});
          ${facing}
        }
      `,
        /* glsl */ `
        ${stageGLSL}
        ${clubGLSL}
        varying vec3 at,middle;
        varying vec4 how;
        varying float own;
        void main(){
          vec3 r=normalize(at-cameraPosition),o=cameraPosition-middle;
          float rim,t=meet(o,r,${f(pitch / 2)},rim);
          if(t<0.)discard;
          vec3 n=(o+r*t)*${f(2 / pitch)};
          float nv=sat(-dot(n,r));
          // It rolls over an axis of its own. Half of the glass is milk with a
          // color in it, the other half is night with one thin thread.
          float a=.5*(own-.5);
          vec3 m=n;
          m.xz=turn(a)*m.xz;
          m.yz=turn(how.x)*m.yz;
          float bright=smoothstep(.1,-.1,m.y+.1*sin(5.*m.x+tau*own));
          vec3 hue=marbleHue(middle.xz,own);
          vec3 inside=refract(r,n,.68);
          vec3 core=n+inside*.9;
          core.xz=turn(a+tau*own)*core.xz;
          float thread=bell((core.x+.3*sin(4.*core.z))*6.);
          float key=sat(dot(n,normalize(vec3(-.4,.9,.25))));
          vec3 dark=mix(vec3(.007,.009,.024),dye[1]*.07,own)+hue*thread*.13;
          dark+=hue*.1*sat(-dot(n,normalize(vec3(-.4,.9,.25)))+.3);
          vec3 milk=hue*(.3+.85*key)*(.86+.28*own)+vec3(1.,.95,.85)*.14*key;
          milk*=1.+.45*lightLevel.x*open_;
          vec3 c=mix(dark,milk,bright);
          vec3 seen=club(reflect(r,n));
          c+=seen*(.05+.6*pow(1.-nv,4.));
          c+=hue*how.w*.7;
          // The large ones keep the lamp off their neighbors.
          for(int i=${flyers};i<${orbs};i++){
            vec2 d=middle.xz-orbs[i].xz;
            c*=1.-.72*bell(length(d+vec2(-.08,.05))*2.7);
          }
          c*=smoothstep(0.,.35,rim)*mix(.45,1.,smoothstep(-.6,.5,n.y));
          gl_FragColor=vec4(c,1.);
        }
      `,
      ),
    ),
  );
}

function largeOnes(w) {
  w.scene.add(
    noCull(
      squares(orbs),
      shader(
        w.uniforms,
        /* glsl */ `
        ${stageGLSL}
        uniform vec4 orbs[${orbs}],spins[${orbs}];
        varying vec3 at,middle;
        varying vec4 spin;
        varying float size,own;
        void main(){
          vec4 orb=orbs[gl_InstanceID];
          middle=orb.xyz;
          size=orb.w;
          spin=spins[gl_InstanceID];
          own=fract(float(gl_InstanceID)*.382+.1);
          ${facing}
        }
      `,
        /* glsl */ `
        ${stageGLSL}
        ${clubGLSL}
        varying vec3 at,middle;
        varying vec4 spin;
        varying float size,own;
        void main(){
          vec3 r=normalize(at-cameraPosition),o=cameraPosition-middle;
          float rim,t=meet(o,r,size,rim);
          if(t<0.)discard;
          vec3 n=(o+r*t)/size;
          float nv=sat(-dot(n,r));
          vec3 hue=ramp(own);
          // Through the glass and out at the back: everything upside down.
          vec3 in_=refract(r,n,.66);
          float through=-2.*dot(n,in_);
          vec3 back=n+in_*through;
          vec3 out_=refract(in_,-back,1.52);
          if(dot(out_,out_)<.01)out_=reflect(in_,-back);
          vec3 c=below(middle+back*size,out_)*mix(vec3(1.),hue,.22)*.9;
          // A twist of ribbon in the middle, three blades round one axis.
          float s=spin.w;
          vec3 axis=spin.xyz;
          for(int i=0;i<6;i++){
            vec3 p=n+in_*through*(.24+.1*float(i));
            p=p*cos(s)+cross(axis,p)*sin(s)+axis*dot(axis,p)*(1.-cos(s));
            // One broad ribbon with a pale edge, turned once from pole to pole.
            p.xz=turn(2.2*p.y+own*tau)*p.xz;
            float wide=.46*sqrt(max(0.,1.-1.5*p.y*p.y));
            float blade=smoothstep(.17,.1,abs(p.z))*smoothstep(wide,wide-.07,abs(p.x));
            float edge=smoothstep(wide-.17,wide-.1,abs(p.x));
            c=mix(c,mix(hue*1.05,vec3(1.,.94,.84),edge)*(.55+.45*sat(p.y+.6)),.62*blade);
          }
          c=mix(c,club(reflect(r,n)),.04+.8*pow(1.-nv,4.));
          c*=smoothstep(0.,.05,rim);
          gl_FragColor=vec4(c,1.);
        }
      `,
      ),
    ),
  );
}

// The table top round the bed, with the light of the bars on the wood.
function top(w) {
  w.scene.add(
    noCull(
      new T.PlaneGeometry(60, 40).rotateX(-RIGHT),
      shader(
        w.uniforms,
        /* glsl */ `
        varying vec3 at;
        void main(){at=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}
      `,
        /* glsl */ `
        ${stageGLSL}
        ${clubGLSL}
        varying vec3 at;
        void main(){
          vec3 r=normalize(at-cameraPosition);
          float board=at.z/1.15+.5,n=floor(board),e=abs(fract(board)-.5);
          vec4 g=fieldAt(neuralB,field2,8,vec2(at.x*.35+n*3.7,at.z*2.6));
          vec4 fine=fieldAt(neuralA,field1,16,vec2(at.x*.8+n*1.7,at.z*11.));
          float vein=.5+.5*sin(9.*g.x+5.*g.y+26.*fract(board)+3.*fine.x);
          vec3 base=mix(vec3(.05,.015,.007),vec3(.19,.07,.025),.3+.45*vein+.2*hash21(vec2(n,1.)));
          base*=smoothstep(.5,.485,e)*.8+.2;
          float lamp=exp(-.018*dot(at.xz-vec2(-.6,-1.5),at.xz-vec2(-.6,-1.5)));
          vec3 c=base*(.1+1.05*lamp);
          float shade=1.;
          for(int i=0;i<${pads.length};i++){
            vec4 p=pads[i];
            vec2 d=at.xz-p.xz;
            bool bar=i>=${skins + cymbals};
            if(bar)d.x=max(0.,abs(d.x)-p.w)*1.2;
            float l=length(d);
            shade*=1.-(bar?.45:i<${skins}?.8:.35)*smoothstep(p.w*(bar?.4:1.25),p.w*(bar?.05:.75),l);
            c+=base*ramp(bar?float(i-7)/11.:float(i)/6.)*hits[i]*5.*exp(-1.6*max(0.,l-(bar?0.:p.w)));
          }
          vec2 q=abs(at.xz)-vec2(${f(bed.x)},${f(bed.z)});
          shade*=mix(.3,1.,smoothstep(.1,.75,length(max(q,0.))));
          c*=shade;
          vec3 m=reflect(r,normalize(vec3(.02*fine.y,1.,.02*fine.z)));
          c+=club(m)*(.03+.3*pow(1.-sat(-r.y),5.))*shade;
          gl_FragColor=vec4(c,1.);
        }
      `,
      ),
      -10,
    ),
  );
}

// Skins, cymbals and bars, which all move when they are hit.
function instruments(w, tints) {
  const add = (geometry, n, body, look) => {
    const g = new T.InstancedBufferGeometry();
    g.index = geometry.index;
    for (const [name, value] of Object.entries(geometry.attributes)) g.setAttribute(name, value);
    g.instanceCount = n;
    w.scene.add(
      noCull(
        g,
        shader(
          w.uniforms,
          /* glsl */ `
          ${stageGLSL}
          uniform vec4 pads[${pads.length}];
          uniform float hits[${pads.length}];
          varying vec3 at,nor,own;
          varying float hit,which;
          void main(){
            vec3 p=position,n=normal;
            own=position;
            ${body}
            nor=n;at=p+pad.xyz;
            gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
          }
        `,
          /* glsl */ `
          ${stageGLSL}
          ${clubGLSL}
          varying vec3 at,nor,own;
          varying float hit,which;
          void main(){
            vec3 r=normalize(at-cameraPosition),n=normalize(nor);
            if(dot(n,r)>0.)n=-n;
            float nv=sat(-dot(n,r)),key=sat(dot(n,normalize(vec3(-.4,.9,.25))));
            vec3 c;
            ${look}
            gl_FragColor=vec4(c,1.);
          }
        `,
          { side: T.DoubleSide, forceSinglePass: true },
        ),
      ),
    );
  };
  add(
    new T.RingGeometry(0.001, 0.985, 72, 14).rotateX(-RIGHT),
    skins,
    /* glsl */ `
    vec4 pad=pads[gl_InstanceID];
    hit=hits[gl_InstanceID];
    which=float(gl_InstanceID);
    float l=length(p.xz);
    p.xz*=pad.w;
    p.y=.075*hit*cos(9.*l-14.*(1.-hit))*(1.-l*l);
  `,
    /* glsl */ `
    float l=length(own.xz);
    vec4 grain=fieldAt(neuralB,field2,8,own.xz*1.4+which);
    vec3 hue=ramp(which/3.);
    // Light travels out from the stroke, and there is a lamp inside the drum.
    float ring=bell((l-1.05*(1.-hit))*7.)*smoothstep(.04,.4,hit);
    c=vec3(1.,.86,.66)*(.12+.62*key)*(.93+.09*grain.x);
    c*=1.-.35*smoothstep(.36,.34,l)*step(.5,which);
    c=mix(c,hue*(.18+.3*key),smoothstep(.86,.875,l)*.8);
    c+=hue*(ring*1.3+hit*hit*(.7*bell(1.4*l))+.06);
    c+=club(reflect(r,n))*(.03+.25*pow(1.-nv,4.));
    for(int i=0;i<${flyers};i++){
      vec3 d=orbs[i].xyz-at;
      if(d.y<0.)continue;
      c*=1.-.75*exp(-dot(d.xz,d.xz)*22.)*exp(-1.5*d.y);
    }
  `,
  );
  const plate = [
    [0.03, 0.13],
    [0.12, 0.125],
    [0.2, 0.08],
    [0.24, 0.05],
    [0.6, 0.02],
    [1, -0.05],
  ].map(([x, y]) => new T.Vector2(x, y));
  add(
    new T.LatheGeometry(plate, 80),
    cymbals,
    /* glsl */ `
    vec4 pad=pads[gl_InstanceID+${skins}];
    hit=hits[gl_InstanceID+${skins}];
    which=float(gl_InstanceID);
    p*=pad.w;
    p.y-=.05;
    float a=.13*(which-1.)+.24*hit*sin(15.*(1.-hit)+which),b=.16+.2*hit*cos(13.*(1.-hit));
    p.xy=turn(a)*p.xy;n.xy=turn(a)*n.xy;
    p.yz=turn(-b)*p.yz;n.yz=turn(-b)*n.yz;
  `,
    /* glsl */ `
    float l=length(own.xz);
    vec2 way=own.xz/max(l,.01);
    // Turned metal: the lamp draws a bow tie over the grooves.
    float groove=.5+.5*sin(l*210.);
    vec3 v=reflect(r,n);
    float bow=pow(abs(dot(way,normalize(vec2(.5,-.86)))),14.)+.5*pow(abs(dot(way,normalize(vec2(-.8,-.6)))),30.);
    vec3 gilt=vec3(1.,.62,.2);
    c=gilt*(.05+.2*key+.75*bow*(.6+.4*groove))*(.75+.25*smoothstep(.24,.26,l));
    c+=gilt*club(v)*.3+ramp(.3+.3*which)*hit*(.25+.6*bell((l-1.1*(1.-hit))*5.));
  `,
  );
  add(
    new RoundedBoxGeometry(2, 0.13, 0.62, 2, 0.05),
    12,
    /* glsl */ `
    vec4 pad=pads[gl_InstanceID+7];
    hit=hits[gl_InstanceID+7];
    which=float(gl_InstanceID);
    p.x*=pad.w;
    p.y+=-.065+.03*hit*cos(2.2*own.x)*sin(30.*hit);
  `,
    /* glsl */ `
    vec3 hue=ramp(which/11.);
    vec3 v=reflect(r,n);
    c=hue*(.06+.26*key)+hue*lightBand(int(which))*.1;
    c+=mix(hue,vec3(1.),.3)*club(v)*(.22+.5*pow(1.-nv,4.));
    c+=mix(hue,vec3(1.,.95,.85),.12*hit)*hit*(.45+.55*bell(1.5*own.x));
    // The cord goes through at the two still points.
    c*=1.-.8*smoothstep(.07,.05,length(vec2((abs(own.x)-.72)*1.,own.z)))*step(.03,own.y);
  `,
  );

  const b = new Parts(w),
    chrome = metal(0xc8d3e6, 1);
  for (let i = 0; i < skins; i++) {
    const [x, y, z, r] = pads[i],
      deep = i === 0 ? 0.74 : i === 3 ? 0.66 : 0.4;
    b.cyl(metal(tints[[2, 0, 1, 0][i]], 0.55), x, y - deep / 2 - 0.02, z, r * 0.97, deep, null, 72);
    for (const at of [y, y - deep]) b.ring(chrome, x, at, z, r, 0.035, [RIGHT], 72);
    const lugs = i === 0 ? 10 : 8;
    for (let k = 0; k < lugs; k++) {
      const a = ((k + 0.5) * 2 * Math.PI) / lugs;
      b.cyl(
        chrome,
        x + r * 1.01 * Math.sin(a),
        y - deep / 2,
        z + r * 1.01 * Math.cos(a),
        0.022,
        deep,
        null,
        8,
      );
      b.soft(chrome, x + r * Math.sin(a), y - deep / 2, z + r * Math.cos(a), 0.09, 0.2, 0.09, [0, a, 0]);
    }
    for (let k = 0; k < 3; k++) {
      const a = (k * 2 * Math.PI) / 3 + 0.5;
      b.rod(
        chrome,
        [x + r * 0.96 * Math.sin(a), y - deep + 0.1, z + r * 0.96 * Math.cos(a)],
        [x + r * 1.12 * Math.sin(a), 0.03, z + r * 1.12 * Math.cos(a)],
        0.028,
      );
    }
  }
  for (let i = skins; i < skins + cymbals; i++) {
    const [x, y, z, r] = pads[i];
    b.cyl(chrome, x, y / 2, z, 0.026, y + 0.22, null, 10);
    b.cyl(brass, x, y + 0.13, z, 0.05, 0.07, null, 12);
    for (let k = 0; k < 3; k++) {
      const a = (k * 2 * Math.PI) / 3;
      b.rod(chrome, [x, 0.4, z], [x + 0.55 * r * Math.sin(a), 0.02, z + 0.55 * r * Math.cos(a)], 0.022);
    }
  }
  // Each half of the vibraphone stands on two rails over its pipes.
  for (const s of [-1, 1]) {
    for (const e of [-0.72, 0.72])
      b.rod(brass, [s * 7 + e, 0.44, 2.75], [s * 7 + e * 0.78, 0.6, -2.35], 0.04);
    for (const z of [2.7, -2.3])
      for (const e of [-0.7, 0.7]) b.rod(brass, [s * 7 + e, 0, z], [s * 7 + e, 0.48, z], 0.05);
  }
  for (const [x, y, z] of bars) b.cyl(gold, x, y / 2 - 0.08, z, 0.17, y - 0.16, null, 20);
  // The frame of the bed.
  const plank = wood(0x4b2012);
  for (const s of [-1, 1]) {
    b.soft(plank, 0, 0.08, s * (bed.z + 0.17), 2 * bed.x + 0.62, 0.24, 0.24);
    b.soft(plank, s * (bed.x + 0.17), 0.08, 0, 0.24, 0.24, 2 * bed.z + 0.4);
    b.soft(brass, 0, 0.19, s * (bed.z + 0.08), 2 * bed.x + 0.18, 0.035, 0.035);
    b.soft(brass, s * (bed.x + 0.08), 0.19, 0, 0.035, 0.035, 2 * bed.z + 0.18);
    for (const t of [-1, 1]) b.cyl(brass, s * (bed.x + 0.17), 0.2, t * (bed.z + 0.17), 0.08, 0.04, null, 20);
  }
  b.bake();
}

// The curve a ball has just flown, as a thread of light.
function arcs(w) {
  const g = new T.InstancedBufferGeometry(),
    strip = new T.PlaneGeometry(1, 1, 28, 1);
  g.index = strip.index;
  g.setAttribute('uv', strip.attributes.uv);
  g.setAttribute('position', strip.attributes.position);
  g.instanceCount = flyers;
  w.scene.add(
    noCull(
      g,
      shader(
        w.uniforms,
        /* glsl */ `
        ${stageGLSL}
        uniform vec4 leave[${flyers}],land[${flyers}],throw_[${flyers}];
        varying vec2 st;
        varying vec3 hue;
        varying float strength;
        vec3 way(int i,float u){
          vec3 p=mix(leave[i].xyz,land[i].xyz,u);
          p.y+=4.*throw_[i].x*u*(1.-u);
          return p;
        }
        void main(){
          int i=gl_InstanceID;
          float now=throw_[i].y,u=now*uv.x;
          vec3 p=way(i,u),next=way(i,u+.01);
          vec3 side=normalize(cross(next-p+vec3(0.,1e-4,0.),cameraPosition-p));
          p+=side*(uv.y-.5)*(.03+.16*uv.x*uv.x);
          st=uv;
          hue=ramp(fract(float(i)*.382+.1));
          strength=throw_[i].z*(.08+.92*pow(uv.x,2.2));
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }
      `,
        /* glsl */ `
        varying vec2 st;
        varying vec3 hue;
        varying float strength;
        void main(){
          float x=2.*st.y-1.;
          gl_FragColor=vec4(hue,strength*.75*(exp(-5.*x*x)-.0067));
        }
      `,
        { ...additive, side: T.DoubleSide, forceSinglePass: true },
      ),
      6,
    ),
  );
}

export function marbles(models, seed) {
  const w = studio(models, seed, 'marbles', { bloom: 0.13, sky: 0x8fa2e0, fill: 0x2a1720, light: 0xffd9a6 });
  const tints = w.palette(
    [0x20dcd2, 0x2b62ff, 0xff7a30],
    [0x2ad0ff, 0xf0317f, 0xffb727],
    [0xff4560, 0x7a34ff, 0x46f2d2],
    [0xffc04a, 0xff4b3a, 0x3fa8ff],
  );
  const u = w.uniforms;
  const omen = omens(w, { rest: 38, first: 14, rise: 1, hold: 11, fall: 1 });
  const band = new Band(
    models.nets,
    w.design,
    w.rng,
    Array.from({ length: rollers }, (_, i) => w.sample(i % 3)),
  );
  const map = new T.DataTexture(
    new Float32Array(band.state.length),
    columns,
    lines,
    T.RGBAFormat,
    T.FloatType,
  );
  const list = (n) => uniform(Array.from({ length: n }, () => new T.Vector4()));
  u.bedMap = uniform(map);
  u.orbs = list(orbs);
  u.spins = list(orbs);
  u.leave = list(flyers);
  u.land = list(flyers);
  u.throw_ = list(flyers);
  u.pads = uniform(pads.map((p) => new T.Vector4(...p)));
  u.hits = uniform(band.hits);
  u.open_ = uniform(0);
  const { dispose } = w;
  w.dispose = () => {
    map.dispose();
    dispose?.call(w);
  };
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  w.simulations.push((dt) =>
    band.step(dt, {
      attacks: w.meter.attacks,
      punch: w.meter.response.punch,
      rare: omen.value.y,
      calm: still.matches,
    }),
  );
  backdrop(
    w,
    /* glsl */ `
    ${clubGLSL}
    vec3 sky(vec3 ray,vec2 xy){
      vec3 side=mix(dye[1],dye[2],smoothstep(-.9,.9,xy.x));
      vec3 c=vec3(.012,.006,.008)+side*.16*exp(-5.*abs(ray.y-.02));
      // Lamps far out of focus: round, flat, with a slightly brighter edge.
      for(int k=0;k<3;k++){
        float z=float(k);
        vec2 q=vec2(atan(ray.x,-ray.z),ray.y-.02)*(6.+2.5*z);
        q.x+=.5*mod(floor(q.y),2.)+z*.37;
        vec2 cell=floor(q);
        float h=hash21(cell+z*9.+salt);
        if(h<.42||cell.y<0.||cell.y>3.)continue;
        vec2 p=fract(q)-.5-.16*vec2(sin(h*50.),cos(h*70.));
        float l=length(p),size=.17+.14*fract(h*17.);
        float disc=smoothstep(size,size-.03,l)*(.65+.35*smoothstep(size-.09,size-.02,l));
        c+=ramp(fract(h*7.3))*disc*(.1+.22*fract(h*31.)+.3*lightBand(int(h*11.9)))*exp(-.35*cell.y);
      }
      return c;
    }
  `,
  );
  top(w);
  smallOnes(w);
  instruments(w, tints);
  largeOnes(w);
  arcs(w);
  w.updates.push((_, fraction) => {
    const { data } = map.image;
    for (let i = 0; i < data.length; i++) data[i] = mix(band.old[i], band.state[i], fraction);
    map.needsUpdate = true;
    for (let i = 0; i < orbs; i++) {
      const at = (k) => mix(band.placesOld[4 * i + k], band.places[4 * i + k], fraction);
      u.orbs.value[i].set(at(0), at(1), at(2), at(3));
    }
    band.air.forEach((ball, i) => {
      // The picture is a part of a step behind the band.
      const now = Math.max(0, Math.min(1, ball.u - (1 - fraction) / (30 * ball.long)));
      u.leave.value[i].set(...spot(ball, ball.from), 0);
      u.land.value[i].set(...spot(ball, ball.to), 0);
      u.throw_.value[i].set(ball.high, now, ball.arc, 0);
      u.spins.value[i].set(0.6, 0, 0.8, 5 * ball.u + i);
    });
    band.pens.forEach((pen, i) => {
      const speed = Math.max(0.01, Math.hypot(pen.u, pen.v));
      u.spins.value[flyers + i].set(-pen.v / speed, 0, pen.u / speed, pen.roll);
    });
    const v = w.movement.pose,
      t = w.time;
    // Low between the marbles while it is a table, high up when it is a picture.
    const high = still.matches ? 0.75 : band.view;
    u.open_.value = high;
    const sway = (still.matches ? 0.2 : 1) * (1 - 0.75 * high);
    const turn = sway * (0.42 * Math.sin(0.16 * t + band.hand) + 0.12 * v[4]);
    const rise = mix(0.17 + 0.03 * v[5], 0.98, high);
    const far = mix(8.6 + 0.4 * v[6], 11.6, high);
    const aim = [mix(0.3 * v[7], 0, high), mix(0.95, 0, high), mix(-1.9, -0.75, high)];
    w.view(
      [
        aim[0] + far * Math.cos(rise) * Math.sin(turn),
        aim[1] + far * Math.sin(rise),
        aim[2] + far * Math.cos(rise) * Math.cos(turn),
      ],
      aim,
      mix(38, 41, high),
      1.5,
    );
    w.aperture = 9 * (1 - high);
  });
  return w;
}
