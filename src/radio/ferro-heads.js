import * as T from 'three';
import { face } from './ferro-shape.js';

// The two people beside the vase. Their profiles are the outline of the liquid;
// this paints the rest of them, on a sheet of paper that stands in the axis.
const wide = 3.6,
  low = -0.2,
  high = 4.6;

// Red is skin, green is hair, blue is line work.
export function people() {
  const canvas = document.createElement('canvas');
  canvas.width = 1536;
  canvas.height = 1024;
  const c = canvas.getContext('2d');
  c.fillRect(0, 0, 1536, 1024);
  c.globalCompositeOperation = 'lighter';
  c.lineCap = c.lineJoin = 'round';
  for (const hand of [-1, 1]) {
    c.setTransform((hand * 768) / wide, 0, 0, -1024 / (high - low), 768, (1024 * high) / (high - low));
    c.save();
    c.beginPath();
    c.rect(0, low, wide, high - low);
    c.clip();
    c.fillStyle = '#f00';
    c.beginPath();
    c.moveTo(0, 3.7);
    c.lineTo(0.7, 3.62);
    c.bezierCurveTo(0.86, 4.0, 1.3, 4.3, 1.9, 4.3);
    c.bezierCurveTo(2.65, 4.3, 3.12, 3.75, 3.08, 3.1);
    c.bezierCurveTo(3.04, 2.5, 2.62, 2.2, 2.5, 1.75);
    c.bezierCurveTo(2.4, 1.3, 2.5, 0.85, 3.0, 0.62);
    c.bezierCurveTo(3.4, 0.45, 3.58, 0.2, 3.6, low);
    c.lineTo(0, low);
    c.fill();
    (hand < 0 ? bun : curls)(c);
    c.strokeStyle = c.fillStyle = '#00f';
    // The brow, the wing of the nose, the ear and the line of the jaw.
    c.beginPath();
    c.moveTo(0.63, 2.86);
    c.bezierCurveTo(0.8, 3.03, 1.02, 3.03, 1.24, 2.88);
    c.bezierCurveTo(1.02, 2.96, 0.8, 2.93, 0.63, 2.86);
    c.fill();
    c.lineWidth = 0.028;
    c.stroke();
    stroke(c, 0.022, [0.56, 2.07, 0.66, 2.06, 0.7, 2.18, 0.63, 2.28]);
    stroke(c, 0.018, [0.5, 1.735, 0.6, 1.74, 0.64, 1.72, 0.7, 1.69]);
    stroke(c, 0.034, [1.93, 2.24, 1.72, 2.62, 1.96, 2.86, 2.12, 2.7]);
    stroke(c, 0.034, [2.12, 2.7, 2.24, 2.5, 2.04, 2.36, 2.0, 2.16]);
    stroke(c, 0.034, [2.0, 2.16, 1.96, 2.04, 1.86, 2.1, 1.88, 2.24]);
    stroke(c, 0.022, [1.9, 2.42, 1.98, 2.5, 2.08, 2.6, 1.95, 2.7]);
    stroke(c, 0.02, [1.72, 1.98, 1.66, 1.62, 1.42, 1.36, 1.08, 1.22]);
    c.restore();
  }
  const texture = new T.CanvasTexture(canvas);
  texture.generateMipmaps = false;
  texture.minFilter = T.LinearFilter;
  texture.anisotropy = 4;
  return texture;
}
function stroke(c, width, [x, y, ...rest]) {
  c.lineWidth = width;
  c.beginPath();
  c.moveTo(x, y);
  c.bezierCurveTo(...rest);
  c.stroke();
}
// Hair put up in a knot, with a loose lock at the ear.
function bun(c) {
  c.fillStyle = '#0f0';
  c.beginPath();
  c.moveTo(0.92, 3.98);
  c.bezierCurveTo(1.2, 3.5, 1.75, 3.35, 1.8, 2.86);
  c.bezierCurveTo(1.8, 2.55, 1.72, 2.25, 1.8, 1.95);
  c.bezierCurveTo(1.86, 2.2, 1.9, 2.5, 2.1, 2.84);
  c.bezierCurveTo(2.4, 2.6, 2.4, 2.2, 2.56, 1.9);
  c.bezierCurveTo(2.76, 2.2, 3.16, 2.5, 3.16, 3.1);
  c.bezierCurveTo(3.18, 3.85, 2.65, 4.42, 1.9, 4.4);
  c.bezierCurveTo(1.45, 4.4, 1.1, 4.22, 0.92, 3.98);
  c.fill();
  c.beginPath();
  c.ellipse(2.98, 3.98, 0.46, 0.42, 0.5, 0, 7);
  c.fill();
  c.strokeStyle = '#00f';
  for (let i = 0; i < 7; i++) {
    const k = i / 6;
    stroke(c, 0.016, [
      1.05 + 0.25 * k,
      4.02 - 0.42 * k,
      1.6,
      4.35 - 0.85 * k,
      2.3,
      4.3 - 0.9 * k,
      2.72,
      3.8 - 0.55 * k,
    ]);
    c.beginPath();
    c.ellipse(2.98, 3.98, 0.4 - 0.05 * i, 0.36 - 0.045 * i, 0.5, 0.4 * i, 4 + 0.4 * i);
    c.stroke();
  }
}
// Short curls.
function curls(c) {
  c.fillStyle = '#0f0';
  c.beginPath();
  c.moveTo(0.95, 3.72);
  c.bezierCurveTo(1.3, 3.5, 1.7, 3.3, 1.72, 2.7);
  c.lineTo(1.84, 2.7);
  c.bezierCurveTo(1.9, 2.95, 2.1, 2.95, 2.26, 2.6);
  c.bezierCurveTo(2.36, 2.3, 2.4, 2.1, 2.52, 1.96);
  c.bezierCurveTo(2.9, 2.3, 3.14, 2.6, 3.1, 3.1);
  c.lineTo(2.6, 4.1);
  c.lineTo(1.7, 4.3);
  c.fill();
  for (let i = 0; i < 26; i++) {
    const a = 2.75 - (i % 13) * 0.265,
      r = i < 13 ? 1 : 0.8;
    const x = 1.98 + 1.1 * r * Math.cos(a),
      y = 3.18 + 1.1 * r * Math.sin(a);
    if (x < 1.02 && y < 3.5) continue;
    c.beginPath();
    c.arc(x, y, 0.19 + 0.05 * Math.sin(i * 5), 0, 7);
    c.fill();
  }
  c.strokeStyle = '#00f';
  c.lineWidth = 0.018;
  for (let i = 0; i < 34; i++) {
    const a = 2.6 - (i % 11) * 0.31,
      r = 1.02 - 0.24 * Math.floor(i / 11);
    c.beginPath();
    c.arc(1.98 + 1.08 * r * Math.cos(a), 3.2 + 1.08 * r * Math.sin(a), 0.12, a + 1, a + 4.6);
    if (1.98 + 1.08 * r * Math.cos(a) > 1.25) c.stroke();
  }
}

export const peopleGLSL = /* glsl */ `
uniform sampler2D people;
uniform vec4 pair;   // light on the paper, eyes open, 0, 0
// An eye seen from the side: light, dark.
vec2 eyeAt(vec2 p,float open){
  p-=vec2(.83,${(face.foot + face.high * 0.663).toFixed(3)});
  float f=max(fwidth(p.x),.002);
  float u=p.x/.3,back=sat(1.-u);
  float low_=-.055*pow(back,.8),top_=mix(low_,.1*pow(back,.62),open);
  float ball=smoothstep(-f,f,top_-p.y)*smoothstep(-f,f,p.y-low_)*smoothstep(-f,f,p.x-.012-4.*sq(p.y-.015))*step(u,1.);
  float iris=smoothstep(f,-f,length((p-vec2(.055,.018))*vec2(1.9,1.))-.068);
  // The upper lid has lashes that point forward.
  float lid=smoothstep(f,-f,abs(p.y-top_-.006)-.017*back-.004)*step(-.01,u)*step(u,1.06);
  float lash=0.;
  for(int i=0;i<3;i++){
    vec2 q=p-vec2(.02+.045*float(i),mix(low_,.088-.01*float(i),open));
    q*=turn(mix(.75,-.55,open)+.12*float(i));
    lash=max(lash,smoothstep(f,-f,abs(q.y)-.012*sat(1.+q.x/.13))*step(-.13,q.x)*step(q.x,.01));
  }
  return vec2(ball*(1.-iris),max(max(lid,lash),ball*iris));
}
vec3 portrait(vec3 ray){
  // Where this ray meets the upright sheet through the axis.
  vec3 to=-cameraPosition;
  vec3 front=normalize(vec3(to.x,0.,to.z));
  vec3 p=cameraPosition+ray*dot(to,front)/dot(ray,front);
  vec2 q=vec2(dot(p,vec3(-front.z,0.,front.x)),p.y);
  float r=abs(q.x);
  vec4 ink=vec4(0.);
  vec2 uv=vec2(.5+q.x/${(2 * wide).toFixed(1)},(q.y+${(-low).toFixed(1)})/${(high - low).toFixed(1)});
  if(uv.x>0.&&uv.x<1.&&uv.y>0.&&uv.y<1.)ink=texture2D(people,uv);
  float head=max(ink.r,ink.g);
  vec3 hue=mix(dye[0],dye[2],step(0.,q.x));
  vec3 paper=mix(hue,vec3(1.,.95,.88),.2);
  // Lit from the axis: brow, cheek and nose are brightest.
  float glow=.36+.62*exp(-.55*r)+.12*lightLevel.y;
  vec3 c=paper*glow;
  vec2 cheek=vec2(r,q.y)-vec2(1.12,2.);
  c+=mix(hue,vec3(1.,.3,.3),.5)*.14*exp(-6.*dot(cheek,cheek));
  c*=1.-.6*ink.b*(1.-ink.g);
  vec3 hair=mix(paper*.2,dye[1]*.22,.45)*(1.+.9*exp(-.8*r));
  c=mix(c,hair+paper*.22*ink.b,ink.g);
  vec2 eye=eyeAt(vec2(r,q.y),pair.y);
  c=mix(c,vec3(1.,.98,.95)*.95,eye.x);
  c=mix(c,hair*.5,eye.y);
  // The neck goes down into the dark.
  c*=smoothstep(-.1,1.3,q.y);
  vec3 halo=mix(dye[0],dye[2],smoothstep(-1.4,1.4,q.x))*.1*exp(-1.1*max(0.,length(vec2(r-1.6,(q.y-2.6)*.8))-1.5));
  return (c*head+halo*(1.-head))*pair.x;
}
`;
