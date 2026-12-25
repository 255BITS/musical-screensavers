// The stone of the mirage: the mountains round the lake and the face of the moon.

// Crags. x and y are measured alike, so that nothing is drawn out, and detail that is
// finer than the picture goes over into its mean.
export const cragsGLSL = /* glsl */ `
float ridged(vec2 p){float n=noise(p);return 1.-abs(2.*n-1.);}
// Bend a place once, then ask for the height there and next to it.
vec2 bent(vec2 p){return p+.07*vec2(noise(p*2.7),noise(p*2.7+9.))+.022*vec2(noise(p*17.),noise(p*17.+5.));}
float rock(vec2 q,float px){
  // Spurs lean out from the summits, first to one side and then to the other.
  float h=.44*ridged(vec2(dot(q,vec2(.94,-.35))*5.2,dot(q,vec2(.35,.94))*1.8));
  h+=.27*ridged(vec2(dot(q,vec2(.8,.6))*11.,dot(q,vec2(-.6,.8))*4.2)+3.1);
  float a=1.-smoothstep(.012,.035,px),b=1.-smoothstep(.006,.018,px);
  if(a>0.)h+=.18*a*(ridged(vec2(dot(q,vec2(.76,-.65))*24.,dot(q,vec2(.65,.76))*8.5)+h)-.5);
  if(b>0.)h+=.14*b*(ridged(vec2(dot(q,vec2(.9,.43))*49.,dot(q,vec2(-.43,.9))*20.)+7.)-.5);
  return h+.14;
}
`;

// Two chains of mountains. The far one stands in the light, with snow, and its feet are in
// the mist of a valley. The near one is dark and wooded, but it is rock and not a cut-out.
export const landGLSL = /* glsl */ `
vec3 land(vec3 c,vec3 dawn,vec2 way,float az,float y,float level,float blur,float veil){
  float open=smoothstep(.1,1.7,abs(2.62*az-.25*sign(globe.x)));
  float px=max((2.62*pixel*blur+.4*spread)/(level*level),.0012),fine=2.62*(pixel+.35*spread);
  vec2 k=way*19.+3.;
  float swell=noise(k+salt)*.55+noise(k*2.7)*.22;
  float nearer=.008+(.05+.36*open)*(swell+noise(k*9.)*.05+.05*veil);
  // Firs along the shore.
  nearer+=(.008+.02*open)*abs(fract(az*61.)-.5)*(.4+noise(vec2(az*61.,3.)));
  vec2 q=way*12.;
  float broad=noise(q+salt)*.5+noise(q*3.1+salt)*.2;
  float far=.02+(.2+.95*open)*(broad+noise(q*8.7)*.085+noise(q*23.)*.032)+.12*open;
  vec3 mist=dawn*.24+dye[1]*.13;
  float side=sign(sun.x)*sign(az);
  if(y<far+px&&y>nearer-px){
    // Ridges and gullies, lit from the side that the sun is on. Snow lies high, where it is not too steep.
    vec2 p=bent(vec2(2.62*abs(az),y-.3*broad));
    float h=rock(p,fine),lit_=(h-rock(p-vec2(.006*side,-.003),fine))*2.1;
    float face=smoothstep(-.13,.2,lit_);
    float snow=smoothstep(.34,.1,far-y+.3*(h-.5))*smoothstep(.12,.45,far)*smoothstep(-.12,.02,lit_);
    vec3 stone=(dye[1]*.07+vec3(.004,.005,.012))*(.45+.8*h)+(dye[2]*.13+vec3(.05,.04,.035))*face*face;
    stone=mix(stone,mix(dye[1]*.16+.02,dye[2]*.34+.13,face),snow*.75);
    // The mist lies in the valley between the two and climbs the gullies.
    float deep=max(0.,y-nearer)/(.05+.3*open);
    stone=mix(stone,mist,.94*exp(-2.4*deep*deep-.5*deep-.8*(h-.4)*deep)*(1.-.12*face));
    c=mix(stone,c,smoothstep(far-px,far+px,y));
  }
  if(y<nearer+px){
    vec2 p=bent(vec2(2.62*abs(az)*1.4+5.,1.4*y-.5*swell*open));
    float h=rock(p,1.4*fine),lit_=(h-rock(p-vec2(.008*side,-.004),1.4*fine))*2.1;
    float face=smoothstep(-.06,.2,lit_);
    vec3 dark=(dye[1]*.05+vec3(.003,.004,.01))*(.35+.9*h)+(dye[2]*.045+vec3(.014,.012,.011))*face*face;
    dark=mix(dark,mist,.5*exp(-15.*y)+.05);
    c=mix(dark,c,smoothstep(nearer-px,nearer+px,y));
  }
  return c;
}
`;

export const moonGLSL = /* glsl */ `
// The way the ground leans at n, and how dark it is there (w). An old, hard, beaten moon:
// large basins of dark lava, and craters of every size over one another.
vec4 ground(vec3 n){
  vec3 lean=vec3(0.);
  float e=.03;
  #define LAND(q) (fbm((q).xy*2.3+(q).z*1.7+salt)+.5*fbm((q).zy*5.9-(q).x*3.1+salt))
  float land=LAND(n);
  vec3 a=normalize(cross(n,vec3(.31,.9,.2))),b=cross(n,a);
  lean-=.2*((LAND(n+e*a)-land)*a+(LAND(n+e*b)-land)*b)/e;
  float ragged=noise(n.xy*13.+n.z*9.)-.5,dust=0.;
  for(int i=0;i<34;i++){
    float k=float(i),y=1.-2.*(k+.5)/34.,turn_=2.39996*k+salt+1.7*fract(k*.377);
    vec3 c=vec3(sqrt(1.-y*y)*cos(turn_),y,sqrt(1.-y*y)*sin(turn_));
    float r=.045+.3*pow(fract(k*.618+.21),5.)+.07*fract(k*.271),l=distance(n,c);
    if(l>2.*r)continue;
    float d=l/r*(1.+.3*ragged),old=.35+.65*fract(k*.731);
    vec3 out_=(n-c)/max(l,1e-3);
    // Down the wall, over the rim, and gently away.
    lean+=out_*old*(-1.15*smoothstep(.25,.7,d)*smoothstep(1.,.86,d)+.75*smoothstep(.92,1.05,d)*smoothstep(1.7,1.08,d));
    dust+=old*(.35*smoothstep(1.,.75,d)-.3*bell((d-1.05)*4.));
  }
  float sea=smoothstep(.52,.72,fbm(n.xz*1.5+n.y+salt*1.3)+.12*ragged);
  return vec4(lean,.55*sea+.35*dust-.35*(land-.7));
}
// The planet lights the side that the sun does not reach.
vec3 moonFace(vec3 n,vec3 light,float shade,float low){
  vec4 g=ground(n);
  vec3 m=normalize(n+g.xyz*(.42-.15*low));
  float day=smoothstep(-.02,.75,dot(m,light))*smoothstep(-.22,.16,dot(n,light))*(1.-shade);
  vec3 stone=mix(vec3(.56,.55,.55),dye[2],.1)*(1.-.78*sat(g.w));
  float shine=smoothstep(-.1,.9,dot(m,normalize(globe.xyz-moonAt.xyz)));
  return stone*mix(dye[1],dye[2],.4)*shine*.11+stone*(day*mix(1.2,.72,low)+.02)*(.9+.1*m.y)+stone*mix(dye[1],dye[2],.3)*.2+dye[0]*.008;
}
`;
