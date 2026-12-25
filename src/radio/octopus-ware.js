// Three old potteries and what two and a half thousand years on the sea floor
// did to them. The clay and the pictures on it share the same cracks, so both
// ask here: q is a place on the clay, across and up, in the units of the pot.
export const wareGLSL = /* glsl */ `
vec3 clayTone(int kind){return kind==0?vec3(.5,.37,.22):kind==1?vec3(.4,.145,.066):vec3(.014,.013,.015);}
vec3 slipTone(int kind){return kind==0?vec3(.05,.02,.012):kind==1?vec3(.012,.01,.011):vec3(.52,.44,.31);}
// What is left bare in the slip; on red clay it was gone over in white.
vec3 lineTone(int kind){return kind==1?vec3(.6,.47,.31):clayTone(kind);}
// A line that keeps its width on the clay and thins away with distance.
float hair(float f,float width,vec2 q){
  float px=max(fwidth(q.x)+fwidth(q.y),1e-5)*.6;
  float d=abs(f)/max(fwidth(f)/px,.55);
  return (1.-smoothstep(.5*width,.5*width+px,d))*min(1.,width/px);
}
// x: open cracks, y: the crust of the sea, z: how far the slip has flaked off.
vec3 ruin(vec2 q,float seed){
  float f=fbm(q*1.05+seed*3.1);
  float where_=smoothstep(.4,.62,noise(q*.8+seed+31.));
  float crack=hair(f-.47,.013,q)*where_;
  crack=max(crack,.7*hair(fbm(q*2.3+seed+17.)-.52,.008,q)*smoothstep(.45,.6,noise(q*1.3+seed+5.)));
  float crust=smoothstep(.5,.68,fbm(q*1.9+seed)+.34*smoothstep(.55,.0,q.y)+.1*smoothstep(1.9,2.4,q.y));
  // The sea has been kinder to the picture than to the rest.
  float face=(1.-smoothstep(.55,.95,abs(q.x)))*smoothstep(.2,.5,q.y)*(1.-smoothstep(1.7,1.95,q.y));
  crust*=1.-.8*face;
  float flake=smoothstep(.57,.63,.65*noise(q*4.3+seed+3.)+.35*noise(q*17.+seed)+.2*crack);
  return vec3(crack,crust,flake*(1.-.5*face));
}
// The octopus as a potter saw it who had been afraid of one: a hooded bag with
// ribs left bare in the slip, and a narrow eye. g: a place in the picture,
// edge: 0 in the middle of the body, 1 at its outline.
float bared(vec2 g,float edge){
  float w=fwidth(edge)+.01,v=fwidth(g.y)*9.+.02;
  float open=smoothstep(.8-w,.8,edge)*(1.-smoothstep(.87,.87+w,edge));
  // Ribs across the hood.
  float hood=smoothstep(1.12,1.2,g.y)*(1.-smoothstep(.7-w,.7,edge));
  float rib=abs(fract(g.y*4.6-.55*edge*edge)-.5)*2.;
  open=max(open,hood*(1.-smoothstep(.13,.13+v,rib))*smoothstep(.1,.16,edge));
  // Two rows of dots go down the back.
  vec2 d=vec2((edge-.05)*3.,fract(g.y*9.2)-.5);
  open=max(open,(1.-smoothstep(.2,.2+v,length(d)))*smoothstep(1.1,1.2,g.y)*.9);
  return open;
}
// x: the bare almond round the eye, y: the slit in it. d from the middle, -1..1.
vec2 almond(vec2 d){
  float w=fwidth(d.y)+.02,high=.46*(1.-pow(abs(d.x),1.7));
  float lid=smoothstep(-w,w,high-abs(d.y+.06));
  float slit=smoothstep(-w,w,.2*(1.-pow(abs(d.x)/.62,2.))-abs(d.y+.02));
  return vec2(lid,slit);
}
`;

// The surface leans where a height drawn on it changes. dh: how fast it does
// along each of the two coordinates q. Taken from the slope itself and not from
// the difference between pixels, it stays smooth.
export const roughGLSL = /* glsl */ `
vec3 roughen(vec3 n,vec3 p,vec2 q,vec2 dh){
  vec3 dx=dFdx(p),dy=dFdy(p),a=cross(dy,n),b=cross(n,dx);
  float det=dot(dx,a);
  vec3 g=sign(det)*(dot(dh,dFdx(q))*a+dot(dh,dFdy(q))*b);
  // Never steeper than the stuff can stand.
  g/=max(1.,length(g)/max(1e-9,1.3*abs(det)));
  return normalize(abs(det)*n-g+1e-12);
}
`;
