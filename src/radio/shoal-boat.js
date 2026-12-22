import * as T from 'three';
import { shader, noCull } from '../world.js';
import { mix } from '../random.js';
import { sheet, stageGLSL } from './stage.js';
import { litGLSL, seaGLSL } from './shoal-water.js';
import { put, solid } from './shoal-solids.js';
import { fisherman } from './shoal-man.js';

const { sin, cos, PI, abs, max } = Math;
const navy = 0x1c2c46;

// The hull, from the stern (u = 0) to the stem, and across it.
const gunwale = (u) => 0.5 + 0.5 * max(0, u - 0.35) ** 2 * 1.9 + 0.1 * (1 - u) ** 3,
  keel = (u) => -0.42 + 0.95 * max(0, (u - 0.62) / 0.38) ** 2.6 + 0.16 * (1 - u) ** 4,
  beam = (u) => (u > 0.42 ? 0.8 * (1 - ((u - 0.42) / 0.585) ** 2.7) : 0.8 - 0.24 * ((0.42 - u) / 0.42) ** 2);
function hull(shrink) {
  const across = 22,
    along = 48,
    rows = [];
  for (let i = 0; i <= along; i++)
    for (let j = 0; j <= across; j++) {
      const u = i / along,
        a = (PI * j) / across;
      const c = cos(a),
        s = sin(a) ** 0.72;
      rows.push(
        mix(-2.45, 2.55, u) + 0.28 * max(0, u - 0.7) * (1 - s),
        gunwale(u) - (gunwale(u) - keel(u) - shrink) * s,
        max(0.012, beam(u) - shrink) * Math.sign(c) * abs(c) ** 0.8,
      );
    }
  const index = [];
  for (let i = 0; i < along; i++)
    for (let j = 0; j < across; j++) {
      const k = i * (across + 1) + j;
      index.push(k, k + 1, k + across + 1, k + 1, k + across + 2, k + across + 1);
    }
  // The flat stern.
  for (let j = 1; j < across; j++) index.push(0, j, j + 1);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(rows, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
function rail(side) {
  const points = Array.from({ length: 21 }, (_, i) => {
    const u = i / 20;
    return new T.Vector3(
      mix(-2.45, 2.55, u) + 0.28 * max(0, u - 0.7),
      gunwale(u) + 0.01,
      side * max(0.01, beam(u)),
    );
  });
  return new T.TubeGeometry(new T.CatmullRomCurve3(points), 60, 0.045, 7);
}

const code = `varying vec3 nrm,at,loc;varying vec4 tone_;`;
export function boat(w) {
  const root = new T.Group(),
    tilt = new T.Group();
  root.add(tilt);
  w.scene.add(root);
  w.uniforms.lampAt = { value: new T.Vector3() };
  const material = shader(
    w.uniforms,
    /* glsl */ `
    attribute vec4 tint;
    ${code}
    void main(){
      loc=position;tone_=tint;
      vec4 q=modelMatrix*vec4(position,1.);
      at=q.xyz;
      nrm=transpose(inverse(mat3(modelMatrix)))*normal;
      gl_Position=projectionMatrix*viewMatrix*q;
    }`,
    /* glsl */ `
    ${stageGLSL}
    ${seaGLSL}
    ${litGLSL}
    ${code}
    uniform vec3 lampAt;
    void main(){
      vec3 n=normalize(nrm),skin=tone_.rgb;
      if(dot(n,cameraPosition-at)<0.)n=-n;
      int kind=int(tone_.a+.5);
      float gloss=.12;
      if(kind==1){
        // Clinker planks: white, a blue band under the rail, red below the water.
        float sheer=loc.y-(.5+.95*sq(max(0.,(loc.x+2.45)/5.-.35)));
        float plank=fract(sheer*6.6);
        skin=vec3(.86,.84,.77);
        skin=mix(skin,vec3(.03,.2,.42),smoothstep(-.17,-.155,sheer));
        skin=mix(vec3(.55,.05,.035),skin,smoothstep(-.012,.012,loc.y-.03));
        skin*=(.5+.5*smoothstep(0.,.13,plank))*(.93+.12*noise(loc.xy*vec2(3.,40.)));
        gloss=.25;
      }else if(kind==2)skin*=.72+.45*noise(loc.xz*vec2(3.,45.)+loc.y*30.);
      else if(kind==3){
        // Strands, darker where they part.
        float a=atan(loc.z,loc.x-.03),strand=noise(vec2(a*24.+2.*noise(loc.xy*9.),loc.y*9.));
        float next=noise(vec2(a*24.+.7+2.*noise(loc.xy*9.),loc.y*9.));
        skin*=.62+.55*strand+.1*noise(loc.zy*60.);
        n=normalize(n+.9*(strand-next)*vec3(-sin(a),0.,cos(a)));
        gloss=.04;
      }else if(kind==4){
        // Oiled cloth: soft creases that catch the light.
        vec3 q=loc*vec3(7.,5.,7.);
        float a=noise(q.xy+q.z)+.5*noise(q.zy*2.3+q.x*2.);
        float b=noise(q.xy+q.z+vec2(.16,.22))+.5*noise(q.zy*2.3+q.x*2.+vec2(.3,.4));
        n=normalize(n+.55*(a-b)*vec3(1.,1.2,.6));
        skin*=.84+.2*a;
        gloss=.55;
      }else if(kind==5){
        // A face that has seen weather: red on the nose and the cheeks.
        float red=exp(-140.*dot(loc-vec3(.27,-.035,0.),loc-vec3(.27,-.035,0.)));
        vec3 q=vec3(loc.xy,abs(loc.z))-vec3(.17,-.04,.13);
        red+=.8*exp(-110.*dot(q,q));
        skin=mix(skin,vec3(.72,.2,.13),.62*sat(red));
        skin*=.9+.16*noise(loc.xy*70.+loc.z*40.);
        gloss=.12;
      }else if(kind==6){
        float r=acos(clamp(normalize(loc).x,-1.,1.));
        float ray_=noise(vec2(atan(loc.z,loc.y)*9.,r*6.));
        vec3 blue=mix(vec3(.03,.16,.32),vec3(.2,.5,.68),smoothstep(.2,.5,r)*(.5+ray_));
        skin=mix(skin*vec3(.93,.91,.87),blue*smoothstep(.6,.5,r),smoothstep(.62,.58,r));
        skin=mix(skin,vec3(.004),smoothstep(.34,.3,r));
        gloss=.2;
      }else if(kind==7)skin*=.55+.8*pow(abs(sin(26.*atan(loc.z,loc.x)))*abs(sin(70.*loc.y+3.)),.5);
      vec3 c=lit(skin,n,at,gloss);
      // By night his lantern is on him, and a little of the moon.
      vec3 lamp=lampAt-at;
      c+=skin*night*(vec3(1.5,.75,.28)*sat(dot(n,normalize(lamp))*.6+.4)/(.6+dot(lamp,lamp))+(kind>2?vec3(.17,.15,.16):vec3(0.)));
      // The glint sits a little up and to the light in both eyes.
      if(kind==6)c=c*1.15+skin*mix(.2,.09,night)+.95*smoothstep(.17,.1,length(normalize(loc).yz-vec2(.3,.2)));
      gl_FragColor=vec4(c,1.);
    }`,
    { side: T.DoubleSide },
  );
  const add = (geometry, parent = tilt) => {
    const mesh = noCull(geometry, material);
    parent.add(mesh);
    return mesh;
  };
  const box = new T.BoxGeometry(1, 1, 1),
    tube = new T.CylinderGeometry(1, 1, 1, 12);
  const plank = 0xa8743e;
  add(
    solid([
      [hull(0), put(0, 0, 0), 0xffffff, 1],
      [hull(0.05), put(0, 0, 0), 0x9a6a38, 2],
      [rail(1), put(0, 0, 0), 0x7a4a22, 2],
      [rail(-1), put(0, 0, 0), 0x7a4a22, 2],
      [box, put(-0.55, 0.36, 0, 0.42, 0.06, 1.5), plank, 2],
      [box, put(1.0, 0.42, 0, 0.3, 0.06, 1.25), plank, 2],
      [box, put(-2.42, 0.34, 0, 0.07, 0.6, 1.0), plank, 2],
      // Oars, shipped along the rail.
      ...[1, -1].flatMap((side) => [
        [tube, put(-0.5, 0.62, 0.6 * side, 0.024, 2.9, 0.024, 0.06 * side, 0, PI / 2 - 0.02), 0xc08a4a, 2],
        [box, put(-1.95, 0.585, 0.66 * side, 0.62, 0.15, 0.025, 0.3 * side), 0xb3392a],
      ]),
      // A bucket for the catch, and a lantern on a post in the stern.
      [new T.CylinderGeometry(0.23, 0.17, 0.42, 18, 1, true), put(1.0, 0.66, 0.14), 0x6d8a99],
      [new T.TorusGeometry(0.23, 0.02, 6, 20), put(1.0, 0.87, 0.14, 1, 1, 1, PI / 2), 0xb9cdd6],
      [tube, put(-2.2, 1.0, 0, 0.03, 1.3, 0.03), 0x5a3a20, 2],
      [box, put(-2.2, 1.68, 0, 0.17, 0.03, 0.17), navy],
      [box, put(-2.2, 1.98, 0, 0.17, 0.03, 0.17), navy],
      [new T.ConeGeometry(0.12, 0.1, 8), put(-2.2, 2.04, 0), navy],
    ]),
  );
  const lampLight = noCull(
    new T.SphereGeometry(0.085, 14, 10),
    shader(
      w.uniforms,
      'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position*vec3(1.,1.4,1.),1.);}',
      'uniform float night;void main(){gl_FragColor=vec4(mix(vec3(.9,.6,.3),vec3(3.4,1.9,.7),night),1.);}',
    ),
  );
  lampLight.position.set(-2.2, 1.83, 0);
  tilt.add(lampLight);

  const man = fisherman(tilt, add);

  // Rod, line, hook and worm are one ribbon each.
  const u = w.uniforms;
  Object.assign(u, {
    rodFrom: { value: new T.Vector3() },
    rodTo: { value: new T.Vector3() },
    hookAt: { value: new T.Vector4() },
    rodHow: { value: new T.Vector4() }, // side it leans to, how bent, worm on the hook
  });
  sheet(
    w,
    4,
    4,
    40,
    /* glsl */ `
    float s=st.y,over=2.*st.x-1.,r=.012;
    vec3 a=rodFrom,b=rodTo,c,d;
    vec3 mid=mix(a,b,.6)+vec3(0.,.1+.75*rodHow.y,0.);
    #define ROD(k) mix(mix(a,mid,k),mix(mid,b,k),k)
    if(idx==0){c=ROD(s);d=ROD(s+.02)-c;r=mix(.036,.013,s);paint=mix(vec3(.3,.14,.05),vec3(.7,.45,.2),step(.93,fract(s*7.)));}
    else if(idx==1){
      vec3 h=hookAt.xyz+vec3(0.,.16,0.);
      c=mix(b,h,s);c.x+=.05*(1.-rodHow.y)*sin(pi*s)*sin(clock*.9);d=h-b;r=.0115;paint=vec3(.92,.95,.95);
    }else if(idx==2){
      float q=max(0.,s-.35)/.65*4.;
      c=hookAt.xyz+(s<.35?vec3(0.,.16-.46*s,0.):vec3(rodHow.x*.075*(1.-cos(q)),-.075*sin(q),0.));
      d=s<.35?vec3(0.,-1.,0.):vec3(rodHow.x*sin(q),-cos(q),0.);
      r=.019*(1.-.6*smoothstep(.85,1.,s));paint=vec3(.75,.8,.85);
    }else{
      c=hookAt.xyz+vec3(rodHow.x*(.1+.05*sin(s*6.+3.*clock)),-.09-.24*s*rodHow.z,.04*sin(5.*s-2.*clock));
      d=vec3(.3*cos(s*6.+3.*clock),-1.,0.);r=.034*rodHow.z*sqrt(max(0.,sin(pi*min(1.,s*.97+.02))));
      paint=mix(vec3(1.,.32,.3),vec3(.7,.14,.16),step(.6,fract(s*9.)));
    }
    vec3 wide=normalize(cross(d,cameraPosition-c));
    p=c+wide*over*r;
    nrm=normalize(wide*over+.7*normalize(cameraPosition-c));
  `,
    {
      code: 'uniform vec3 rodFrom,rodTo;uniform vec4 hookAt,rodHow;varying vec3 nrm;',
      fragmentCode: seaGLSL + litGLSL + 'varying vec3 nrm;',
      fragment: 'gl_FragColor=vec4(lit(paint,normalize(nrm),at,.3),1.);',
      order: 1,
    },
  );
  const { dispose } = w;
  w.dispose = () => {
    material.dispose();
    dispose?.call(w);
  };
  const tip = new T.Vector3(),
    crown = new T.Vector3();
  // hand: which way the picture runs. s: what the tale says about him.
  return {
    crown,
    pose(hand, x, y, lie, s, look, dt, t, beat) {
      root.scale.set(hand, 1, 1);
      root.position.set(x, y, 0);
      tilt.rotation.z = lie;
      root.updateMatrixWorld(true);
      man.pose(hand, lie, s, look, dt, t, beat);
      root.updateMatrixWorld(true);
      lampLight.getWorldPosition(u.lampAt.value);
      const { haul, bent } = s;
      man.lean.localToWorld(u.rodFrom.value.set(0.12, 0.29 + 0.1 * haul, 0.1));
      tilt.localToWorld(tip.set(2.65 - 0.5 * bent, 2.35 + 0.35 * haul - 0.55 * bent, 0.1));
      u.rodTo.value.copy(tip);
      u.rodHow.value.set(hand, bent, s.worm, 0);
      man.hat.localToWorld(crown.set(0, 0.24, 0));
    },
  };
}
