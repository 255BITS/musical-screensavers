import { sheet } from './stage.js';
import { slots } from './rosette.js';

// Where the drawings float: a round pool in a colonnade at dusk, and in the
// middle of it the table, black lacquer with a brass rim.
export const duskGLSL = /* glsl */ `
  vec3 dusk(vec3 d,float soft){
    float up=d.y,a=atan(d.x,-d.z);
    vec3 warm=mix(dye[0],dye[2],.5+.4*sin(a+1.));
    vec3 c=mix(dye[1]*.075,dye[1]*.02+vec3(.002,.003,.01),smoothstep(-.02,.5,up));
    c+=mix(warm,dye[1],.4)*(.12+.06*lightLevel.x)*exp(-14.*max(0.,up));
    c+=mix(dye[1],warm,.3)*.05*exp(-4.*max(0.,up));
    // A low full moon behind the table.
    float m=length(vec2(a+.12,(up-.135)*1.02))/.115,mx=.012+soft*3.;
    float seas=fbm(vec2(a,up)*22.+3.);
    c=mix(c,mix(vec3(1.,.86,.62),warm,.25)*(1.25-.75*smoothstep(.4,.75,seas))*(1.-.25*m*m),smoothstep(1.+mx,1.-mx,m)*(1.-.4*min(1.,soft*4.)));
    c+=mix(warm,vec3(1.,.8,.55),.5)*.16*exp(-2.*max(0.,m-1.));
    // Slender columns, and round arches between them.
    float cell_=fract(a*30./tau)-.5,x=abs(cell_)*tau/30.*length(d.xz),px=.0025+soft*.5;
    float open=x-.084,y=up-.15;
    if(y>0.)open=length(vec2(x,y))-.084;
    float wall=smoothstep(-px,px,open)*smoothstep(.285+px,.285-px,up);
    float trim=smoothstep(.0035+px,.0,abs(open-.008))*smoothstep(.29,.27,up);
    vec3 stone=dye[1]*.022+vec3(.004,.003,.008);
    stone+=warm*.05*exp(-9.*max(0.,up))+warm*trim*.13*(1.+lightBand(int(mod(floor(a*30./tau+60.),12.))));
    c=mix(c,stone,wall*(1.-.5*min(1.,soft*3.)));
    // Stars.
    vec2 q=vec2(a*24.,up*38.),i=floor(q);
    float s=fract(sin(dot(i,vec2(127.1,311.7)))*43758.5);
    c+=vec3(.8,.9,1.)*step(.86,s)*(1.-wall)*smoothstep(.1,.5,up)*.8*exp(-70.*dot(fract(q)-.5,fract(q)-.5))*step(soft,.01);
    return c;
  }
`;

export function pool(w, set) {
  sheet(
    w,
    1,
    96,
    40,
    /* glsl */ `
    float a=st.x*tau,r=70.*pow(st.y,3.2);
    p=vec3(r*cos(a),0.,r*sin(a));
  `,
    {
      order: -8,
      fragmentCode: duskGLSL + set,
      material: { transparent: true, depthWrite: true },
      fragment: /* glsl */ `
    vec3 v=normalize(cameraPosition-at);
    float r=length(at.xz),a=atan(at.z,at.x),px=fwidth(r)*1.2,far=length(at-cameraPosition);
    float disc=smoothstep(2.98+px,2.98-px,r);
    vec4 flow=fieldAt(neuralB,field2,8,at.xz*.55+vec2(.05*swift,salt));
    // Ripples: a little wind, and rings that leave the table with the beat.
    float calm=exp(-.05*far);
    vec2 q=at.xz*1.5+.35*flow.xy;
    vec2 n2=vec2(noise(q*2.+vec2(.5*swift,0.)),noise(q*2.+vec2(7.,.42*swift)))-.5;
    n2+=.5*(vec2(noise(q*5.1-vec2(.7*swift,3.)),noise(q*5.1+vec2(1.,.8*swift)))-.5);
    float ring=waves.y*sin(9.*(r-3.-3.4*waves.x))*bell(1.3*(r-3.-3.4*waves.x));
    vec3 n=normalize(vec3(.13*calm*n2.x+.12*ring*cos(a),1.,.13*calm*n2.y+.12*ring*sin(a)));
    float fresnel=.05+.95*pow(1.-sat(dot(n,v)),4.);
    vec3 water=dye[1]*(.01+.022*exp(-.02*r*r))*(.95+.1*flow.z);
    water+=dusk(reflect(-v,n),.03)*(.1+fresnel);
    // Every lantern lights the water round it.
    for(int f=0;f<${slots};f++){
      vec4 C=figC[f];
      vec2 d=at.xz-C.xy;
      float l2=dot(d,d)/max(C.w*C.w,.05);
      vec3 tint=mix(hueOf(f,.1,1.),hueOf(f,.7,.3),bell(sqrt(l2)*.45));
      float light=(f==live?1.-.6*omen.x:figD[f].z)*(.5+.5*tone.w+.5*punch.x);
      water+=tint*light*(.075*exp(-l2*.16)+.012*exp(-l2*.035))*(1.+1.1*(n2.x+n2.y));
    }
    // Lacquer: the glow of what is drawn on it, and a fine engraved star.
    vec3 glow=hueOf(live,.35,r/R);
    vec4 A=figA[live];
    float petals=A.x+A.y,star=.5+.5*cos(petals*(a-figD[live].x));
    vec3 table=dye[1]*.014+vec3(.003,.003,.006)+glow*(.035+.05*tone.w+.05*punch.x)*exp(-.5*sq(r-1.1))*(.7+.5*star)*(1.-.7*omen.x);
    table+=dusk(reflect(-v,vec3(0.,1.,0.)),.1)*(.05+.8*fresnel);
    float hair=smoothstep(1.6*px,0.,min(abs(fract(r*2.)-.5)*.5,abs(fract(a*24./tau)-.5)*r*tau/24.));
    table+=vec3(1.,.7,.35)*.02*hair*smoothstep(.2,.6,r);
    vec3 c=mix(water,table,disc);
    // The rim: marks at every degree, longer at the fives and the tens.
    float rim=smoothstep(2.95-px,2.95+px,r)*smoothstep(3.2+px,3.2-px,r);
    float deg=a*180./pi,fine=smoothstep(.9,.3,px/r*57.),mark=abs(fract(deg)-.5)*2.;
    float tall=mod(floor(deg+.5),5.)<.5?.15:.08;
    float cut=smoothstep(.3,.16,.5-mark*.5)*step(r,3.+tall)*step(2.99,r)*fine;
    vec3 metal=vec3(1.,.6,.22)*(.16+.4*pow(.5+.5*sin(a*2.+dot(v.xz,vec2(cos(a),sin(a)))*3.),3.)+glow*(.07+.1*tone.w)+dusk(reflect(-v,vec3(0.,1.,0.)),.2)*.5);
    metal*=.75+.5*smoothstep(.1,.0,abs(r-3.17));
    c=mix(c,metal*(1.-.85*cut),rim);
    c*=1.-.6*smoothstep(.22,.0,r-3.2)*step(3.2,r);
    float mirror=mix(.22+.6*fresnel,.06+.6*fresnel,disc)*(1.-.9*rim);
    float haze=1.-exp(-sq(far*.02));
    vec3 wall=dusk(normalize(vec3(-v.x,.02,-v.z)),.15);
    gl_FragColor=vec4(mix(c,wall,haze),mix(1.-mirror,1.,haze));
  `,
    },
  );
}
