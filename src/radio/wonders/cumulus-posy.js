import * as T from 'three';
import { batch } from '../stage.js';
import { assemble, egg, join, rod, sculpt } from '../sculpt.js';

// What lies closest to us and has to be solid: flowers with real petals that the
// sun shines through, and our own shoes. Both are drawn from back to front, so
// they need no depth.
const { sin, cos, PI, max, min, abs } = Math;

// Petals and hearts of four kinds of flower. A coat is the kind, petal or heart,
// how far out, and how far across.
function petals() {
  const position = [],
    coat = [],
    index = [];
  const patch = (nu, nv, at, paint) => {
    const first = position.length / 3;
    for (let i = 0; i <= nu; i++)
      for (let j = 0; j <= nv; j++) {
        const u = i / nu,
          v = (2 * j) / nv - 1;
        position.push(...at(u, v));
        coat.push(...paint(u, v));
        if (i === nu || j === nv) continue;
        const o = first + i * (nv + 1) + j;
        index.push(o, o + nv + 1, o + 1, o + 1, o + nv + 1, o + nv + 2);
      }
  };
  // shape(u, v) is along, across and up.
  const ring = (kind, n, turn, nu, nv, shape) => {
    for (let k = 0; k < n; k++) {
      const a = turn + (2 * PI * k) / n,
        c = cos(a),
        s = sin(a);
      patch(
        nu,
        nv,
        (u, v) => {
          const [x, y, z] = shape(u, v, k);
          return [c * x - s * y, s * x + c * y, z];
        },
        (u, v) => [kind, 0, u, v],
      );
    }
  };
  const heart = (kind, r, high) =>
    patch(
      5,
      16,
      (u, v) => {
        const b = (0.5 - 0.5 * u) * PI,
          a = v * PI;
        return [r * sin(b) * cos(a), r * sin(b) * sin(a), high + 0.62 * r * cos(b)];
      },
      (u, v) => [kind, 1, 1 - u, v],
    );
  // Poppy: two bowls of silk behind, two in front, crumpled at the edge.
  for (const [turn, low] of [
    [0.4, 0],
    [0.4 + PI / 2, 0.06],
  ])
    ring(0, 2, turn, 7, 12, (u, v, k) => {
      const wide = 0.86 * sin(PI * min(0.62, 0.08 + 0.6 * u)) * (1 - 0.22 * u ** 6);
      const x = 0.05 + 0.98 * u * (1 - 0.2 * v * v * u);
      return [
        x,
        wide * v,
        low + 0.5 * u ** 1.7 + 0.16 * v * v * u + 0.045 * u * sin(9 * v + 3 * k + turn) - 0.1 * u ** 5,
      ];
    });
  heart(0, 0.2, 0.08);
  // Daisy.
  for (const back of [1, 0])
    ring(1, 11, back * 0.29, 5, 4, (u, v, k) => [
      0.2 + (0.76 + 0.05 * sin(5 * k + back)) * u,
      0.115 * v * sin(PI * (0.14 + 0.72 * u)) ** 0.6,
      0.05 - 0.05 * back + 0.13 * u - 0.24 * u * u * (0.7 + 0.3 * sin(3 * k)) - 0.05 * v * v,
    ]);
  heart(1, 0.31, 0.02);
  // Cornflower: trumpets with a torn mouth, and small ones in the middle.
  ring(2, 10, 0, 5, 8, (u, v, k) => [
    0.1 + u * (0.7 + 0.2 * abs(sin(1.5 * PI * v)) + 0.04 * sin(3 * k)),
    v * (0.05 + 0.25 * u ** 1.8),
    0.34 * u * (1 - 0.35 * u) + 0.1 * (1 - v * v) * u,
  ]);
  ring(2, 7, 0.3, 4, 6, (u, v) => [
    0.04 + u * (0.4 + 0.12 * abs(sin(1.5 * PI * v))),
    v * (0.04 + 0.14 * u ** 1.6),
    0.1 + 0.46 * u * (1 - 0.3 * u),
  ]);
  heart(2, 0.13, 0.2);
  // Buttercup.
  ring(3, 5, 0.2, 6, 8, (u, v) => [
    0.04 + 0.86 * u * (1 - 0.14 * v * v),
    0.47 * v * sin(PI * min(0.7, 0.08 + 0.64 * u)),
    0.5 * u ** 1.5 + 0.14 * v * v * u,
  ]);
  heart(3, 0.2, 0.1);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array((position.length / 3) * 2), 2));
  g.setAttribute('coat', new T.Float32BufferAttribute(coat, 4));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

export function posy(w, count, code) {
  const mesh = batch(
    w,
    petals(),
    count,
    /* glsl */ `
    float kind;
    vec4 f=bloomAt(id,kind);
    if(abs(kind-coat.x)>.5)p=vec3(0.,0.,99.);
    else{
      vec2 q=stem(f.x,f.y,f.z,f.w,1.);
      float size=(kind<.5?.066:kind<1.5?.058:kind<2.5?.056:.044)*(.75+.6*fract(id*.4142))*(1.+.1*lightBand(idx)+.08*pluck[idx%12]);
      // It looks up and at us, each in its own way.
      float up=.3+.62*f.w,c=cos(up),s=sin(up),b=6.28*f.w,roll=-.9*f.z+.1*sin(swift+id);
      mat3 m=mat3(cos(b),sin(b),0.,-sin(b),cos(b),0.,0.,0.,1.);
      m=mat3(1.,0.,0.,0.,c,-s,0.,s,c)*m;
      m=mat3(cos(roll),sin(roll),0.,-sin(roll),cos(roll),0.,0.,0.,1.)*m;
      p=vec3(q,0.)+size*(m*p);
      skin=m*normal;
      part=coat;
    }
  `,
    {
      order: 9,
      code: `${code}in vec4 coat;varying vec3 skin;varying vec4 part;`,
      fragmentCode: 'uniform vec4 sun;uniform vec3 sunTint,skyTint;varying vec3 skin;varying vec4 part;',
      material: { transparent: true, depthTest: false, depthWrite: false },
      fragment: /* glsl */ `
      float kind=floor(part.x+.5),u=part.z,v=part.w;
      vec3 n=normalize(skin);
      n*=sign(n.z+1e-4);
      float vein=.86+.2*noise(vec2(v*9.,u*2.+kind*7.));
      vec3 c;
      if(kind<.5)c=mix(vec3(.62,.02,.008),vec3(1.,.09,.025),smoothstep(.1,.8,u))*vein*mix(1.,.12,smoothstep(.36,.2,u));
      else if(kind<1.5)c=vec3(.93,.92,.96)*(.9+.1*cos(v*8.));
      else if(kind<2.5)c=mix(vec3(.16,.05,.6),vec3(.13,.27,1.1),smoothstep(.2,.8,u))*vein;
      else c=mix(vec3(.75,.38,.01),vec3(1.05,.74,.03),smoothstep(1.,.35,abs(v)))*vein;
      if(part.y>.5)c=kind<.5?mix(vec3(.02,.016,.03),vec3(.2,.25,.09),smoothstep(.62,.4,u))
        :kind<1.5?vec3(1.05,.56,.03)*(.55+.7*noise(vec2(v*22.,u*13.)))
        :kind<2.5?vec3(.3,.04,.42):vec3(.75,.5,.02)*(.6+.6*noise(vec2(v*16.,u*9.)));
      // Light from the front, from above, and through the petal from behind.
      vec3 to=normalize(vec3(sun.x,max(.2,sun.y)+.5,.35));
      float lit=max(0.,dot(n,to)),deep=part.y>.5?mix(1.,.6,u):.42+.58*smoothstep(0.,.55,u);
      float through=part.y>.5?0.:pow(max(0.,1.-abs(n.z)*.62),1.4);
      vec3 light=sunTint*(.18+.72*lit+.62*through)+skyTint*(.34+.3*n.y);
      c*=light*deep;
      // Silk and wax shine a little.
      c+=sunTint*(kind>2.5?.3:.1)*pow(max(0.,dot(n,normalize(to+vec3(0.,0.,1.)))),18.);
      gl_FragColor=vec4(c,1.);
    `,
    },
  );
  return mesh;
}

// A canvas shoe, toe up: the sole behind, the instep rising to the ankle.
const shape = (x, y, z) => {
  const side = 0.07 * (y > 0 ? y : 0.4 * y);
  x += side;
  let d = egg(x, y, z, 0, 0.42, 0.02, 0.47, 0.5, 0.34);
  d = join(d, rod(x, y, z, [0, 0.36, 0.06], [0.02, -0.75, 0.32], 0.36, 0.37), 0.2);
  d = join(d, rod(x, y, z, [0.02, -0.7, 0.3], [0.04, -1.5, 0.5], 0.33, 0.3), 0.1);
  // The tongue stands up a little between the laces.
  d = join(d, rod(x, y, z, [0, 0.1, 0.36], [0.02, -0.72, 0.62], 0.1, 0.13), 0.12);
  // A rubber sole all around, a finger wider than the cloth.
  const k = egg(x, y, 0, 0, 0.0, 0, 0.53, 1.02, 1),
    slab = max(k, abs(z + 0.16) - 0.13);
  return join(d, slab, 0.03);
};

export function* shoes(w, code) {
  const solid = yield* sculpt(shape, [-0.68, -1.2, -0.36], [0.68, 1.12, 0.86], 0.036);
  yield;
  const mesh = batch(
    w,
    assemble([solid], () => [0, 0, 0, 0]),
    2,
    /* glsl */ `
    float way=id<.5?-1.:1.,tap=id<.5?toes.x:toes.y;
    at_=vec3(position.x,position.yz);
    // A foot that taps turns about its heel. The toes fall outward.
    float lean=-.16+.5*tap+.12*toes.z,c=cos(lean),s=sin(lean);
    float a=-way*(.17+.05*sin(.6*swift+id)-.17*toes.z);
    vec3 q=vec3(p.x*way,p.y+1.,p.z);
    skin=vec3(normal.x*way,normal.yz);
    q=vec3(q.x,c*q.y-s*q.z,s*q.y+c*q.z);
    skin=vec3(skin.x,c*skin.y-s*skin.z,s*skin.y+c*skin.z);
    mat2 m=mat2(cos(a),sin(a),-sin(a),cos(a));
    q.xy=m*q.xy;
    skin.xy=m*skin.xy;
    p=vec3(toes.w+way*(.136-.012*toes.z),-1.08,0.)+.215*q;
  `,
    {
      order: 10,
      code: `${code}varying vec3 at_,skin;`,
      fragmentCode: 'uniform vec4 sun;uniform vec3 sunTint,skyTint,landTint;varying vec3 at_,skin;',
      // Mirrored for the left foot, so either winding is a front.
      material: { transparent: true, depthTest: false, depthWrite: false },
      fragment: /* glsl */ `
      vec3 n=normalize(skin);
      if(n.z<-.12)discard;
      vec3 q=at_;
      q.x+=.07*(q.y>0.?q.y:.4*q.y);
      float px=fwidth(q.y)*1.2+.002;
      vec3 rubber=vec3(.9,.87,.79);
      vec3 cloth=mix(dye[1],vec3(.75,.05,.04),.6);
      // The weave of the canvas, from near.
      float weave=.5+.5*sin(q.x*240.)*sin(q.y*240.);
      vec3 c=cloth*(.86+.2*noise(q.xy*9.)+.12*weave*smoothstep(.02,.004,px));
      float shine=.05;
      // Seams, the tongue, eyelets.
      float seam=abs(abs(q.x)-.3+.1*q.y);
      c*=1.-.45*smoothstep(.028+px,.012,seam)*step(q.y,.18);
      float open=smoothstep(.17+px,.17-px,abs(q.x)+.05*q.y)*step(q.y,.17);
      c=mix(c,cloth*.5,open);
      float rung=(q.y+.2*q.x)*5.2+.4,line=(fract(rung)-.5)/5.2,row=step(rung,1.25)*step(-3.6,rung);
      vec2 eyelet=vec2(abs(q.x)-.235,line);
      float ring=length(eyelet);
      c=mix(c,vec3(.8,.78,.72),row*smoothstep(.042+px,.042-px,ring)*step(.08,q.z));
      // Laces are round and lie on the tongue with a shadow under them.
      float across=smoothstep(.235+px,.235-px,abs(q.x))*row*step(.08,q.z);
      c*=1.-.5*across*smoothstep(.085,.03,abs(line+.02));
      float cord=smoothstep(.04+px,.04-px,abs(line))*across;
      vec3 lace=rubber*1.08*(1.-.45*pow(abs(line)/.04,2.))*(.9+.14*sin((q.x*2.+line*3.)*60.));
      c=mix(c,lace,cord);
      n=normalize(n+vec3(0.,1.2*line/.04*cord,0.));
      // The cap over the toes, with its welt.
      float edge=q.y-.34-.2*(1.-4.*q.x*q.x);
      float cap=smoothstep(-px,px,edge);
      c=mix(c,rubber,cap);
      c*=1.-.45*exp(-900.*edge*edge);
      shine=mix(shine,.3,cap);
      // The sole and its stripe.
      float sole=smoothstep(-.02+px,-.02-px,q.z);
      c=mix(c,rubber*.93,sole);
      c=mix(c,cloth*.8,sole*smoothstep(.03+px,.03-px,abs(q.z+.12)));
      c*=1.-.4*exp(-1200.*(q.z+.015)*(q.z+.015));
      shine=mix(shine,.22,sole);
      // A sock with a stripe.
      float sock=smoothstep(-.86+px,-.86-px,q.y);
      vec3 knit=mix(vec3(.86,.84,.8),dye[2],step(.5,fract(q.y*7.))*.8)*(.8+.2*sin(q.x*90.));
      c=mix(c,knit,sock);
      vec3 to=normalize(vec3(sun.x*1.2,max(.15,sun.y)+.5,.25));
      float lit=max(0.,dot(n,to)*.85+.15),rim=pow(1.-max(0.,n.z),2.5);
      vec3 light=sunTint*(.16+.85*lit)+skyTint*(.36+.26*n.y)+landTint*.16*max(0.,-n.y+.3);
      c*=light*mix(.35,1.,smoothstep(-.95,-.1,q.y));
      c+=sunTint*(shine*pow(max(0.,dot(n,normalize(to+vec3(0.,0.,1.)))),24.)+.22*rim*lit);
      gl_FragColor=vec4(c,1.);
    `,
    },
  );
  return mesh;
}
