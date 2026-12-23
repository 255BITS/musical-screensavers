import * as T from 'three';
import { noCull, shader, uniform } from '../../world.js';
import { stageGLSL } from '../stage.js';
import { COLS } from './loom-cartoon.js';
import { FAR, HALF, HEDDLE, onLoom, weaveGLSL, clothGLSL } from './loom-weave.js';

const strips = (count, points) => {
  // `count` ribbons of quads. uv.x runs across, uv.y along.
  const g = new T.InstancedBufferGeometry(),
    at = [],
    index = [];
  for (let i = 0; i < points; i++) {
    const q = i / (points - 1);
    at.push(-1, q, 0, 1, q, 0);
    if (i) index.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i, 2 * i - 1, 2 * i + 1);
  }
  g.setAttribute('position', new T.Float32BufferAttribute(at, 3));
  g.setIndex(index);
  g.instanceCount = count;
  return g;
};
const measured = (w, mesh) => {
  mesh.onBeforeRender = (renderer, _, camera) => {
    const { height } = renderer.getRenderTarget() || renderer.domElement;
    w.uniforms.pixel.value = 2 / (camera.projectionMatrix.elements[5] * height);
  };
  return mesh;
};

// Warp threads in the light of the window, sounding when they are touched.
const stringsGLSL = /* glsl */ `
uniform float pixel;
uniform vec4 touch[8];     // x, seconds since, strength, where along the thread
// How far a string swings, from the note of its place and from every touch.
float swing(float x,float s){
  float u=abs(x)/half_*11.;
  int k=int(u);
  float note=mix(pluck[k],pluck[min(k+1,11)],fract(u));
  float a=.009*smoothstep(.12,.7,note);
  for(int i=0;i<8;i++){
    float d=abs(x-touch[i].x),t=touch[i].y;
    a+=.075*touch[i].z*exp(-2.1*t)*exp(-sq(d/.2))*smoothstep(0.,.03,t);
  }
  return a*(sin(pi*sat(s/far_))+.22*abs(sin(2.*pi*s/far_)));
}
`;

export function warp(w) {
  const vertex = /* glsl */ `
    ${stageGLSL}
    ${weaveGLSL}
    ${stringsGLSL}
    varying vec3 at;
    varying vec4 mine;     // across, half width, radius, cell row
    varying vec3 tie;      // column, lift, note
    void main(){
      int i=gl_InstanceID;
      float x=(float(i)+.5)/density-half_;
      float q=position.y,s=mix(-.03,far_,q<.12?q*.55:mix(.066,1.,(q-.12)/.88));
      int row=int(loomAt.y)+1;
      // The shed: every thread is up or down as the next row asks.
      float up=mix(warpOn(ivec2(i,row))?1.:0.,warpOn(ivec2(i,row+1))?1.:0.,pass.z);
      float open=s<heddle?s/heddle:1.-sat((s-heddle)/(far_-heddle));
      float rise=mix(-.14,.34,up)*open*(.55+.45*sin(pi*pass.z+.7));
      vec4 ink=drawnAt(ivec2(i,int(floor(loomAt.x+s*density))));
      // A creature on the strings holds them still under it and thickens them.
      float swung=swing(x,s)*(1.-.9*ink.a);
      vec3 p=onLoom(x,s,rise+.05*ink.a*sin(pi*min(1.,s*.8)));
      float dist=max(.1,-(viewMatrix*vec4(p,1.)).z),px=pixel*dist;
      float radius=.0056+.0042*ink.a,half2=max(radius+swung,1.55*px);
      p.x+=position.x*half2;
      at=p;
      mine=vec4(position.x,half2,radius,s*density);
      tie=vec3(float(i),up,swung);
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }
  `;
  const fragment = /* glsl */ `
    ${stageGLSL}
    ${weaveGLSL}
    varying vec3 at;
    varying vec4 mine;
    varying vec3 tie;
    void main(){
      float q=mine.x,hw=mine.y,r=mine.z;
      float row=loomAt.x+mine.w;
      if(row<loomAt.y)discard;
      // A swinging string is a spindle, brightest where it turns back.
      float blurred=smoothstep(.0,.5,tie.z/r);
      // One that is thinner than a pixel is spread over its neighbors.
      float thin=smoothstep(1.,1.6,hw/r)*(1.-blurred),bell_=.5+.5*cos(pi*q);
      float cover=mix(smoothstep(1.,.7,abs(q)),min(1.,2.*r/hw)*bell_,thin);
      cover=mix(cover,min(1.,r/hw*(.45+.5/sqrt(1.03-q*q)))*smoothstep(1.,.86,abs(q)),blurred);
      vec2 uv=vec2((tie.x+.5)/float(sheet.x),(row-loomAt.z)/float(sheet.y));
      vec4 ink=row-loomAt.z<float(sheet.y)?textureLod(cartoon,uv,0.):vec4(0.);
      vec3 v=normalize(cameraPosition-at),l=normalize(lamp-at),b=normalize(window_-at);
      vec3 slope=normalize(vec3(0.,profile(mine.w/density).zw));
      float round_=sqrt(max(0.,1.-q*q));
      vec3 h=normalize(l+v);
      float sheen=pow(sqrt(max(0.,1.-sq(dot(slope,h)))),46.);
      // Light from behind goes through silk.
      float through=pow(sat(dot(-v,b)),16.),broad=pow(sat(.5-.5*dot(v,b)),2.);
      vec3 base=mix(silk*vec3(1.,.8,.5),goldInk,.25+.18*sin(tie.x*.7)*sin(tie.x*.13));
      vec3 c=base*(vec3(1.18,1.05,.9)*(.07+.13*sat(dot(vec3(0.,.77,.64),l)))*(.4+.6*round_)+dawn*(.015+.07*broad+.85*through));
      c+=.28*sheen*vec3(1.2,.95,.65)*round_;
      if(ink.a>.02){
        // The cartoon dyes the bare warp, as in an ikat.
        vec3 dyed=lin(ink.rgb/ink.a);
        float gold=smoothstep(.3,.12,length(dyed-goldInk));
        c=mix(c,dyed*(.8+.4*through+.25*broad)+.2*sheen+gold*goldInk*.4,ink.a*.97);
        cover=min(1.,cover*(1.+.5*ink.a));
      }
      // The lower half of the shed lies in the shade of the upper.
      c*=mix(.5,1.,max(tie.y,ink.a));
      c+=dawn*blurred*(.15+3.*tie.z);
      // Shade under the comb and where the threads run into their beam.
      c*=mix(.35,1.,smoothstep(far_,far_-1.,mine.w/density));
      gl_FragColor=vec4(c,cover);
    }
  `;
  w.uniforms.pixel = uniform(0.001);
  const mesh = measured(
    w,
    noCull(
      strips(COLS, 30),
      shader(w.uniforms, vertex, fragment, { transparent: true, depthWrite: false, side: T.DoubleSide }),
      4,
    ),
  );
  w.scene.add(mesh);
  // Threads leave no depth, so that both sets of the shed show. The lens and
  // the shadows still have to know where they are.
  const depth = noCull(
    new T.PlaneGeometry(1, 1, 1, 24),
    shader(
      w.uniforms,
      `${stageGLSL}
      ${weaveGLSL}
      void main(){gl_Position=projectionMatrix*viewMatrix*vec4(onLoom(position.x*2.*half_,mix(.1,far_,uv.y),0.),1.);}`,
      'void main(){gl_FragColor=vec4(0.);}',
      { colorWrite: false, transparent: true, side: T.DoubleSide },
    ),
    7,
  );
  w.scene.add(depth);
  return [mesh, depth];
}

// One cord with a gold eye for every thread of the warp.
export function harness(w) {
  const vertex = (eye) => /* glsl */ `
    ${stageGLSL}
    ${weaveGLSL}
    uniform float pixel;
    varying vec3 at;
    varying vec3 mine;
    void main(){
      int i=gl_InstanceID;
      float x=(float(i)+.5)/density-half_;
      int row=int(loomAt.y)+1;
      float up=mix(warpOn(ivec2(i,row))?1.:0.,warpOn(ivec2(i,row+1))?1.:0.,pass.z);
      float s=heddle+.1*(float(i%8)-3.5)*.6;
      vec3 p=onLoom(x,s,mix(-.14,.34,up)*(.55+.45*sin(pi*pass.z+.7)));
      float dist=max(.1,-(viewMatrix*vec4(p,1.)).z),px=pixel*dist;
      ${
        eye
          ? `
      float hw=max(.0078,.7*px);
      p+=vec3(position.x*hw,(position.y-.5)*max(.085,2.*px),.004);
      mine=vec3(position.x,position.y*2.-1.,min(1.,.0078/hw));`
          : `
      float hw=max(.0021,1.2*px),q=position.y;
      p.x+=position.x*hw;
      p.y=mix(p.y-.8,5.7,q);
      mine=vec3(position.x,q,min(1.,.0021/hw));`
      }
      at=p;
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }
  `;
  const cord = /* glsl */ `
    ${stageGLSL}
    ${weaveGLSL}
    varying vec3 at;
    varying vec3 mine;
    void main(){
      vec3 v=normalize(cameraPosition-at);
      float through=pow(sat(dot(-v,normalize(window_-at))),9.);
      vec3 c=mix(vec3(.2,.13,.08),dawn,.25+.75*through)*(.3+1.6*through);
      gl_FragColor=vec4(c,min(1.,1.6*mine.z)*.8*smoothstep(0.,.05,mine.y)*(.5+.5*cos(pi*mine.x)));
    }
  `;
  const bead = /* glsl */ `
    ${stageGLSL}
    ${weaveGLSL}
    varying vec3 at;
    varying vec3 mine;
    void main(){
      float d=length(mine.xy);
      float a=smoothstep(1.,.75,d)*mine.z;
      float hole=smoothstep(.55,.35,length(mine.xy*vec2(1.6,2.4)));
      vec3 c=goldInk*(.5+1.1*sat(mine.y*.6+.4)+1.6*bell((length(mine.xy-vec2(-.3,.5)))*4.))*mix(vec3(1.),dawn,.4);
      gl_FragColor=vec4(c*(1.-.75*hole),a);
    }
  `;
  const add = (geometry, vert, frag, order) => {
    const look = { transparent: true, depthWrite: false, side: T.DoubleSide };
    const mesh = measured(w, noCull(geometry, shader(w.uniforms, vert, frag, look), order));
    w.scene.add(mesh);
    return mesh;
  };
  return [add(strips(COLS, 2), vertex(false), cord, 3), add(strips(COLS, 2), vertex(true), bead, 5)];
}

export function cloth(w, flight) {
  const g = new T.PlaneGeometry(1, 1, 120, 200);
  const vertex = /* glsl */ `
    ${stageGLSL}
    ${weaveGLSL}
    ${flight}
    varying vec3 at,normal_,slope,across;
    varying vec2 place;
    void main(){
      float x=position.x*2.*half_,s=mix(-7.04,.12,uv.y);
      place=vec2(x*density+${COLS / 2}.,s*density);
      vec4 p=profile(s);
      at=vec3(x,p.xy);
      slope=vec3(0.,p.zw);
      across=vec3(1.,0.,0.);
      normal_=vec3(0.,-p.w,p.z);
      fly(x,s,at,across,slope,normal_);
      gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
    }
  `;
  const fragment = /* glsl */ `
    ${stageGLSL}
    ${weaveGLSL}
    ${clothGLSL}
    ${flight}
    uniform vec4 undone;      // cloth unpicked, how tight the strings, their last strain and hum
    varying vec3 at,normal_,slope,across;
    varying vec2 place;
    void main(){
      vec2 cell=vec2(place.x,place.y+loomAt.x);
      float row=floor(cell.y);
      if(trip.x>.02){
        // Both ends are knotted into tassels while it leaves the loom.
        float hem=min(place.y+7.04*density,loomAt.y-cell.y+1.);
        float fray=smoothstep(.02,.3,trip.x)*17.;
        if(hem<fray){
          float knot=abs(fract(place.x/8.)-.5);
          if(knot>mix(.2,.4,smoothstep(17.,12.,hem))*mix(1.,.8,smoothstep(4.,0.,hem))+.3*smoothstep(15.,17.,hem))discard;
        }
      }
      // The row on the loom ends where the shuttle has come to.
      if(row>loomAt.y+1.)discard;
      if(row>loomAt.y && (trip.x>0. || (at.x-pass.x)*pass.y>0.))discard;
      if(undone.x>0.){
        // Unpicked newest first, every thread pulled out to its own side.
        float down=(loomAt.x-cell.y)/(7.*density);
        float j=floor(cell.y/8.),q=sat((undone.x*1.3-down)*3.3);
        float x=place.x/(2.*half_*density);
        if(mod(j,2.)>.5)x=1.-x;
        x+=.05*hash21(vec2(j,1.));
        if(x<q*1.06){
          // Bare strings are left, and the loose end of the thread being drawn.
          // They draw together in sheaves, tighter as the moment comes.
          float belly_=sin(pi*sat(down*1.2));
          // Stretched to the limit, the whole warp necks in at the middle.
          float off_=(place.x-half_*density)*(1.+.09*undone.z*belly_);
          if(abs(off_)>half_*density)discard;
          float tie_=half_*density+off_+(11.*undone.y+1.5*undone.z)*belly_*sin(6.2832*place.x/80.);
          // Neighbors swing against each other: they hum, but do not flash.
          tie_+=undone.w*belly_*(mod(floor(tie_/9.),2.)*2.-1.);
          float warp_=abs(fract(tie_/9.)-.5);
          float wave=fract(cell.y/8.)-.5-.3*sin(90.*x+2.*j+4.*swift);
          bool end_=x>q*1.06-.12&&abs(wave)<.19;
          // Stretched thinner, and hotter.
          if(warp_>.13-.06*undone.z&&!end_)discard;
          vec3 thread=end_?mix(goldInk,silk,hash21(vec2(j,2.)))*1.3:mix(goldInk,silk,.35)*(.3+.75*undone.x+.7*undone.y+.95*undone.z)*(1.-4.*warp_);
          gl_FragColor=vec4(thread*(.5+.6*dawn),1.);
          return;
        }
      }
      vec2 size=vec2(length(vec2(dFdx(place.x),dFdy(place.x))),length(vec2(dFdx(place.y),dFdy(place.y))));
      vec3 n=normalize(normal_),v=normalize(cameraPosition-at);
      if(!gl_FrontFacing)n=-n;
      vec3 l=normalize(lamp-at),b=normalize(window_-at);
      vec3 c=threads(cell,size,Light(n,normalize(slope),normalize(across),v,l,b,!gl_FrontFacing));
      float s=place.y/density;
      if(trip.x<=0.){
        // The breast beam shades the cloth that has gone over it.
        c*=mix(1.,.62,smoothstep(-5.,-6.2,s));
        c*=.55+.45*smoothstep(0.,.22,.12-s+.02);
      }
      gl_FragColor=vec4(c,1.);
    }
  `;
  const mesh = noCull(g, shader(w.uniforms, vertex, fragment, { side: T.DoubleSide }), 0);
  w.scene.add(mesh);
  return mesh;
}

const box = (sx, sy, sz, x, y, z) => new T.BoxGeometry(sx, sy, sz, 1, 1, 1).translate(x, y, z);
const rod = (r, length, [x, y, z]) =>
  new T.CylinderGeometry(r, r, length, 40, 1).rotateZ(Math.PI / 2).translate(x, y, z);
const turned = (profile, axis = 'x') => {
  const g = new T.LatheGeometry(
    profile.map(([r, y]) => new T.Vector2(r, y)),
    36,
  );
  return axis === 'x' ? g.rotateZ(-Math.PI / 2) : g;
};

// The frame of the loom in dark wood and brass, the comb and the shuttle.
export function frame(w) {
  const vertex = /* glsl */ `
    varying vec3 at,n_,own;
    void main(){
      own=position;
      vec4 p=modelMatrix*vec4(position,1.);
      at=p.xyz;
      n_=mat3(modelMatrix)*normal;
      gl_Position=projectionMatrix*viewMatrix*p;
    }
  `;
  const fragment = /* glsl */ `
    ${stageGLSL}
    ${weaveGLSL}
    uniform float metal,grain,run;
    varying vec3 at,n_,own;
    vec3 room(vec3 r){
      vec3 toWindow=normalize(window_-at);
      float strip=smoothstep(.55,.98,dot(r,toWindow));
      return dawn*strip*2.4+vec3(.05,.035,.03)*(1.+r.y)+vec3(1.,.8,.55)*.5*smoothstep(.9,.99,dot(r,normalize(lamp-at)));
    }
    void main(){
      vec3 n=normalize(n_),v=normalize(cameraPosition-at),l=normalize(lamp-at);
      float along=grain<.5?own.y:own.x;
      vec2 across=grain<.5?own.xz:own.yz;
      float ring=noise(vec2(along*.7+noise(across*3.)*3.,length(across+vec2(.31,.17))*46.));
      float pore=noise(vec2(along*6.,dot(across,vec2(81.,97.))));
      vec3 wood=mix(vec3(.035,.011,.005),vec3(.2,.075,.026),ring*.8+.25*pore);
      // Inlaid lines of brass follow the edges.
      float px=fwidth(along)*1.5;
      float mark=0.;
      if(run>0.){
        float k=abs(fract(along/run)-.5)*run;
        mark=smoothstep(.012+px,.012,abs(k-.09))+smoothstep(.03+px,.03,k);
      }
      float m=max(metal,sat(mark));
      vec3 light=vec3(1.18,1.05,.9)*sat(dot(n,l)*.8+.2)*1.1+dawn*.7*sat(dot(n,normalize(window_-at)))+.05;
      float edge=pow(1.-sat(dot(n,v)),4.);
      vec3 r=reflect(-v,n);
      vec3 brass=vec3(.86,.5,.19)*(light*.2+room(r)*1.5);
      vec3 c=mix(wood*light+(.05+.5*edge)*room(r),brass,m);
      gl_FragColor=vec4(c,1.);
    }
  `;
  const stuff = (metal, grain, run) =>
    shader(
      { ...w.uniforms, metal: uniform(metal), grain: uniform(grain), run: uniform(run) },
      vertex,
      fragment,
    );
  const upright = stuff(0, 0, 3.4),
    beam = stuff(0, 1, 2.83),
    plain = stuff(0, 1, 0),
    brass = stuff(1, 1, 0);
  const all = new T.Group();
  const add = (geometry, material, parent = all) => {
    const mesh = noCull(geometry, material, 1);
    parent.add(mesh);
    return mesh;
  };
  const out = HALF + 0.62;
  const breast = onLoom(0, -0.6, -0.42),
    roller = onLoom(0, -6.22, -0.5),
    back = onLoom(0, FAR, -0.3);
  for (const side of [-1, 1]) {
    add(box(0.62, 11.4, 0.74, side * out, 0.4, -0.2), upright);
    // The side of the loom that carries the warp back to its beam.
    const [, y, z] = onLoom(0, FAR * 0.5, -0.32);
    const rail = add(box(0.3, 0.42, FAR + 0.8, 0, 0, 0), plain);
    rail.position.set(side * (out - 0.02), y, z);
    rail.rotation.x = 0.7;
    const wheel = turned([
      [0, 0],
      [0.5, 0],
      [0.56, 0.04],
      [0.56, 0.12],
      [0.42, 0.16],
      [0.2, 0.18],
      [0.16, 0.3],
      [0, 0.32],
    ]);
    const cap = add(wheel, plain);
    cap.position.set(side * (out + 0.31), roller[1], roller[2] + 0.02);
    cap.scale.x = side;
  }
  add(rod(0.38, 2 * out, breast), plain);
  add(rod(0.42, 2 * out, roller), beam);
  add(rod(0.3, 2 * out, back), plain);
  add(box(2 * out + 0.62, 0.34, 1.1, 0, 5.75, onLoom(0, HEDDLE)[2]), beam);
  w.scene.add(all);

  const reed = new T.Group();
  add(box(2 * HALF + 0.5, 0.05, 0.07, 0, 0.6, 0), brass, reed);
  add(box(2 * HALF + 0.5, 0.17, 0.17, 0, -0.42, 0), plain, reed);
  const dents = noCull(
    new T.PlaneGeometry(2 * HALF + 0.2, 1),
    shader(
      w.uniforms,
      'varying vec3 at;void main(){vec4 p=modelMatrix*vec4(position+vec3(0.,.09,0.),1.);at=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
      /* glsl */ `
      ${stageGLSL}
      ${weaveGLSL}
      varying vec3 at;
      void main(){
        float k=at.x*density*.5,f=abs(fract(k)-.5),px=fwidth(k);
        float a=mix(clamp((.13-f)/px+.5,0.,1.),.26,smoothstep(.35,1.,px));
        float through=pow(sat(dot(normalize(at-cameraPosition),normalize(window_-at))),6.);
        gl_FragColor=vec4(goldInk*(.25+.5*f)+dawn*(.1+1.4*through),a*.55);
      }
    `,
      { transparent: true, depthWrite: false, side: T.DoubleSide },
    ),
    6,
  );
  reed.add(dents);
  all.add(reed);

  const shuttle = new T.Group();
  const hull = [];
  for (let i = 0; i <= 28; i++) {
    const q = i / 14 - 1;
    hull.push([0.115 * Math.pow(Math.max(0, 1 - Math.abs(q) ** 2.6), 0.75), q * 0.62]);
  }
  add(turned(hull), beamless(stuff), shuttle);
  for (const side of [-1, 1])
    add(
      turned([
        [0.0, 0.76],
        [0.02, 0.72],
        [0.048, 0.62],
        [0.074, 0.53],
        [0.076, 0.5],
        [0, 0.5],
      ]),
      brass,
      shuttle,
    ).scale.x = side;
  // The bobbin shows through the open top, wound with the color of this row.
  const bobbin = noCull(
    turned([
      [0, -0.27],
      [0.03, -0.27],
      [0.09, -0.2],
      [0.1, 0],
      [0.09, 0.2],
      [0.03, 0.27],
      [0, 0.27],
    ]),
    shader(
      w.uniforms,
      'varying vec3 own,n_;void main(){own=position;n_=mat3(modelMatrix)*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      /* glsl */ `
      ${stageGLSL}
      ${weaveGLSL}
      uniform vec3 bobbin;
      varying vec3 own,n_;
      void main(){
        float w_=sin(own.x*330.),l=sat(.3+.7*dot(normalize(n_),normalize(vec3(-.3,.8,.5))));
        gl_FragColor=vec4(bobbin*(1.2*l+.15)*(.8+.25*w_)+.12*pow(l,8.),1.);
      }
    `,
    ),
    1,
  );
  bobbin.position.y = 0.055;
  shuttle.add(bobbin);
  all.add(shuttle);

  // The thread that the shuttle leaves behind it.
  const trail = measured(
    w,
    noCull(
      strips(1, 24),
      shader(
        w.uniforms,
        /* glsl */ `
        ${stageGLSL}
        ${weaveGLSL}
        uniform float pixel;
        varying float across_;
        void main(){
          float end=-pass.y*half_,q=position.y,x=mix(pass.x-pass.y*.6,end,q);
          float s=mix(.5,.03,1.-pow(1.-q,2.2));
          vec3 p=onLoom(x,s,.05*(1.-q)+.04*sin(pi*q));
          float hw=max(.011,.8*pixel*-(viewMatrix*vec4(p,1.)).z);
          p.yz+=vec2(.7,.7)*position.x*hw;
          across_=position.x;
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }`,
        /* glsl */ `
        uniform vec3 bobbin;
        varying float across_;
        void main(){gl_FragColor=vec4(bobbin*(1.1-.6*across_*across_)+.06,1.);}`,
        { side: T.DoubleSide },
      ),
      2,
    ),
  );
  all.add(trail);
  return { all, reed, shuttle, trail };
}
const beamless = (stuff) => stuff(0, 1, 0);
