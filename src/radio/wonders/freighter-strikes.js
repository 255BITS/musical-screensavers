import * as T from 'three';
import { noCull, uniform } from '../../world.js';
import { Contact, unseen } from '../contact.js';
import { smooth } from '../../random.js';
import { lightGLSL } from './freighter-glsl.js';

// Now and then a small stone does not get out of the way. It comes in from outside the
// picture, strikes the hull where it is seen against the sky, breaks chips and sparks
// off it, and springs back; the ship shudders. How it jolts and rolls, and how the ship
// gives way, is the recorded knock (contact.js). Where it comes from, its drift
// afterwards (there is no weight out here), the chips and the sparks are written by hand.
const flight = 4; // seconds from outside the picture to the hull
// Voyage seconds at which a stone lands, while the ship is among them.
const moments = [9.5, 13.5, 17, 73.5, 78];
const spread = 2; // stones that can be about at once
const bits = 26, // chips of rock off one blow
  lines = 40; // and sparks

// `lens` says where on the screen a place of the ship will be seen, later in the voyage.
export function* strikes(w, models, seed, hull, rock, lens) {
  const u = w.uniforms,
    { rng } = w;
  const touch = new Contact(models, seed);
  // Places on the hull that can be reached in a straight line, from ahead and outside,
  // and left again without going through any of the ship.
  const solid = new T.Mesh(hull, new T.MeshBasicMaterial({ side: T.DoubleSide })),
    ray = new T.Raycaster(),
    spots = [];
  const clear = (from, way, long) => {
    ray.set(from, way);
    ray.far = long;
    return !ray.intersectObject(solid).length;
  };
  for (let i = 0; i < 48 && spots.length < 20; i++) {
    const x = -4 + 9 * rng(),
      // All round the ship, so that one of them is always seen from the side.
      a = 2.39996 * i + 0.4 * (rng() - 0.5);
    const out = new T.Vector3(0, Math.sin(a), Math.cos(a));
    ray.set(new T.Vector3(x, 0, 0).addScaledVector(out, 9), out.clone().negate());
    ray.far = 9;
    const [met] = ray.intersectObject(solid);
    if (met) {
      const size = 0.5 + 0.2 * rng(),
        at = met.point.clone().addScaledVector(out, 0.8 * size);
      // Nearly straight in, and sharply back.
      const speed = new T.Vector3(-1.5, 0, 0).addScaledVector(out, -6),
        start = at.clone().addScaledVector(speed, -flight),
        away = new T.Vector3(-2.5, 0, 0).addScaledVector(out, 4);
      if (
        clear(start, speed.clone().normalize(), speed.length() * flight - 0.6 * size) &&
        clear(at, away.clone().normalize(), 30)
      )
        spots.push({ hit: met.point.clone(), at, out, size, speed, start, away });
    }
    yield;
  }
  solid.material.dispose();

  // The stone, and the chips off it, are one rock.
  const look = {
    uniforms: u,
    side: T.DoubleSide,
    vertexShader: /* glsl */ `
      #ifdef CHIPS
      uniform mat4 ship;
      uniform vec4 strikeAt[${spread}];
      uniform vec3 strikeOut[${spread}],strikeEye[${spread}];
      float h1(float n){return fract(sin(n*91.7)*4375.85);}
      #endif
      varying vec3 nn,at,skin;
      void main(){
      #ifdef CHIPS
        // A few solid chips: they fly straight, turning, and do not stop.
        int k=gl_InstanceID/${bits};
        float n=float(gl_InstanceID),age=strikeAt[k].w,a=6.283*h1(n),r=h1(n+.3),turn_=age*(3.+9.*h1(n+.7));
        vec3 out_=strikeOut[k],side=normalize(cross(out_,strikeEye[k])),over=cross(out_,side);
        vec3 way=out_*(.35+r)+(side*cos(a)+over*sin(a)*.35)*(.4+h1(n+.5))+vec3(-.6,0.,0.);
        way-=max(0.,dot(way,strikeEye[k]))*strikeEye[k];
        mat2 m=mat2(cos(turn_),sin(turn_),-sin(turn_),cos(turn_));
        vec3 q=position*vec3(1.,.6,.8),q_=normal;
        q.xy=m*q.xy;q.yz=m*q.yz;q_.xy=m*q_.xy;q_.yz=m*q_.yz;
        float big=.03+.1*h1(n+.9)*h1(n+1.3);
        vec4 p=ship*vec4(strikeAt[k].xyz+way*age*(2.+3.5*h1(n+.1))+q*big,1.);
        at=p.xyz;nn=mat3(ship)*q_;skin=position*3.+n;
        gl_Position=age>0.?projectionMatrix*viewMatrix*p:vec4(0.,0.,9.,1.);
      #else
        vec4 p=modelMatrix*vec4(position,1.);
        at=p.xyz;nn=mat3(modelMatrix)*normal;skin=position*1.7;
        gl_Position=projectionMatrix*viewMatrix*p;
      #endif
      }`,
    fragmentShader: /* glsl */ `
      ${lightGLSL}
      uniform vec4 strikeAt[${spread}];
      varying vec3 nn,at,skin;
      float n3(vec3 p){return .5+.25*(sin(p.x*5.3+sin(p.y*4.1))+sin(p.y*6.7+p.z*3.9));}
      void main(){
        vec3 n=normalize(nn),v=normalize(cameraPosition-at);
        vec3 c=vec3(.36,.33,.3)*(.6+.8*n3(skin*2.)*n3(skin.zxy*5.));
        vec3 sum=c*sunLight*2.*smoothstep(0.,.7,dot(n,sun))+c*giantLight*(.5+.5*dot(n,giantWay));
        sum+=c*vec3(1.,.72,.45)*max(0.,dot(n,-normalize(at)))*1.2;
        // The blow leaves it warm.
        for(int i=0;i<${spread};i++){
          vec3 hit=(ship*vec4(strikeAt[i].xyz,1.)).xyz-at;
          float age=strikeAt[i].w;
          if(age>0.) sum+=vec3(1.,.55,.2)*c*14.*smoothstep(0.,.15,age)*exp(-2.2*age)*clamp(dot(n,normalize(hit))+.4,0.,1.)/(1.+dot(hit,hit));
        }
        sum+=c*(sunLight*1.6+giantLight+.12)*(.25+pow(1.-abs(dot(n,v)),2.));
        gl_FragColor=vec4(sum,1.);
      }`,
  };
  const material = new T.ShaderMaterial(look);
  u.strikeEye = uniform(Array.from({ length: spread }, () => new T.Vector3(0, 0, 1)));
  u.strikeAt = uniform(Array.from({ length: spread }, () => new T.Vector4()));
  u.strikeOut = uniform(Array.from({ length: spread }, () => new T.Vector3(0, 1, 0)));
  const stones = Array.from({ length: spread }, () => {
    const mesh = noCull(rock, material, 2);
    mesh.visible = false;
    w.scene.add(mesh);
    return {
      mesh,
      spot: null,
      hit: 0,
      struck: true,
      answer: null,
      at: new T.Vector3(),
      first: new T.Quaternion(),
    };
  });
  // Chips of rock, lit like the stone that broke them off.
  const lump = new T.IcosahedronGeometry(1, 0),
    crumbs = new T.InstancedBufferGeometry();
  crumbs.setAttribute('position', lump.attributes.position);
  crumbs.setAttribute('normal', lump.attributes.normal);
  crumbs.instanceCount = spread * bits;
  const broken = new T.ShaderMaterial({ ...look, defines: { CHIPS: '' } });
  w.scene.add(noCull(crumbs, broken, 2));
  // Short bright sparks, drawn out along their flight, that burn down to nothing; and
  // first of them the hot spot where the stone struck.
  const card = new T.PlaneGeometry(2, 2),
    fire = new T.InstancedBufferGeometry();
  fire.index = card.index;
  fire.setAttribute('position', card.attributes.position);
  fire.instanceCount = spread * lines;
  const glow = new T.ShaderMaterial({
    uniforms: u,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: /* glsl */ `
      uniform mat4 ship;
      uniform vec4 strikeAt[${spread}];
      uniform vec3 strikeOut[${spread}],strikeEye[${spread}];
      varying vec2 st;
      varying float hot;
      float h1(float n){return fract(sin(n*57.3)*4375.85);}
      float sat_(float x){return clamp(x,0.,1.);}
      void main(){
        int k=gl_InstanceID/${lines},j=gl_InstanceID-k*${lines};
        float n=float(gl_InstanceID)+.5,age=strikeAt[k].w,a=6.283*h1(n),long_=.14+.45*h1(n+.2);
        vec3 out_=strikeOut[k],side=normalize(cross(out_,strikeEye[k])),over=cross(out_,side);
        vec3 way=normalize(out_*(.3+h1(n+.4))+side*cos(a)+over*sin(a)*.5+vec3(-.5,0.,0.));
        float speed=4.+9.*h1(n+.6),life=sat_(1.-age/long_);
        vec4 head=viewMatrix*ship*vec4(strikeAt[k].xyz+way*speed*age,1.);
        vec3 along=mat3(viewMatrix)*mat3(ship)*way;
        vec2 d=normalize(along.xy+1e-4),across=vec2(-d.y,d.x);
        st=position.xy;
        float length_=min(speed*age,speed*.06)*life,width=.022*life;
        head.xy+=d*(st.x-1.)*.5*length_+across*st.y*width;
        hot=1.;
        if(j==0){
          head=viewMatrix*ship*vec4(strikeAt[k].xyz+out_*.15,1.);
          head.xy+=st*.75;
          // The white hot point is over almost at once.
          hot=-sat_(age/.04)*exp(-16.*age);
        }
        gl_Position=age>0.&&(j==0||life>0.)?projectionMatrix*head:vec4(0.,0.,9.,1.);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 st;
      varying float hot;
      void main(){
        float shape=hot>0.?(1.-st.y*st.y)*smoothstep(-1.,.6,st.x):-hot*exp(-6.*dot(st,st))*max(0.,1.-dot(st,st));
        gl_FragColor=vec4(vec3(1.,.66,.3)*2.4*shape,1.);
      }`,
  });
  w.scene.add(noCull(fire, glow, 6));

  const o = new Float64Array(6),
    push = [0, 0, 0],
    upright = new T.Vector3(0, 1, 0),
    way = new T.Vector3(),
    table = new T.Quaternion(),
    back = new T.Quaternion(),
    pose = new T.Quaternion(),
    spin = new T.Quaternion(),
    axis = new T.Vector3(),
    jolt = new T.Vector3(),
    lever = new T.Vector3();
  let clock = 0,
    lap = 0,
    next = 0,
    count = 0,
    struckAt = -9,
    shudder = new T.Vector3(0, 1, 0);
  return {
    // `voyage` is the clock of the voyage, t the seconds of the scene.
    step(t, voyage, calm) {
      touch.step(t, calm);
      const now = voyage % 90;
      if (now < clock) lap++;
      // The next moment that is still far enough off for a stone to come to it.
      if (next >= moments.length && lap * moments.length < count) next = 0;
      if (now < clock) next = 0;
      clock = now;
      if (next >= moments.length || now < moments[next] - flight) return;
      const late = now > moments[next] - flight + 0.5;
      next++;
      if (late || !spots.length) return;
      // A free stone, and a place whose way in starts outside the picture: the side we
      // look at first.
      const stone = stones.find((s) => !s.spot);
      if (!stone) return;
      const eye = w.camera.position;
      let best = null,
        most = -Infinity;
      for (const spot of spots) {
        jolt.copy(spot.start).applyMatrix4(u.ship.value);
        if (!unseen(w.camera, jolt, spot.size)) continue;
        // Seen from the side, the hit stands against the sky; never on the face
        // turned to the lens. And the place has to be in the picture.
        const toward = jolt.copy(eye).sub(spot.hit).normalize().dot(spot.out),
          aim = lens(voyage + flight, spot.hit, jolt),
          // Well inside the picture, never at its very edge.
          outside = Math.max(0, Math.abs(aim.x) - 0.6) + Math.max(0, Math.abs(aim.y) - 0.28);
        if (toward > 0.45 || toward < -0.6) continue;
        const facing = -Math.abs(toward - 0.05) - 8 * outside + 0.2 * rng();
        if (facing > most) {
          most = facing;
          best = spot;
        }
      }
      if (!best) return;
      stone.spot = best;
      stone.hit = t + flight;
      stone.struck = false;
      stone.answer = touch.knock(
        'stone' + count++,
        { vn: 0.9, vt: 1.1, tilt: 0.25, spin: 1.1, size: best.size, slow: 1.7 },
        stone.answer,
      );
    },
    // Where the stones are. Call after the ship has been placed.
    show(t) {
      for (let i = 0; i < spread; i++) {
        const stone = stones[i],
          { spot, mesh } = stone,
          mark = u.strikeAt.value[i];
        if (!spot) {
          mark.w = 0;
          continue;
        }
        const age = t - stone.hit,
          e = stone.answer;
        e.at(Math.max(0, age), o);
        // The hull is its table: up is away from the ship, and it was coming aft.
        table.setFromUnitVectors(upright, spot.out);
        back.copy(table).invert();
        way.set(-1, 0, 0).applyQuaternion(back).setY(0).normalize();
        e.turn(o, way, pose);
        pose.premultiply(table);
        axis.set(spot.out.z, 0.6, -spot.out.y).normalize();
        pose.premultiply(spin.setFromAxisAngle(axis, age < 0 ? 1.9 * age : 2.6 * age));
        if (age < 0) stone.at.copy(spot.at).addScaledVector(spot.speed, age);
        else {
          way.applyQuaternion(table);
          stone.at
            .copy(spot.at)
            .addScaledVector(spot.away, age)
            .addScaledVector(spot.out, o[2])
            .addScaledVector(way, o[0]);
        }
        mesh.position.copy(stone.at).applyMatrix4(u.ship.value);
        mesh.quaternion.copy(pose);
        mesh.scale.setScalar(spot.size);
        mesh.visible = true;
        if (age >= 0 && !stone.struck) {
          stone.struck = true;
          shudder.copy(spot.out);
          lever.copy(spot.hit);
          touch.mark([0, 0, 0], 0.13, 7, e, 60);
          struckAt = stone.hit;
          // Which way the lens lies, from the ship, so that nothing flies into it.
          u.strikeEye.value[i]
            .copy(w.camera.position)
            .sub(mesh.position)
            .applyQuaternion(back.setFromRotationMatrix(u.ship.value).invert())
            .normalize();
        }
        mark.set(spot.hit.x, spot.hit.y, spot.hit.z, age < 0 || age > 7 ? 0 : age);
        u.strikeOut.value[i].copy(spot.out);
        // It is let go once it is out of the picture, and the chips are long gone.
        if (age > 7 && unseen(w.camera, mesh.position, spot.size)) {
          stone.spot = null;
          mesh.visible = false;
          mark.w = 0;
        }
      }
    },
    // How far the ship is knocked out of its place, and turned.
    shake(t, out, angles) {
      touch.touched(0, 0, 0, t, push);
      // The recording starts at full speed; a ship this heavy takes a moment.
      push[0] *= smooth(0, 0.15, t - struckAt);
      // Struck off its middle, she pitches, yaws and rolls as she gives way.
      angles.x += 0.2 * push[0] * shudder.z;
      angles.y += 0.03 * push[0] * lever.x * shudder.z;
      angles.z -= 0.045 * push[0] * lever.x * shudder.y;
      return out.copy(shudder).multiplyScalar(push[0]);
    },
    // The engines and the work lights falter with the blow, and take hold again.
    falter(t) {
      const age = t - struckAt;
      return smooth(0, 0.16, age) * smooth(1.3, 0.35, age);
    },
    dispose() {
      touch.dispose();
      for (const one of [material, broken, glow, crumbs, fire, lump, card, rock]) one.dispose();
    },
  };
}
