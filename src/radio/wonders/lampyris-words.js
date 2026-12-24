// The song title, said by fireflies. They leave the meadow, settle in the air
// and on the far growth where the letters are, and go on blinking there, each
// in its own time, while the others round them go dark to watch. Then they
// drift back.
import * as T from 'three';
import { uniform } from '../../world.js';
import { scatter } from '../stage.js';
import { inscribe, readable, wordsGLSL } from '../words.js';
import { across, deep } from './lampyris-swarm.js';

const flies = 1600;

// Where the words are on the screen, so that other lanterns keep out of them.
export const hushGLSL = /* glsl */ `
uniform vec4 wordsRect,wordsTake;
float wordsHush(vec3 p){
  if(wordsTake.z<=0.)return 1.;
  vec4 c=projectionMatrix*viewMatrix*vec4(p,1.);
  vec2 d=max(vec2(0.),abs(c.xy/max(c.w,.01)-wordsRect.xy)-wordsRect.zw);
  return 1.-.93*wordsTake.z*smoothstep(.14,.0,length(d*vec2(1.78,1.)));
}
`;

export function lampyrisWords(w, shot) {
  const u = w.uniforms;
  u.wordsFrom = uniform(new T.Vector4()); // the left end of the line in the world, and one em
  u.wordsRight = uniform(new T.Vector3(1, 0, 0));
  u.wordsUp = uniform(new T.Vector3(0, 1, 0));
  u.wordsRect = uniform(new T.Vector4(9, 9, 0, 0));
  const view = new T.PerspectiveCamera(),
    from = new T.Vector3(),
    to = new T.Vector3(),
    up = new T.Vector3(),
    spot = new T.Vector3(),
    edge = new T.Vector3();
  const words = inscribe(w, 'lampyris', {
    rows: 2,
    longest: 28,
    seen() {
      if (u.wordsTake.value.z <= 0 && !shot()) return 0;
      const { x, y, z, w: em } = u.wordsFrom.value,
        length = words.box.x * em;
      from.set(x, y, z);
      to.copy(u.wordsRight.value).multiplyScalar(length).add(from);
      up.copy(u.wordsUp.value).multiplyScalar(em);
      // While they are on their way the camera is still turning there.
      const take = u.wordsTake.value;
      return readable(take.z > 0 && take.x >= 1 && take.w > 2 ? w.camera : view, from, to, up);
    },
  });
  w.updates.push(() => {
    const take = u.wordsTake.value,
      now = take.z <= 0 && shot();
    if (now) {
      // The view the camera is on its way to.
      view.fov = now.fov;
      view.aspect = w.camera.aspect;
      view.position.fromArray(now.eye);
      view.lookAt(spot.fromArray(now.at));
      view.updateProjectionMatrix();
      view.updateMatrixWorld();
      const far = now.far,
        high = 2 * far * Math.tan((view.fov * Math.PI) / 360);
      const em = Math.min(0.056 * high, (0.46 * high * view.aspect) / Math.max(1, words.box.x));
      spot.set(now.x, now.y, 0.5).unproject(view).sub(view.position).normalize();
      spot.multiplyScalar(far).add(view.position);
      u.wordsRight.value.setFromMatrixColumn(view.matrixWorld, 0);
      u.wordsUp.value.setFromMatrixColumn(view.matrixWorld, 1);
      spot.addScaledVector(u.wordsRight.value, -0.5 * words.box.x * em);
      u.wordsFrom.value.set(spot.x, spot.y, spot.z, em);
    }
    if (take.z <= 0) return;
    const { x, y, z, w: em } = u.wordsFrom.value;
    spot
      .set(x, y, z)
      .addScaledVector(u.wordsRight.value, 0.5 * words.box.x * em)
      .addScaledVector(u.wordsUp.value, 0.3 * em);
    edge
      .copy(spot)
      .addScaledVector(u.wordsRight.value, (0.5 * words.box.x + 0.3) * em)
      .addScaledVector(u.wordsUp.value, 0.55 * words.box.y * em)
      .project(w.camera);
    spot.project(w.camera);
    u.wordsRect.value.set(spot.x, spot.y, Math.abs(edge.x - spot.x), Math.abs(edge.y - spot.y));
  });
  scatter(
    w,
    flies,
    /* glsl */ `
    // Few to a letter, so that each is seen to be one of them.
    float many=min(${flies}.,36.*wordsBox.w);
    if(wordsTake.z<=0.||float(idx)>=many){p=vec3(0.,-90.,0.);size=0.;alpha=0.;}
    else{
      vec4 home=wordsHome(int((float(idx)+.5)*2048./many));
      float r=hash21(vec2(id,2.7)),q=hash21(vec2(id,8.3)),h=hash21(vec2(id,4.1));
      float em=wordsFrom.w;
      // In the order of a pen they arrive, and leave.
      float come=smoothstep(0.,1.,sat(wordsTake.x*1.75-home.z*.55-.2*r));
      float go=smoothstep(0.,1.,sat(wordsTake.y*1.6-home.z*.35-.25*r));
      vec3 rest=wordsFrom.xyz+(wordsRight*home.x+wordsUp*home.y)*em;
      // Never quite still.
      rest+=(wordsRight*sin(1.7*swift+id)+wordsUp*cos(2.3*swift+id*1.3))*.02*em;
      // Some hang nearer and some farther, along the line of sight.
      float depth=hash21(vec2(id,5.5))-.5;
      rest=cameraPosition+(rest-cameraPosition)*(1.+depth*.12);
      vec3 field=rest+(wordsRight*(q-.5)*16.+wordsUp*(-1.-5.*h)+vec3(0.,0.,(r-.5)*5.))*em*(1.2+h);
      float off=max(1.-come,go);
      p=mix(rest,field,off);
      p+=(wordsRight*sin(off*7.+id)+wordsUp*cos(off*5.+id*.7))*.45*em*off*(1.-off)*4.;
      vec4 s=texelFetch(swarm,ivec2((idx*37)%${across},(idx*11)%${deep}),0);
      float own=pow(.5+.5*sin(swift*(1.5+2.2*q)+tau*r),5.);
      // A wave of flashing runs along the line, as it does through a meadow.
      float wave=max(flash(s.r),flash(home.x*.11-swift*.42+.04*q));
      paint=mix(dye[0],dye[1],.3+.7*own)*(.55+.9*own*own+2.1*wave+1.2*wordsCrest(home.x,1.))*(.7+.6*h);
      size=em*(.064+.07*h*h*h)*(1.+.3*own+.45*wave)*(1.+depth*.5);
      alpha=smoothstep(0.,.06,wordsTake.x*1.75-home.z*.55-.2*r)*(1.-smoothstep(.55,1.,go));
    }
  `,
    {
      order: 13,
      code:
        wordsGLSL +
        /* glsl */ `
      uniform highp sampler2D swarm;
      uniform vec4 wordsFrom;
      uniform vec3 wordsRight,wordsUp;
      float flash(float turn){turn=fract(turn);return smoothstep(0.,.07,turn)*exp(-6.2*max(0.,turn-.05))*smoothstep(1.,.8,turn);}
    `,
      fragment: /* glsl */ `
      float r2=dot(st,st);
      float k=exp(-r2*11.)*1.3+.05*exp(-r2*3.)-.003;
      gl_FragColor=vec4(paint,max(0.,k)*alpha*smoothstep(1.,.8,r2)*.8);
    `,
    },
  ).layers.enable(1);
}
