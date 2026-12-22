// The near side of the real Moon, for `match`: its seas, its bright young
// craters with their rays, and some thousands of old ones. Drawn once.
const rad = Math.PI / 180;
// East, north, and the size, all in degrees of the Moon.
const seas = [
  [-16, 34, 19], // Imbrium
  [17, 28, 11.5], // Serenitatis
  [30, 9, 13], // Tranquillitatis
  [59, 17, 7.5], // Crisium
  [51, -6, 11], // Fecunditatis
  [35, -15, 6], // Nectaris
  [-16, -20, 11.5], // Nubium
  [-39, -24, 6.5], // Humorum
  [-50, 33, 15], // Procellarum, in three parts
  [-57, 12, 17],
  [-44, -4, 13],
  [-24, -8, 9], // Cognitum
  [3, 13, 5], // Vaporum
  [-28, 57, 5], // Frigoris, in three parts
  [-2, 58, 5],
  [22, 56, 4.5],
  [-68, -5, 3], // Grimaldi
  [-9, 51, 1.9], // Plato
];
const young = [
  [-11, -43, 2.2, 1], // Tycho
  [-20, 10, 1.9, 0.62], // Copernicus
  [-38, 8, 1, 0.45], // Kepler
  [-47, 24, 1.1, 0.4], // Aristarchus
  [47, 16, 0.8, 0.35], // Proclus
  [61, -9, 2, 0.35], // Langrenus
  [54, -32, 1.3, 0.4], // Stevinus
];
const place = ([east, north, size, more = 0]) => [
  Math.cos(north * rad) * Math.sin(east * rad),
  Math.sin(north * rad),
  size * rad,
  more,
];

export const moonSize = 1024;
// How much of the picture the disc fills.
export const moonEdge = 0.985;
export function moonMap(kit) {
  const { T } = kit;
  const map = kit.buffer(moonSize, moonSize, {
    type: T.HalfFloatType,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
    magFilter: T.LinearFilter,
  });
  const draw = kit.pass(
    `uniform vec4 seas[${seas.length}],young[${young.length}];
    vec3 onBall(vec2 m){return vec3(m,sqrt(max(0.,1.-dot(m,m))));}
    float hash31(vec3 p){return hash21(p.xy+17.3*p.z);}
    float noise3(vec3 p){
      float i=floor(p.z),f=p.z-i;f=f*f*(3.-2.*f);
      return mix(noise(p.xy+31.7*i),noise(p.xy+31.7*(i+1.)),f);
    }
    float rough(vec3 p){return .5*noise3(p)+.27*noise3(p*2.1+9.)+.15*noise3(p*4.3+3.)+.08*noise3(p*8.9);}
    // A bowl with a raised rim that fades into the plain.
    float crater(float d){
      float bowl=d<1.?-.9*(1.-smoothstep(.25,1.,d)):0.;
      return bowl+.42*(d<1.?gauss((1.-d)*5.5):exp(-(d-1.)*5.));
    }
    // Old ground, crowded with craters of every size.
    float craters(vec3 p,float s,float amount){
      vec3 g=p*s,low=floor(g-.5);
      float h=0.;
      for(int i=0;i<8;i++){
        vec3 c=low+vec3(float(i&1),float((i>>1)&1),float(i>>2));
        vec3 o=vec3(hash31(c+s),hash31(c+s+5.1),hash31(c+s+9.7));
        vec3 at=c+.5+.5*(o-.5);
        if(abs(length(at)-s)>.3||hash31(c+s+3.3)>amount)continue;
        float size=.09+.22*o.x*o.y,d=length(g-normalize(at)*s)/size;
        if(d<2.4)h+=crater(d)*size/s*mix(.25,1.,o.z*o.z)*ramp(2.4,1.6,d);
      }
      return h;
    }
    void main(){
      vec2 m=(st*2.-1.)/${moonEdge};
      m/=max(1.,length(m));
      vec3 p=onBall(m);
      float n=rough(p*4.+4.),fine=rough(p*19.+7.);
      vec3 bent=p+.3*(vec3(n,rough(p*4.+31.),rough(p*4.+57.))-.5)+.05*(fine-.5);
      float sea=0.;
      for(int i=0;i<${seas.length};i++){
        float d=length(bent-onBall(seas[i].xy))/seas[i].z;
        sea=1.-(1.-sea)*(1.-ramp(1.45,.7,d));
      }
      float tone=mix(.72+.3*(n-.5)+.28*(fine-.5),.3+.3*(n-.5)+.12*(fine-.5),sea*.92);
      float h=.012*n+.003*fine-.003*sea;
      float crowd=mix(.85,.16,sea);
      h+=craters(p,5.,crowd*.7)+craters(p,10.,crowd)+craters(p,19.,crowd)+craters(p,37.,crowd)+craters(p,71.,crowd);
      for(int i=0;i<${young.length};i++){
        vec3 c=onBall(young[i].xy),off=p-c;
        float d=length(off),r=young[i].z,k=d/r;
        vec3 a=normalize(cross(c,vec3(0.,1.,.01))),b=cross(c,a);
        vec2 way=vec2(dot(off,a),dot(off,b))/max(d,1e-4);
        // Rays: narrow, uneven, and longer in some directions than in others.
        float ray=pow(noise(way*5.5+float(i)*7.),3.)*2.6*pow(noise(way*19.+float(i)*3.),1.5);
        float bright=young[i].w*(.75*gauss(k*.42)+1.5*ray*exp(-d*3.3/young[i].w)*(.55+.9*fine)*ramp(.8,2.,k));
        tone=mix(tone,.98,sat(bright));
        h+=crater(k)*r*.5+.12*r*gauss(k*5.);
      }
      gl_FragColor=vec4(h,sat(tone),0.,1.);
    }`,
    {
      seas: { value: seas.map((v) => new T.Vector4(...place(v))) },
      young: { value: young.map((v) => new T.Vector4(...place(v))) },
    },
  );
  let drawn = false;
  return {
    map: { value: map.texture },
    draw() {
      if (!drawn) draw(map);
      drawn = true;
    },
  };
}
