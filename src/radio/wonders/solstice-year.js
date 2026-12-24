// The light and the colors of the four seasons, and where they are.
// Linear light, in the order winter, spring, summer, autumn.
const tones = {
  HIGH: [
    [0.006, 0.012, 0.075],
    [0.008, 0.014, 0.07],
    [0.03, 0.003, 0.028],
    [0.03, 0.008, 0.05],
  ], // top of the sky
  MID: [
    [0.026, 0.05, 0.27],
    [0.03, 0.12, 0.2],
    [0.24, 0.018, 0.04],
    [0.15, 0.022, 0.075],
  ],
  LOW: [
    [0.17, 0.18, 0.56],
    [0.09, 0.46, 0.4],
    [0.92, 0.2, 0.045],
    [0.58, 0.13, 0.08],
  ], // the horizon
  DISC: [
    [1, 1.06, 1.16],
    [0.6, 1.05, 0.86],
    [1.9, 0.55, 0.14],
    [1.5, 0.62, 0.2],
  ], // moon, a green moon, a dying sun, harvest moon
  HILL: [
    [0.02, 0.035, 0.13],
    [0.012, 0.06, 0.08],
    [0.07, 0.014, 0.02],
    [0.1, 0.02, 0.045],
  ],
  WOOD: [
    [0.006, 0.01, 0.035],
    [0.005, 0.02, 0.028],
    [0.016, 0.004, 0.01],
    [0.035, 0.008, 0.02],
  ], // firs on the far shore
  EARTH: [
    [0.26, 0.3, 0.6],
    [0.03, 0.1, 0.07],
    [0.09, 0.05, 0.016],
    [0.19, 0.05, 0.02],
  ], // the island
};
const list = Object.values(tones);
export const hues = () => Float32Array.from([0, 1, 2, 3].flatMap((i) => list.flatMap((row) => row[i])));

// Side 0 is the world above the shore line at the start, side 1 its reflection.
// Both use the same coordinates q: x along the shore and y away from it, about
// one unit from the shore to the edge of the picture.
export const yearGLSL = /* glsl */ `
uniform vec4 turning[2]; // season, next season, how far the change has spread
uniform vec4 stage;      // x of the tree, zoom, roll, 1 while nothing turns over
${Object.keys(tones)
  .map((k, i) => `const int ${k}=${i};`)
  .join('')}
uniform vec3 hues[${4 * list.length}];
uniform vec2 disc,shore; // the sun or moon; where a change starts
uniform vec3 globe; // the glass ball: how much it bulges, its radius, its rings
uniform vec3 taut; // its last seconds: strain, the snow's whirl, the dark that lingers
// Where a point of the world is seen, from the foot of the tree, in the ball.
vec2 inBall(vec2 p){
  if(globe.x<=0.) return p;
  return p*2./(1.+sqrt(1.+4.*globe.x*dot(p,p)/(globe.y*globe.y)));
}
// 0 for whatever would be drawn outside the glass.
float glass(vec2 q){
  if(globe.x<=0.) return 1.;
  float r=length(inBall(vec2(q.x-stage.x,q.y)));
  return 1.-smoothstep(.93,1.,r/globe.y)*smoothstep(0.,.2,globe.x);
}
// 1 where the next season has arrived at q.
float arrived(vec2 q,int side){
  vec4 v=turning[side];
  return v.x==v.y?0.:1.-smoothstep(v.z-.34,v.z,length((q-shore)*vec2(1.,1.15)));
}
vec3 of(int tone,int side,float m){
  ivec2 i=ivec2(turning[side].xy)*${list.length}+tone;
  return mix(hues[i.x],hues[i.y],m);
}
float share(int season,int side,float m){
  return mix(float(int(turning[side].x)==season),float(int(turning[side].y)==season),m);
}
// From the coordinates of a side to the picture plane of the camera.
vec3 onScreen(vec2 q,int side){
  // Only in the ball, so that the picture without it is exactly as it was.
  if(globe.x>0.) q=inBall(q-vec2(stage.x,0.))+vec2(stage.x,0.);
  q.y*=side==0?1.:-1.;
  return vec3(turn(stage.z)*(q*stage.y),0.);
}
// 1 where this side is the water: the lower one, and none while they stand upright.
float wetness(int side){float c=cos(stage.z);return smoothstep(-.35,.8,side==1?c:-c);}
`;
