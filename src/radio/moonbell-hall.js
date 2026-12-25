import * as T from 'three';
import { batch, scatter } from './stage.js';
import { ringsGLSL, shapeGLSL } from './moonbell-gown.js';
import { great, guests, lamp, moon, veil } from './moonbell-cast.js';

// The room of the ball. Its floor is a pane of dark glass, inlaid with the
// canals of the jelly the room is in.
export function floor(w) {
  const plane = new T.PlaneGeometry(1, 1, 96, 12);
  const laid = batch(
    w,
    plane,
    1,
    /* glsl */ `
    guest(${great});
    float a=tau*st.x,r=10.1*st.y;
    p=abroad(vec3(r*cos(a),0.,r*sin(a)));
    p.y-=drop;
    paint=vec3(cos(a),sin(a),1.)*vec3(st.y,st.y,1.);
    alpha=mood.w;
  `,
    {
      code: shapeGLSL,
      order: -8,
      material: veil,
      fragmentCode: ringsGLSL + 'uniform vec4 hall[2],acts,glow;uniform float struck,laid;',
      fragment: /* glsl */ `
    float h=length(paint.xy),a=atan(paint.y,paint.x);
    vec3 v=normalize(cameraPosition-at);
    float wide_=fwidth(h)*9.;
    // Radial canals that fork twice on their way to the rim.
    float cell=16.*a/tau,fork=smoothstep(.36,.5,h);
    float d=abs(fract(cell)-.5);
    float reach=mix(d,abs(d-.25*fork),step(.36,h));
    float line=smoothstep(.035+wide_*.05,.0,reach*h)*smoothstep(.1,.2,h);
    float second=abs(fract(cell*4.+.5)-.5)/4.;
    line=max(line,.5*smoothstep(.02+wide_*.04,0.,second*h)*smoothstep(.6,.8,h));
    float rings=bell((h-.115)*160.)+bell((h-.6)*170.)*.5+bell((h-.965)*90.)+.5*bell((h-.94)*150.);
    float wave=bell(7.*(h-1.1*struck))*exp(-1.2*struck)*smoothstep(0.,.3,struck)*(1.-.5*acts.z);
    vec3 c=mix(dye[1],dye[0],.4)*(line*(.16+.1*acts.z+.4*wave)+rings*(.3+.12*acts.z+.45*wave));
    c+=dye[2]*dye[2]*loops(a,h*.75)*(.2+.3*wave+.25*(1.-.7*acts.z)*lightLevel.y+.12*acts.z+acts.y*(1.1-.6*acts.x));
    // The lamp in the polish.
    vec3 to=(glow.xyz-at)/max(hall[0].w,.01),half_=normalize(normalize(to)+v);
    vec3 up=normalize(cross(dFdx(at),dFdy(at))+vec3(0.,1e-12,0.));
    float gloss=pow(abs(dot(half_,up)),60.);
    c+=vec3(1.,.5,.18)*glow.w*(.34*gloss+.1/(1.+.05*dot(to,to)));
    float edge=1.-smoothstep(.93,1.,h);
    float facing=abs(dot(v,up));
    float run=1.-smoothstep(laid-.12,laid,h);
    c+=mix(dye[0],vec3(.8,1.,1.),.5)*bell((h-laid+.06)*22.)*(.35+.65*line)*(1.-smoothstep(1.,1.2,laid));
    gl_FragColor=vec4(c+vec3(.004,.01,.03),mix(.74,.5,facing)*edge*(1.-.8*acts.x))*alpha*run;
    gl_FragColor.rgb*=edge;
  `,
    },
  );
  // Under each skirt a shadow, and round it the light that comes through the silk.
  const pools = batch(
    w,
    new T.PlaneGeometry(2, 2, 1, 1),
    guests,
    /* glsl */ `
    guest(idx);
    vec2 e=position.xy*1.75;
    p=abroad(vec3(seat_.x+e.x,.012,seat_.z+e.y));
    paint=mix(tint(.6)*(kind>.5?.35:1.),vec3(.45,.8,.85)*(who<2?1.1:.35),.6*acts.z)*(1.+1.2*acts.z)*(who<2?1.5:1.);
    alpha=mood.w*gown*sway.w*smoothstep(1.2,0.,seat_.y)*within(seat_.xz);
    st=position.xy*1.75;
  `,
    {
      code: shapeGLSL,
      order: -7,
      material: veil,
      fragment: /* glsl */ `
    float r=length(st);
    float light=exp(-2.2*r*r)*smoothstep(1.75,1.2,r);
    gl_FragColor=vec4(paint*.2*light,.5*exp(-5.*r*r))*alpha;
  `,
    },
  );
  return [laid, pools];
}

export function lights(w) {
  // The halo of the lamp, and that of the moon.
  scatter(
    w,
    2,
    /* glsl */ `
    guest(idx==0?${lamp}:${moon});
    p=abroad(place(heart));
    float full=idx==0?0.:1.;
    size=seat_.w*breadth()*(idx==0?4.2:3.4);
    paint=mix(vec3(1.,.5,.18),vec3(1.,.62,.32),full);
    alpha=mood.w*mix(.2+.09*exp(-3.*struck),.34+.2*gown,full);
  `,
    {
      code: shapeGLSL,
      order: -51,
      fragment: `
    float r=length(st);
    gl_FragColor=vec4(paint,alpha*pow(max(0.,1.-r),2.4));
  `,
    },
  );
  // Beads of light run down the canals of her gown and of the great bell.
  const beads = 1000;
  scatter(
    w,
    2 * beads,
    /* glsl */ `
    float x=fract(id*.23428+swift*.037),a=tau*fract(id*.71309+.004*D.x);
    vec4 seeds=A;
    bool big=idx>=${beads};
    guest(big?${great}:0);
    x+=.496*partAt(2.,x,a/tau)*x*(1.-x);
    if(!big)x=mix(x,.3+.7*x,gown);
    p=abroad(place(robe(a,x)));
    size=(big?.055:.008+.008*seeds.y)*breadth();
    paint=mix(dye[2],mix(dye[1],vec3(1.),.4),.5+.45*seeds.w);
    alpha=falloff(x)*(.3+.6*lightBand(idx)+(big?.18:.44)*lightLevel.z)*mood.w;
    if(!big)alpha*=1.-.55*gown;
    // One that drifts past the lens would fill the picture for a frame.
    if(big)alpha*=smoothstep(1.5,4.,length(cameraPosition-p)/hall[0].w);
    if(big)alpha*=smoothstep(0.,.12,hall[1].w*1.12-abs(fract(a/tau-.25)-.5)*2.);
  `,
    { code: shapeGLSL, points: true, order: 5 },
  );
}
