// Old spruces on the shore. Each is a trunk with its own boughs: bent by the
// one wind that blows here, torn open on that side, heavy with snow, some of
// them long dead.
import { sheet } from './stage.js';
import { landGLSL } from './polar-land.js';

const trees = 22,
  boughs = 58;

const treeGLSL = /* glsl */ `
varying vec3 out_;
varying vec4 kin;
float tall,dead,load,lean_,own;
vec3 foot;
void tree(float n){
  float step_=2.1,x=step_*(floor(cameraPosition.x/step_)+n-${trees / 2}.);
  float h=hash21(vec2(x*1.7,salt)),h2=hash21(vec2(salt,x*1.7+4.)),h3=hash21(vec2(x*2.3+9.,salt));
  own=h*37.+h2*11.;
  float ok=step(.42,noise(vec2(x*.23,salt+3.))+.22*(h-.5));
  dead=step(.86,h3);
  load=smoothstep(.1,.9,fract(h3*7.+h2));
  tall=(.85+2.3*h*h2+.6*h)*ok*mix(1.,.82,dead);
  lean_=(.1+.22*h2*h2+.08*(h-.5))*mix(1.,.45,dead);
  vec2 q=vec2(x+1.7*h2,-2.55-1.1*h);
  foot=vec3(q.x,swell(q)-.06,q.y);
}
// Along the trunk: away from the wind, more the higher.
vec3 trunk(float k){
  float bent=lean_*k*k+.025*sin(own+5.*k)*k+.006*k*k*sin(1.1*swift+own);
  return foot+vec3(bent,k,.03*sin(own*2.+4.*k)*k)*tall;
}
`;
const light = /* glsl */ `
vec3 lit(vec3 base,vec3 n){
  vec3 c=base*(mix(vec3(.02,.03,.07),vec3(.07,.1,.2),.5+.5*n.y)+sheen.rgb*sheen.w*(.5*sat(n.y)+.5*sat(-n.z)+.1));
  vec3 l=brush.xyz-at;float d=dot(l,l);
  c+=base*aurora(.12)*brush.w*sat(.2+dot(n,normalize(l)))/(.5+1.6*d);
  l=great.xyz-at;d=dot(l,l);
  return c+base*aurora(.1)*great.w*sat(.3+dot(n,normalize(l)))*1.1/(1.+.05*d);
}
`;

export function spruces(w) {
  const material = { code: `${landGLSL}${treeGLSL}` };
  const fragmentCode = `${landGLSL} uniform vec4 great;varying vec3 out_;varying vec4 kin;${light}`;
  sheet(
    w,
    trees,
    6,
    9,
    /* glsl */ `
    tree(id);
    float k=st.y*mix(1.,.86,dead),a=st.x*tau;
    float r=tall*(.021*(1.-.86*st.y)+.012*exp(-9.*k));
    p=trunk(k)+vec3(cos(a),0.,sin(a))*r;
    // A dead top is broken off, not pointed.
    p.y+=dead*step(.99,st.y)*.05*tall*sin(a+own);
    out_=vec3(cos(a),.1,sin(a));
    kin=vec4(k,a,own,load);
    if(tall<=0.)p=vec3(0.,-60.,0.);
  `,
    {
      ...material,
      fragmentCode,
      fragment: /* glsl */ `
      vec3 n=normalize(out_);
      float rime=smoothstep(.45,.75,noise(vec2(kin.x*19.,kin.y*2.+kin.z))+.35*sat(-n.x));
      gl_FragColor=vec4(lit(mix(vec3(.03,.032,.045),vec3(.42,.5,.64),rime*.7),n),1.);
    `,
    },
  );
  sheet(
    w,
    trees * boughs,
    4,
    5,
    /* glsl */ `
    int n_=idx/${boughs},j=idx%${boughs};
    tree(float(n_));
    float h=hash21(vec2(float(j)*1.37,own)),h2=hash21(vec2(own,float(j)*2.11)),h3=hash21(vec2(float(j)*.73+own,3.));
    float k=.07+.92*pow((float(j)+h)/${boughs}.,.88),a=2.39996*float(j)+own+.7*h2;
    // Where the wind has been at it, and where a storm broke a piece out.
    float gone=1.-.5*max(0.,-cos(a))*(.4+.6*h2);
    gone*=mix(.3,1.,smoothstep(.22,.4,noise(vec2(k*5.5,own))));
    float s=st.y,x=2.*st.x-1.,ax=abs(x);
    float long_=tall*(.3*pow(1.-k,.8)+.035)*(.5+.75*h)*gone;
    float sag=.3+.95*load*(.5+.7*h3),wide=long_*(.34+.2*h2)*sqrt(s+.02)*(1.-.8*s*s);
    vec3 way=vec3(cos(a)+.22,0.,sin(a)),side=vec3(-sin(a),0.,cos(a));
    float reach=s*(1.-.2*sag*s),rise=.22*s-sag*s*s;
    if(dead>.5){
      // The same tree when it has died: the boughs still hang from it, grey and
      // full of old man's beard, and here and there one has come down.
      long_*=step(.16,h3)*(.55+.6*h);wide*=.62;
      reach=s*(1.-.16*s);rise=.12*s-(.55+.5*h2)*s*s;
      k*=.86;
      way.xz+=.25*s*vec2(sin(own+float(j)),cos(own+3.*float(j)));
    }
    p=trunk(k)+(way*reach+vec3(0.,rise,0.))*long_+side*x*wide;
    p.y-=pow(ax,1.4)*wide*(.75+.5*h3)*(1.+.9*dead);
    p.y+=.004*tall*s*sin(1.7*swift+own+h*9.);
    out_=normalize(side*x*1.1+vec3(0.,1.-.45*ax,0.)+way*.55*s);
    kin=vec4(s,x,dead,h*19.+h2);
    paint=vec3(load,h2,k);
    if(long_<=.002)p=vec3(0.,-60.,0.);
  `,
    {
      ...material,
      fragmentCode,
      fragment: /* glsl */ `
      float s=kin.x,x=abs(kin.y),twig=noise(vec2(s*7.+x*2.5,kin.w+sign(kin.y)*3.));
      // The needles hang out from under the snow in torn fringes.
      if(x>1.05-.75*twig*(.35+s)-kin.z*(.3*noise(vec2(kin.y*9.,kin.w+s*3.))+.25*s))discard;
      vec3 n=normalize(out_+.7*vec3(twig-.5,0.,noise(at.xy*19.)-.5));
      float cover=smoothstep(.95,.35,x+.75*(noise(at.xz*13.+kin.w)-.5)+.35*(1.-paint.x));
      cover*=smoothstep(0.,.2,s+.1*paint.y);
      vec3 needle=mix(vec3(.012,.024,.028),vec3(.045,.042,.05),kin.z)*(.6+.9*twig);
      vec3 base=mix(needle,vec3(.6,.68,.82),cover*mix(.9,.5,kin.z));
      gl_FragColor=vec4(lit(base*(.72+.28*s),n),1.);
    `,
    },
  );
}
