import { backdrop, scatter } from './stage.js';

export function water(w, deep, violet = false) {
  backdrop(
    w,
    `
    vec3 sky(vec3 ray,vec2 xy){
      vec2 uv=ray.xy/max(.17,-ray.z);
      uv.x+=.36*cameraPosition.x/(1.+length(cameraPosition));
      float depth=max(.14,uv.y+.57);
      float ceiling=smoothstep(.15,.5,uv.y);
      vec2 q=vec2((uv.x-.49)/depth,1./depth);
      vec4 ripple=fieldAt(neuralA,field3,8,q*vec2(5.,3.)+.14*clock);
      // Refraction follows the long tail of a chord. Only the ceiling
      // and the moving shafts shear. The animal's pose stays independent.
      vec2 drift=.29*vec2(reverb.x+.38*wash.x,reverb.z-.57*wash.w);
      float lens=noise(vec2(q.x*14.+clock*.25,clock*.58)+drift);
      float shafts=.16+.96*lens*lens+.51*noise(vec2(91.*q.x,clock*.49)+drift.yx);
      float occlusion=exp(-2.63*length(uv-vec2(.41,.65)));
      float caustic=fbm((q+vec2(.034*clock,0.))*vec2(5.,14.)+.3*ripple.xy);
      vec3 color=vec3(.002,.005,.023)+vec3(.004,.061,.138)*depth*depth;
      vec3 light=vec3(.13,.65,.74)*shafts*occlusion*depth*
        (1.+ceiling*(3.8*caustic*caustic-.36)+.29*ripple.z);
      color+=vec3(.04,.012,.16)*bell(1.8*xy.y+1.23)*bell(xy.x+.46);
      light*=.94+.14*wash.z+.06*sin(3.3*q.x+swift);
      light*=1.-.4*manner.y;
      ${violet ? 'color=color.brg*.42+color*.72;light=light.rbg*.62+light*.32;' : ''}
      return (color+light)*${deep ? '.51' : '1.21'};
    }`
  );
  scatter(
    w,
    7460,
    `
    float k=fract(id*.0742+swift*.023+.051*C.y);
    p=vec3(21.*(fract(id*.85192)-.5),k*13.-6.5,-17.+21.*fract(id*.17361));
    p+=.89*A.xyz+.46*D.xyz+.58*E.xyz;
    // Neighbours ride the same pocket of water. A crest rises
    // from the deep, then curls sideways and sheds finer eddies.
    vec3 eddy=chordAt(k,.074*p.x+.026*p.z);
    p.xy+=falloff(k)*vec2(.34*eddy.y+.12*eddy.z*D.x,.31*eddy.x+.12*eddy.z*E.y);
    float closeUp=smoothstep(1.5,4.,p.z)*step(.86,fract(id*.7131));
    size=(.025+.06*pow(fract(id*.734),6.))*(1.+.48*F.z)+.12*closeUp;
    paint=mix(vec3(.26,.72,.98),dye[2],.4);
    alpha=falloff(k)*(.16+.18*D.z+.24*lightBand(idx))*smoothstep(-16.,0.,p.z);
    alpha*=mix(1.,.18,closeUp)*(.9+.41*lightLevel.z);
  `
  );
}

// Radial sphere coordinates with the seam to the back.
export const globe = `
vec3 orb(vec2 uv){
  float a=tau*uv.x-pi,b=pi*(uv.y-.5);
  return vec3(sin(a)*cos(b),sin(b),cos(a)*cos(b));
}
`;

export const normals = `
vec3 viewNormal(vec3 p){
  vec3 n=cross(dFdx(p),dFdy(p));
  n*=inversesqrt(max(1.e-23,dot(n,n)));
  return dot(n,cameraPosition-p)<0.?-n:n;
}
`;

// A sheet of pigment cells over a reflective layer. Tune the pigment with
// the chromatophore network and send traveling lights along the skin.
export const pigment = `
  vec3 n=viewNormal(at);
  vec3 view=normalize(cameraPosition-at);
  vec3 key=normalize(vec3(-.49,.78,.41));
  float rim=1.-sat(dot(n,view));
  float diffuse=sat(.38+.66*dot(key,n));
  float shine=pow(sat(dot(n,normalize(view+key))),36.);
  float sheen=pow(sat(dot(n,normalize(view+vec3(.86,.3,-.47)))),11.);
  float surge=bell(5.*sin(6.3*paint.x-1.46*swift+1.1*paint.z))*(.37+punch.y);
  vec2 q=paint.xy;
  float ink=noise(q*vec2(4.,7.)+.08*salt);
  vec2 cell=q*vec2(24.,29.)+1.22*ink+.42*sin(13.*q.yx+1.93*ink);
  cell.x+=.5*mod(floor(cell.y),2.);
  vec2 d=fract(cell)-.5;
  float k=hash21(floor(cell)+salt);
  d+=.23*(fract(k*vec2(42.36,98.2))-.5);
  float pigment=.097+.154*k+.072*sin(12.*paint.x-.98*swift)+.06*inflect.z;
  float radius=length(d);
  float spot=1.-smoothstep(pigment,pigment+.092,radius);
  float ring=bell(15.*(radius-pigment));
  float tiny=smoothstep(.64,.89,k)*(.33*spot+.77*ring);
  float tide=.5+.5*sin(9.4*q.y+1.62*sin(13.*q.x+ink)+ink*2.9-1.42*swift+inflect.x);
  float balance=sat(-.146+.45*ink+.27*paint.z+.25*wash.x+.35*tide);
  vec3 skin=mix(dye[0]*.61,dye[1],balance);
  skin*=.66+.6*ink-.53*spot+.16*ring;
  skin=mix(skin,vec3(.051,.084,.64),sat(.59-tide+.21*wash.y));
  vec3 lit=skin*(.11+diffuse*diffuse*1.06)+.25*skin*vec3(1.,.16,.23);
  lit+=dye[2]*(.48+.97*rim)*tiny*(.36+surge+.72*punch.z);
  lit+=dye[2]*pow(tide,12.)*(.052+.38*punch.w)*(.3+.92*rim);
  lit+=.36*shine*mix(vec3(1.),dye[2],.31)+.34*sheen*dye[1];
  lit+=rim*rim*(.13+1.19*sat(n.y+.27))*mix(vec3(.11,.41,.83),dye[2],.36);
  lit+=.061*vec3(.51,.18,.83)*(1.-diffuse);
  gl_FragColor=vec4(lit*alpha,1.);
`;

export const eye = (wavy = false, follow = false) => `
  float r=length(paint.xy);
  float t=atan(paint.y,paint.x);
  float spokes=.5+.5*sin(43.*t+3.4*sin(t*13.)+8.*r);
  vec3 color=mix(vec3(.19,.042,.006),vec3(1.48,.73,.125),sat(.4+paint.y+.41*spokes));
  float blink=1.-.91*pow(.5+.5*sin(.75*swift+.89*cos(swift*.65)),69.);
  vec2 q=paint.xy+vec2(.086*lens.x,.067*sin(swift*.9));
  ${follow ? 'q-=gaze.xy*vec2(.039,.065)*(.5+.5*gaze.w);' : ''}
  q.y+=${wavy ? '.167*cos(q.x*10.)' : '.069*cos(q.x*5.)'};
  float pupil=length(q/vec2(.6,(.162+.067*punch.x)*blink));
  float border=smoothstep(.71,.9,r);
  color=mix(color,vec3(.012,.002,.025),border);
  color=mix(vec3(.002,.001,.008),color,smoothstep(.91,1.05,pupil));
  color+=vec3(.51,.78,.96)*(.31*bell(11.*(r-.65))*sat(paint.y)+
    1.46*bell(8.4*length(paint.xy-vec2(-.28,.35))));
  gl_FragColor=vec4(color,1.);
`;
