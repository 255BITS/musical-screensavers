import * as T from 'three';
import { noCull, shader, uniform } from '../../world.js';
import { clamp, random, smooth } from '../../random.js';
import { Contact } from '../contact.js';
import { meltGLSL } from './powers-kit.js';

// The glass marble breaks. It is drawn together as a melt (powers-kit.js), sets, and cools
// too fast: in the last second cracks run through it from the world inside, and the light
// of the world it will open on, which lies all round it, nearly dark, is in every crack.
// On the stroke it bursts by its own strain, the pieces of its picture fly out past the edges of the screen with a spray of fine chips, and the
// light of the break travels out over the world behind. The flight and the light are
// written here. How the world behind gives way and comes back is the recorded knock
// (contact.js), read as a zoom.
const rays = 13,
  chips = 90,
  dim = 0.2, // of the world behind, until the light reaches it
  held = 0.1, // seconds from the stroke until the first piece parts
  reach = 2.3, // how fast the light goes, in half screen heights a second
  // When the glass gives, in seconds before the stroke, and how far each crack jumps then.
  creep = [
    [1.15, 0.3],
    [0.78, 0.25],
    [0.44, 0.35],
    [0.2, 0.5],
  ];

// Glass struck at one point breaks into long splinters: cracks run out from the blow,
// none as wide apart as the next, and shorter ones cross between them. Each crack is a
// line the pieces on both sides share, so the closed marble is whole.
const step = 0.11; // between the kinks of a crack

function fracture(rng, hit) {
  const spread = Array.from({ length: rays }, () => 0.14 + rng() ** 1.6),
    total = spread.reduce((s, x) => s + x, 0);
  let turn = 6.3 * rng();
  const cracks = spread.map((width) => {
    const a = turn,
      ux = Math.cos(a),
      uy = Math.sin(a),
      along = hit[0] * ux + hit[1] * uy,
      end = -along + Math.sqrt(along * along + 1.0404 - hit[0] ** 2 - hit[1] ** 2);
    turn += (2 * Math.PI * width) / total;
    // How far the crack strays sideways, kink by kink; none at the rim.
    const kinks = Array.from({ length: 24 }, (_, i) => {
      const d = i * step,
        round = clamp((1.02 - Math.hypot(hit[0] + d * ux, hit[1] + d * uy)) / 0.25);
      return (rng() - 0.5) * 0.085 * round * Math.min(1, i / 2);
    });
    const at = (d) => {
      const i = Math.min(22, Math.floor(d / step)),
        off = kinks[i] + (kinks[i + 1] - kinks[i]) * (d / step - i);
      return [hit[0] + d * ux - off * uy, hit[1] + d * uy + off * ux];
    };
    // Its points from one distance to another.
    const run = (from, to) => {
      const points = [at(from)];
      for (let d = (Math.floor(from / step) + 1) * step; d < to - 1e-6; d += step) points.push(at(d));
      points.push(at(to));
      return points;
    };
    // Brightness, and how soon the crack gets going.
    return { a, end, at, run, bright: 0.45 + 0.55 * rng(), slow: 0.7 + 0.8 * rng() };
  });
  const at = [],
    piece = [],
    rim = [],
    crack = [],
    layer = [];
  const add = (outline) => {
    const points = outline.map((e) => e.p),
      cx = points.reduce((s, p) => s + p[0], 0) / points.length,
      cy = points.reduce((s, p) => s + p[1], 0) / points.length,
      weight = rng();
    // First the back face of the slab, then the front, which covers all but its edge.
    for (const back of [1, 0])
      outline.forEach(({ p, bright, slow }, i) => {
        const q = points[(i + 1) % points.length],
          dx = q[0] - p[0],
          dy = q[1] - p[1],
          long = Math.hypot(dx, dy);
        if (long < 1e-5) return;
        const deep = Math.abs(dx * (cy - p[1]) - dy * (cx - p[0])) / long;
        for (const [x, y, core] of [
          [cx, cy, 1],
          [p[0], p[1], 0],
          [q[0], q[1], 0],
        ]) {
          at.push(x, y, 0);
          piece.push(cx, cy, weight);
          rim.push(core, core * deep);
          crack.push(bright, slow);
          layer.push(back);
        }
      });
  };
  // An edge of a piece: points, and the look of the crack they lie on.
  const edge = (points, bright, slow) => points.slice(0, -1).map((p) => ({ p, bright, slow }));
  cracks.forEach((one, j) => {
    const next = cracks[(j + 1) % rays];
    let a = 0,
      b = 0,
      reachA = 0.1 + 0.16 * rng(),
      reachB = reachA * (0.7 + 0.6 * rng()),
      crossBefore = 0,
      withinBefore = 1;
    for (let ring = 0; ring < 5; ring++) {
      const last = ring === 4 || reachA > one.end - 0.22 || reachB > next.end - 0.22,
        toA = last ? one.end : reachA,
        toB = last ? next.end : reachB,
        // Cross cracks are faint, and many far ones are not seen before the glass parts.
        cross = rng() < 0.3 + 0.14 * ring ? 0 : (0.2 + 0.5 * rng()) / (1 + 0.3 * ring),
        within = 1.3 + 0.5 * ring + rng();
      const outline = edge(one.run(a, toA), one.bright, one.slow);
      if (last) {
        const from = one.at(toA),
          end = next.at(toB),
          first = Math.atan2(from[1], from[0]);
        let sweep = Math.atan2(end[1], end[0]) - first;
        sweep -= 2 * Math.PI * Math.floor(sweep / (2 * Math.PI));
        if (sweep > 6) sweep = 0;
        const n = Math.max(1, Math.ceil(sweep / 0.2));
        outline.push(
          ...edge(
            Array.from({ length: n + 1 }, (_, i) =>
              i === 0
                ? from
                : i === n
                  ? end
                  : [1.02 * Math.cos(first + (sweep * i) / n), 1.02 * Math.sin(first + (sweep * i) / n)],
            ),
            0,
            1,
          ),
        );
      } else outline.push(...edge([one.at(toA), next.at(toB)], cross, within));
      outline.push(...edge(next.run(b, toB).reverse(), next.bright, next.slow));
      // The inner edge is the outer one of the piece before.
      if (ring) outline.push(...edge([next.at(b), one.at(a)], crossBefore, withinBefore));
      add(outline);
      if (last) break;
      crossBefore = cross;
      withinBefore = within;
      a = toA;
      b = toB;
      const grown = 1.5 + 0.9 * rng();
      reachA = a * grown + 0.05;
      reachB = b * grown * (0.8 + 0.4 * rng()) + 0.05;
    }
  });
  // Splinters from the crushed place: a long point forward, uneven behind.
  for (let i = 0; i < chips; i++) {
    const x = hit[0] + 0.22 * (rng() - 0.5),
      y = hit[1] + 0.22 * (rng() - 0.5),
      weight = rng(),
      size = 0.014 + 0.075 * rng() ** 3,
      thin = 0.16 + 0.3 * rng(),
      lean = rng() - 0.5;
    for (const [u, v] of [
      [1.7, lean * thin],
      [-0.5 - 0.6 * rng(), thin],
      [-0.2 - 0.7 * rng(), -thin * (0.4 + rng())],
    ]) {
      at.push(u * size, v * size, 0);
      piece.push(x, y, weight);
      rim.push(2, 0);
      crack.push(0, 1);
      layer.push(0);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(at, 3));
  g.setAttribute('piece', new T.Float32BufferAttribute(piece, 3));
  g.setAttribute('rim', new T.Float32BufferAttribute(rim, 2));
  g.setAttribute('crack', new T.Float32BufferAttribute(crack, 2));
  g.setAttribute('layer', new T.Float32BufferAttribute(layer, 1));
  return g;
}

export function glass(w, models, seed, shared) {
  const rng = random(seed ^ 0x61a55);
  // Near the middle, where the next world lies, never quite in it.
  const hit = [-0.12 + 0.06 * rng(), 0.05 + 0.07 * rng()];
  const taken = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, depthBuffer: false });
  // The world behind, seen only dimly round the marble, at half the size of the screen.
  const below = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, depthBuffer: false });
  const own = {
    picture: uniform(taken.texture),
    box: uniform(new T.Vector4(0, 0, 1, 1)), // of the picture: corner and size, on the screen
    shot: uniform(new T.Vector4()), // centre and radius of the marble, age
    turned: uniform(0),
    strain: uniform(0), // how far the cracks have run before the stroke
    seen: uniform(below.texture),
    struck: uniform(new T.Vector2(...hit)),
  };
  const material = shader(
    { wide: shared.wide, ...own },
    /* glsl */ `
    uniform vec2 wide,struck;
    uniform vec4 box,shot;
    uniform float turned;
    attribute vec3 piece;
    attribute vec2 rim,crack;
    attribute float layer;
    varying vec2 uv_,edge,from_,crack_,own_,screen_;
    varying float glint,age_,gone,chip,back,far_;
    vec2 spun(vec2 p,float a){return mat2(cos(a),sin(a),-sin(a),cos(a))*p;}
    void main(){
      float age=shot.w,R=shot.z,h=piece.z;
      chip=step(1.5,rim.x);
      vec2 blow=spun(struck,turned),c=spun(piece.xy,turned),away=c-blow;
      // The piece stays until the crack has run round it.
      float go=max(0.,age-${held.toFixed(2)}-.09*length(away));
      away=length(away)>1e-3?normalize(away):vec2(0.,-1.);
      vec2 rel=(spun(position.xy,turned)-c)*R,p;
      vec2 first=shot.xy+spun(position.xy,turned)*R;
      float tip=go*(1.7+3.2*h),flat_=cos(tip);
      if(chip>.5){
        float way=6.283*fract(h*13.7);
        away=normalize(vec2(cos(way),sin(way))+away*.9);
        float fast=1.3+4.2*fract(h*5.3)*fract(h*5.3);
        // Drawn out along its flight, tumbling a little.
        vec2 q=position.xy*vec2(1.+min(1.,go*5.)*fast*.45,1.)*R;
        q=spun(q,sin(go*(5.+9.*h)+h*40.)*.5);
        p=shot.xy+c*R+away*fast*go+mat2(away,vec2(-away.y,away.x))*q+vec2(0.,-1.1*go*go);
        first=shot.xy+c*R;
      }else{
        // It turns about a line across its flight, so it narrows and opens along it.
        float along=dot(rel,away);
        rel+=away*along*(sign(flat_)*max(abs(flat_),.3)-1.);
        float spin_=go*(fract(h*7.3)-.5)*3.4,grow=1.+go*(.15+.9*fract(h*3.7));
        rel=spun(rel,spin_)*grow;
        float speed=1.+2.1*fract(h*5.1);
        p=shot.xy+c*R+away*speed*go*(1.+.6*go)+rel;
        // A slab of some thickness: its far face stands off as it tips.
        float way=6.283*fract(h*9.1)+go*(fract(h*11.3)-.5)*4.;
        p+=layer*vec2(cos(way),sin(way))*R*grow*.075*smoothstep(0.,.12,go)*(.45+.55*abs(sin(tip+h)));
      }
      uv_=(first/wide*.5+.5-box.xy)/box.zw;
      from_=first-(shot.xy+blow*R);
      far_=length(from_)/R;
      own_=position.xy;
      edge=vec2(rim.x,rim.y*R);
      crack_=crack;
      back=layer;
      glint=pow(abs(sin(tip+h*2.)),12.);
      age_=age;
      gone=go;
      gl_Position=vec4(p/wide,0.,1.);
      screen_=p/wide*.5+.5;
      // Chips are inside the glass until it opens.
      if((chip>.5||layer>.5)&&go<=0.) gl_Position=vec4(2.,2.,0.,1.);
    }`,
    /* glsl */ `
    uniform sampler2D picture,seen;
    uniform vec4 box;
    uniform float strain;
    varying vec2 uv_,edge,from_,crack_,own_,screen_;
    varying float glint,age_,gone,chip,back,far_;
    void main(){
      if(chip>.5){
        vec3 c=mix(vec3(.16,.24,.46),vec3(.85,.9,1.),glint*.8+.15*step(.5,fract(far_*37.)));
        gl_FragColor=vec4(c,.92);
        return;
      }
      float far=edge.y,open=smoothstep(0.,.08,gone),away=length(from_);
      // The bevel: an edge bends what is seen through it, and is lit from one side.
      float band=exp(-far/.012);
      vec2 in_=vec2(dFdx(far),dFdy(far));
      in_/=max(length(in_),1e-6);
      float side=dot(-in_,vec2(-.6,.8));
      if(back>.5){
        // The broken side of the slab: dark green-blue, with a bright lip.
        vec3 c=mix(vec3(.04,.09,.17),vec3(.24,.42,.62),max(0.,side))+vec3(.7,.82,1.)*exp(-far/.004)*(.25+.6*glint);
        gl_FragColor=vec4(c*.96,.96);
        return;
      }
      vec2 uv=uv_+in_*band*open*.045/max(box.zw*4.,vec2(.3));
      vec4 c=texture(picture,clamp(uv,0.,1.));
      bool before=age_<0.;
      if(before||any(lessThan(uv_,vec2(0.)))||any(greaterThan(uv_,vec2(1.)))) c=vec4(0.);
      // Cracks run out before anything moves, the long ones first,
      // brighter in some places than in others, with a shadow beside them.
      float grain=.5+.5*sin(own_.x*31.+sin(own_.y*23.)*2.)*sin(own_.y*27.+sin(own_.x*17.)*2.);
      float tip_=before?strain:1.4+age_*7.;
      float cracked=1.-smoothstep(tip_-.12,tip_,far_*crack_.y);
      float wide_=(.0011+.0044*crack_.x*grain)*(1.-.5*smoothstep(.2,1.3,far_))*(.55+.45*min(1.4,tip_));
      float seen_=cracked*step(.01,crack_.x)*(1.-.6*smoothstep(.2,1.,age_));
      float line=exp(-far/wide_)*seen_*crack_.x*(.55+.9*grain*grain);
      float shade_=exp(-pow((far-3.5*wide_)/(2.*wide_),2.))*seen_;
      c.rgb*=1.-.55*shade_*(1.-open*.5);
      // What shines in them is the world that waits behind.
      vec3 through=texture(seen,screen_).rgb;
      through=through*2.2+.35*through/max(max(through.r,max(through.g,through.b)),.05);
      vec3 bright=(vec3(.4,.47,.56)+through)*line*.95;
      bright+=vec3(.5,.66,1.)*band*open*(.1+.45*max(0.,side));
      bright+=vec3(.55,.62,.85)*glint*.2*open*(1.-edge.x*.6);
      // The place where it began: crushed, and lit from inside.
      float star=exp(-away*away*500.)*(.4+.6*grain);
      bright+=(vec3(.6,.62,.7)+through)*(.7*exp(-away*away*2200.)+.5*star)*min(1.,tip_)*(before?1.:exp(-5.*age_));
      if(before){
        gl_FragColor=vec4(bright,.55*shade_);
        return;
      }
      c.rgb*=1.-open*band*.45*max(0.,-side);
      gl_FragColor=vec4(c.rgb*(1.-.08*open)+bright*max(c.a,.35),c.a);
    }`,
    {
      depthWrite: false,
      depthTest: false,
      transparent: true,
      side: T.DoubleSide,
      forceSinglePass: true,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
    },
  );
  const mesh = noCull(fracture(rng, hit), material, 100);
  mesh.visible = false;
  w.scene.add(mesh);

  const plane = new T.PlaneGeometry(2, 2);
  const flat = 'varying vec2 xy;void main(){xy=position.xy;gl_Position=vec4(position.xy,0.,1.);}';
  // The dark world round the closed marble, under everything.
  const behind = noCull(
    plane,
    shader(
      {
        clock: w.uniforms.clock,
        wide: shared.wide,
        aim: shared.aim,
        marble: shared.marble,
        pixel: shared.pixel,
        seen: uniform(below.texture),
      },
      flat,
      /* glsl */ `
      uniform sampler2D seen;
      uniform vec2 wide,aim,marble;
      uniform float pixel,clock;
      varying vec2 xy;
      ${meltGLSL}
      void main(){
        vec2 z=xy*wide-aim;
        float out_=smoothstep(-1.5*pixel,0.,length(z)-marbleAt(marble,atan(z.y,z.x),clock));
        gl_FragColor=vec4(texture(seen,xy*.5+.5).rgb*${dim},out_);
      }`,
      { depthWrite: false, depthTest: false, transparent: true },
    ),
    -1,
  );
  // After the stroke the same world is drawn in full, and this holds it dark
  // until the light arrives.
  const light = { from: uniform(new T.Vector2()), since: uniform(0) };
  const shade = noCull(
    plane,
    shader(
      { wide: shared.wide, ...light },
      flat,
      /* glsl */ `
      uniform vec2 wide,from;
      uniform float since;
      varying vec2 xy;
      void main(){
        float front=since*${reach.toFixed(1)},d=length(xy*wide-from);
        float lit=1.-smoothstep(front-1.3,front,d);
        gl_FragColor=vec4(vec3(mix(${dim},1.,lit)),1.);
      }`,
      {
        depthWrite: false,
        depthTest: false,
        transparent: true,
        blending: T.CustomBlending,
        blendSrc: T.ZeroFactor,
        blendDst: T.SrcColorFactor,
      },
    ),
    50,
  );
  behind.visible = shade.visible = false;
  w.scene.add(behind, shade);

  const touch = new Contact(models, seed);
  const give = [0, 0, 0],
    color = new T.Color();
  let answer,
    count = 0,
    grown = 0,
    wanted = null,
    round = null;
  // Draw the scene into a target of its own, without its background.
  const picture = (renderer, target) => {
    const saved = renderer.getRenderTarget(),
      { autoClear } = renderer,
      { background } = w.scene,
      alpha = renderer.getClearAlpha();
    renderer.getClearColor(color);
    try {
      w.scene.background = null;
      renderer.autoClear = true;
      renderer.setClearColor(0x000000, 0);
      renderer.setRenderTarget(target);
      renderer.render(w.scene, w.camera);
    } finally {
      w.scene.background = background;
      renderer.setClearColor(color, alpha);
      renderer.autoClear = autoClear;
      renderer.setRenderTarget(saved);
    }
  };
  const before = w.prepass;
  w.prepass = (renderer, width, height) => {
    before?.(renderer, width, height);
    const seen = behind.visible,
      cracked = mesh.visible;
    behind.visible = mesh.visible = false;
    if (wanted) {
      const { x: aimX, y: aimY, z: radius } = own.shot.value;
      const { x: wideX, y: wideY } = shared.wide.value;
      // Only as much of the screen as the marble covers.
      const x0 = Math.max(0, Math.floor((((aimX - radius) / wideX) * 0.5 + 0.5) * width) - 2),
        y0 = Math.max(0, Math.floor((((aimY - radius) / wideY) * 0.5 + 0.5) * height) - 2),
        x1 = Math.min(width, Math.ceil((((aimX + radius) / wideX) * 0.5 + 0.5) * width) + 2),
        y1 = Math.min(height, Math.ceil((((aimY + radius) / wideY) * 0.5 + 0.5) * height) + 2);
      own.box.value.set(x0 / width, y0 / height, (x1 - x0) / width, (y1 - y0) / height);
      taken.setSize(x1 - x0, y1 - y0);
      taken.viewport.set(-x0, -y0, width, height);
      taken.screen = height;
      picture(renderer, taken);
      wanted.shot = true;
      wanted = null;
    }
    if (seen && round) {
      const wide = Math.ceil(width / 2),
        tall = Math.ceil(height / 2);
      if (below.width !== wide || below.height !== tall) below.setSize(wide, tall);
      below.screen = tall;
      round.there();
      picture(renderer, below);
      round.here();
    }
    behind.visible = seen;
    mesh.visible = cracked;
  };
  const { dispose } = w;
  w.dispose = () => {
    taken.dispose();
    below.dispose();
    touch.dispose();
    for (const m of [mesh, behind, shade]) m.material.dispose();
    mesh.geometry.dispose();
    plane.dispose();
    dispose?.call(w);
  };
  return {
    // How to lay out the world behind for its picture, and how to come back.
    round(there, here) {
      round = { there, here };
    },
    // Whether the world behind is to be seen round the marble.
    behind(on) {
      behind.visible = on;
    },
    // Before the pieces can be shown, the marble's picture has to be taken.
    take(burst, aim, radius) {
      own.shot.value.set(aim.x, aim.y, radius, 0);
      wanted = burst;
    },
    // It cooled too fast. In the last second before it gives way, until seconds from now,
    // cracks run out from the world inside it, by fits. strength 0: there are none.
    strain(until, strength, aim, radius) {
      grown = strength > 0.001 ? strength * creep.reduce((sum, [from, by]) => sum + by * smooth(from, from - 0.16, until), 0) : 0;
      if (grown > 0) {
        own.shot.value.set(aim.x, aim.y, radius, -1);
        own.turned.value = 2.39996 * count;
      }
      own.strain.value = grown;
    },
    // The stroke: the pieces go, and what is behind gives way.
    strike() {
      answer = touch.knock(
        'glass' + count,
        { vn: 1.2, vt: 0.6, tilt: 0.2, spin: 0.6, size: 1, slow: 1.8 },
        answer,
      );
      own.turned.value = 2.39996 * count++;
      touch.mark([0, 0, 0], 0.32, 1, answer);
    },
    step: (t, calm) => touch.step(t, calm),
    // How far the world behind has given way, at time t.
    give(t) {
      touch.touched(0, 0, 0, t, give);
      return give[0];
    },
    show(age) {
      mesh.visible = age === null ? grown > 0 : age < 2.4;
      shade.visible = age !== null && age < 2.2;
      if (age === null) return;
      own.shot.value.w = age;
      light.since.value = age;
      const { x, y, z } = own.shot.value,
        a = own.turned.value,
        [hx, hy] = hit;
      light.from.value.set(
        x + z * (hx * Math.cos(a) - hy * Math.sin(a)),
        y + z * (hx * Math.sin(a) + hy * Math.cos(a)),
      );
    },
  };
}
