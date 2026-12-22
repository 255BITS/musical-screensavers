import { clamp, mix } from '../random.js';

// The mathematics of the drawing. Two pendulums that swing to and fro give
// a Lissajous figure; let each swing in a circle, one against the other, and
// the same interval is a flower of a + b petals: a fifth, 3 : 2, has five.
export const nibs = 12,
  laps = 7,
  slots = 6,
  // The loudness of each voice along its line.
  marks = 256;

// The place of nib k after `lap` turns, on the unit disc. All twelve draw
// one line: where a nib stops, the next one began.
export function pen(f, k, lap, out = [0, 0]) {
  const along = (k + lap / laps) / nibs,
    round = 2 * Math.PI * (lap % 1),
    a = f.a * round + f.drift * along,
    b = f.b * round + f.phase - f.drift * along * 0.6;
  const second = f.share * mix(1, f.fade, along),
    size = (1 - 0.86 * along) / mix(1 + 0.28 * second, 1 + second, f.circle);
  out[0] = size * (Math.cos(a) + f.circle * second * Math.cos(b));
  out[1] = size * (f.circle * Math.sin(a) - second * Math.sin(b));
  return out;
}

// A new drawing, from the interval and the scene's own trained arrangement.
export function figure([a, b], pose, weave, count, rng) {
  // Every fourth one is a Lissajous figure, the others are flowers.
  const circle = count % 4 === 2 ? 0 : 1;
  return {
    a,
    b,
    circle,
    phase: circle ? 0 : 0.5 * Math.PI + 0.5 * weave[0],
    share: circle ? clamp(0.62 + 0.13 * weave[1] + 0.1 * (rng() - 0.5), 0.45, 0.8) : 1,
    fade: circle ? clamp(0.62 + 0.4 * weave[2] + 0.5 * (rng() - 0.5), 0.2, 1.15) : 1,
    drift: (rng() < 0.5 ? -1 : 1) * (circle ? 1.2 + 0.7 * rng() + 0.3 * pose[1] : 0.75),
    hue: rng(),
  };
}

export const rosetteGLSL = /* glsl */ `
  // a, b, phase, circle / share, fade, drift, hue / place, size / turn, laps drawn, light, lift
  uniform vec4 figA[${slots}],figB[${slots}],figC[${slots}],figD[${slots}];
  uniform highp sampler2D voiceMap;
  uniform vec4 waves;
  const float LAPS=${laps}.,NIBS=${nibs}.,R=2.62;
  vec3 drawn(int f,float k,float lap){
    vec4 A=figA[f],B=figB[f];
    float along=(k+lap/LAPS)/NIBS,round_=tau*fract(lap);
    float a=A.x*round_+B.z*along,b=A.y*round_+A.z-B.z*along*.6;
    float second=B.x*mix(1.,B.y,along);
    float size=(1.-.86*along)/mix(1.+.28*second,1.+second,A.w);
    vec2 q=size*vec2(cos(a)+A.w*second*cos(b),A.w*sin(a)-second*sin(b));
    // The petals curl up, and a beat runs through them from the middle out.
    float r=length(q);
    float up=.05+figD[f].w*pow(r,2.4);
    if(f==int(waves.w))up+=.2*waves.y*bell(5.*(r-waves.x))*smoothstep(0.,.2,r);
    return R*vec3(turn(figD[f].x)*q,up).xzy;
  }
  float voiceOf(int f,int k,float lap){
    float x=clamp(lap/LAPS,0.,1.)*${marks - 1}.;
    int i=int(x),row=f*3+k/4;
    return mix(texelFetch(voiceMap,ivec2(i,row),0)[k&3],texelFetch(voiceMap,ivec2(min(i+1,${marks - 1}),row),0)[k&3],x-float(i));
  }
  vec3 hueOf(int f,float along,float r){
    float x=fract(figB[f].w+.62*along-.22*r)*3.;
    vec3 c=x<1.?mix(dye[0],dye[2],smoothstep(.1,.9,x)):x<2.?mix(dye[2],dye[1],smoothstep(.1,.9,x-1.)):mix(dye[1],dye[0],smoothstep(.1,.9,x-2.));
    return c;
  }
`;
