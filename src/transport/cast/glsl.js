// Shared by both passes of every cast. All lengths are in ems: the title is
// about one em tall, x grows along the line and y grows upwards.
export const common = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform vec4 uStage;   // css width, css height, pixels per css pixel, css pixels per em
uniform vec4 uLine;    // width of the line (em), letters, stroke length of all letters (em), rows
uniform vec4 uTake;    // enter 0..1, exit 0..1, seconds since it began, amount visible 0..1
uniform vec4 uSound;   // bass, level, air (treble sparkle), flash (attack)
uniform vec4 uWave;    // crest: position along the line 0..1, force (0 = none), seed, seconds held
uniform float uTime;   // musical clock, slows when paused
uniform vec3 uTone;    // two identity colours of the scene
uniform vec3 uFlare;
uniform vec3 uLight;   // colour of the brightest thing near the title
uniform vec3 uBed;     // colour of the darkness behind it
uniform vec2 uLamp;    // where that light is, in ems from the middle of the title
uniform vec4 uVoice[2];// eight slow learned phrasing signals, -1..1
uniform vec4 uPath[33];// baseline and up vector in css pixels
uniform sampler2D uInk;     // signed distance, across, along, -
uniform sampler2D uMarks;   // per letter: see letter()
uniform sampler2D uSheet;   // 32 living strands painted by this scene's graft
uniform sampler2D uEmblem;  // 768 points of the scene's own emblem
uniform sampler2D uVeil;
uniform vec4 uGate;    // which side of a scene change this cast belongs to
#define uEnter uTake.x
#define uExit uTake.y
#define uAge uTake.z
#define uBass uSound.x
#define uLevel uSound.y
#define uAir uSound.z
#define uFlash uSound.w
const float PI = 3.14159265, TAU = 6.2831853;
float sat(float x) { return clamp(x, 0., 1.); }
float ease(float x) { x = sat(x); return x * x * (3. - 2. * x); }
// 0 before a, 1 after b.
float ramp(float a, float b, float x) { return ease((x - a) / (b - a)); }
float back(float x) { x = sat(x) - 1.; return 1. + x * x * (2.7 * x + 1.7); }
// pow() of a negative number is undefined, and some graphics chips mean it.
float squared(float x) { return x * x; }
vec2 squared(vec2 x) { return x * x; }
vec3 squared(vec3 x) { return x * x; }
float hash(float x) { x = fract(x * .1031); x *= x + 33.33; x *= x + x; return fract(x); }
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 hash2(float x) { return vec2(hash(x), hash(x + 71.7)); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0., a = .5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1; a *= .5; }
  return v;
}
mat2 turn(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
vec3 hue(float h) { return .5 + .5 * cos(TAU * (h + vec3(0, .33, .67))); }
float lum(vec3 c) { return dot(c, vec3(.25, .59, .16)); }
// One of the 32 strands. s runs along it (one length per ~8 widths, mirrored
// so it never seams) and n across it, -1..1. Returns colour; .a is light.
vec4 strand(float k, float s, float n) {
  float u = 1. - abs(1. - mod(s, 2.));
  float column = mod(floor(k + .5), 32.);
  float x = (column + mix(.5, 15.5, sat(.5 + .5 * n)) / 16.) / 32.;
  return texture(uSheet, vec2(x, mix(.5, 47.5, u) / 48.));
}
// The same, readable on any background: keeps hue and pattern, lifts light.
vec3 vivid(vec4 c, float light) {
  vec3 v = c.rgb / max(.12, max(c.r, max(c.g, c.b)));
  return mix(c.rgb, v * mix(lum(c.rgb), 1., .55), light);
}
vec2 emblem(float r) { return texelFetch(uEmblem, ivec2(int(fract(r) * 768.), 0), 0).xy; }
// Letter i: x of its middle, width, y of its row, stroke length.
vec4 letter(float i) { return texelFetch(uMarks, ivec2(int(i), 0), 0); }
// From ems on the line to css pixels on the stage, following the path.
vec2 place(vec2 p) {
  float q = p.x / max(uLine.x, .001) * 32.;
  float i = clamp(floor(q), 0., 31.);
  vec4 a = uPath[int(i)], b = uPath[int(i) + 1];
  vec4 at = a + (b - a) * (q - i);
  vec4 up = mix(a, b, sat(q - i));
  return at.xy + up.zw * p.y;
}
vec4 screen(vec2 css) { return vec4(css.x / uStage.x * 2. - 1., 1. - css.y / uStage.y * 2., 0, 1); }
// A crest that crosses the line on an attack, 0..1 at this x.
float crest(float x, float wide) {
  float d = (x / max(uLine.x, .1) - mix(-.2, 1.2, uWave.x)) * uLine.x / wide;
  return uWave.y * exp(-d * d);
}
`;

const gate = `
float gate() {
  if (uGate.x == 0.) return 1.;
  vec2 uv = gl_FragCoord.xy / (uStage.xy * uStage.z);
  float m = texture(uVeil, vec2(uv.x, 1. - uv.y)).r;
  m = mix(uGate.y, m, uGate.z);
  return ease(uGate.x > 0. ? m : 1. - m);
}`;

export const letterVertex = (cast) => `${common}
layout(location = 0) in vec2 grid;
flat out float vLetter;
out vec2 vField;
out vec2 vLocal;
out vec2 vLine;
out float vAlpha;
// What a cast may do to a letter before it is drawn.
struct Pose {
  float i;     // which letter
  float at;    // 0..1 along the line
  vec4 mark;   // letter(i)
  vec2 move;   // ems
  float angle; // radians, about the pivot
  vec2 size;   // scale about the pivot
  vec2 pivot;  // ems from the middle of the letter on its baseline
  float alpha;
};
${cast.pose ?? 'void pose(inout Pose o) {}'}
${cast.warp ?? 'vec2 warp(vec2 p, Pose o) { return p; }'}
void main() {
  float i = float(gl_InstanceID);
  vec4 mark = letter(i);
  vec4 box = texelFetch(uMarks, ivec2(int(i), 1), 0); // field rect: x, y, w, h in ems
  vec4 rim = texelFetch(uMarks, ivec2(int(i), 2), 0); // x and y of the rect's corner from the pivot
  Pose o = Pose(i, mark.x / max(uLine.x, .001), mark, vec2(0), 0., vec2(1), vec2(0, .32), 1.);
  pose(o);
  vec2 local = rim.xy + grid * box.zw;
  vField = box.xy + vec2(grid.x, 1. - grid.y) * box.zw;
  vLocal = local;
  vec2 p = o.pivot + turn(o.angle) * ((local - o.pivot) * o.size) + o.move + vec2(mark.x, mark.z);
  vLine = vec2(mark.x, mark.z) + local;
  p = warp(p, o);
  vLetter = i;
  vAlpha = o.alpha;
  gl_Position = screen(place(p));
}`;

export const letterFragment = (cast) => `${common}
flat in float vLetter;
in vec2 vField;
in vec2 vLocal;
in vec2 vLine;
in float vAlpha;
out vec4 outColor;
uniform float uPass;
${gate}
// Everything a cast knows about a pixel of its letters.
struct Ink {
  vec2 p;     // ems on the line: 0..uLine.x, baseline at 0
  vec2 q;     // ems from the middle of this letter
  float d;    // ems from the edge, positive inside
  float n;    // across the stroke, -1..1 (beyond +-1 outside it)
  float s;    // ems along the stroke from where a pen would start
  float i;    // letter number
  float at;   // 0..1 along the line
  float len;  // stroke length of this letter
  float aa;   // width of one pixel in ems
};
vec4 field(vec2 at) { return texture(uInk, at * 72. / vec2(textureSize(uInk, 0))); }
// Solid ink with a clean edge. grow > 0 thickens it.
float solid(Ink i, float grow) { return sat((i.d + grow) / i.aa + .5); }
// Exponential light outside the edge, 1 at the edge.
float halo(Ink i, float reach) { return exp(-max(0., -i.d) / reach); }
// The pen's progress: 1 where a hand writing all letters in turn has been.
float written(Ink i, float q, float overlap) {
  float n = max(uLine.y, 1.);
  float t = (q * (1. + overlap) - i.i / n * 1.) / max(overlap, 1. / n);
  return smoothstep(0., .05, t * (i.len + .06) - i.s) * step(0.001, t);
}
// Surface direction of a rounded stroke. round 0 = flat with a bevelled edge.
vec3 relief(Ink i, float rounded) {
  float e = .018;
  vec2 g = vec2(field(vField + vec2(e, 0)).x - field(vField - vec2(e, 0)).x,
                field(vField - vec2(0, e)).x - field(vField + vec2(0, e)).x) / (2. * e);
  float slope = mix(1. - ramp(0., .035, i.d), abs(i.n) / sqrt(max(.05, 1. - i.n * i.n * .92)), rounded);
  return normalize(vec3(-g * slope, 1.));
}
// Direction from this pixel to the nearest light in the picture.
vec3 lamp(Ink i) { return normalize(vec3(uLamp - (i.p - vec2(uLine.x * .5, .32)), 2.4)); }
float shine(vec3 normal, vec3 light, float power) { return pow(max(0., dot(normal, normalize(light + vec3(0, 0, 1)))), power); }
${cast.lib ?? ''}
${cast.under ?? 'vec4 under(Ink i) { return vec4(0, 0, 0, .62 * halo(i, .1)) * uTake.w; }'}
${cast.body}
void main() {
  vec4 f = field(vField);
  vec4 mark = letter(vLetter);
  Ink i = Ink(vLine, vLocal, f.x, f.y, f.z, vLetter, vLine.x / max(uLine.x, .001), mark.w,
              max(length(vec2(dFdx(vField.x), dFdy(vField.x))), length(vec2(dFdx(vField.y), dFdy(vField.y)))));
  vec4 c = uPass < .5 ? under(i) : body(i);
  // Let nothing end in a straight line at the border of the letter's plate.
  vec2 far = min(vec2(1.05), max(vec2(0), .4 + vec2(i.d)) / .1);
  outColor = clamp(c, 0., 4.) * min(1., far.x) * vAlpha * gate();
}`;

export const moteVertex = (cast) => `${common}
layout(location = 0) in vec4 a0;
layout(location = 1) in vec4 a1;
out vec4 vColor;
flat out float vKind;
flat out vec2 vSpin;
struct Mote {
  vec2 home;   // its place in a letter, ems on the line
  vec2 p;      // set this: ems on the line
  float n, s;  // across and along the stroke at home
  float i;     // letter number
  float at;    // 0..1 along the line
  float id;    // 0..1, evenly spread
  vec2 rnd;    // two more, 0..1
  float size;  // css pixels at 1280 x 720
  vec4 color;  // straight colour and opacity
  float kind;  // passed to sprite()
  float angle; // of the sprite
  float far;   // 0 = on the line, 1 = p is in stage units (-1..1, y up) instead
};
${cast.mote}
void main() {
  float id = (float(gl_VertexID) + .5) / float(${cast.motes ?? 0});
  vec4 mark = letter(a1.x);
  Mote m = Mote(a0.xy, a0.xy, a0.z, a0.w, a1.x, a0.x / max(uLine.x, .001), id, a1.zw, 1.6, vec4(1), 0., 0., 0.);
  mote(m);
  vec2 css = mix(place(m.p), (vec2(m.p.x, -m.p.y) * .5 + .5) * uStage.xy, m.far);
  gl_Position = screen(css);
  float size = m.size * max(.7, uStage.y / 720.) * uStage.z;
  // A grain smaller than a pixel dims instead of flickering.
  float px = max(size, 1.5);
  vColor = vec4(m.color.rgb, m.color.a * min(1., size / px));
  vKind = m.kind;
  vSpin = vec2(cos(m.angle), sin(m.angle));
  gl_PointSize = vColor.a < .003 ? 0. : px;
  if (vColor.a < .003) gl_Position = vec4(9);
}`;

export const moteFragment = (cast) => `${common}
in vec4 vColor;
flat in float vKind;
flat in vec2 vSpin;
out vec4 outColor;
${gate}
// uv is -1..1. Return coverage in .a and tint in .rgb.
${cast.sprite ?? 'vec4 sprite(vec2 uv, float kind) { return vec4(1, 1, 1, exp(-3.4 * dot(uv, uv)) * step(dot(uv, uv), 1.)); }'}
void main() {
  vec2 uv = vec2(gl_PointCoord.x, 1. - gl_PointCoord.y) * 2. - 1.;
  uv = vec2(uv.x * vSpin.x + uv.y * vSpin.y, uv.y * vSpin.x - uv.x * vSpin.y);
  vec4 c = sprite(uv, vKind);
  float a = c.a * vColor.a * gate();
  outColor = vec4(c.rgb * vColor.rgb * a, a * ${cast.solidMotes ? '1.' : '0.'});
}`;

export const quad = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1., 0, 1); }`;

// Paint all 32 strands: the mean of the scene plus 64 weighted patterns.
export const sheet = `#version 300 es
precision highp float;
precision highp sampler2D;
precision highp sampler2DArray;
uniform sampler2DArray uPatterns;
uniform sampler2D uCodes;
uniform float uScale[128];
out vec4 outColor;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  int row = at.x / 16;
  ivec2 spot = ivec2(at.x % 16, at.y);
  vec3 v = texelFetch(uPatterns, ivec3(spot, 0), 0).rgb * uScale[0];
  int count = textureSize(uCodes, 0).x;
  for (int i = 0; i < count; i++) {
    vec4 w = texelFetch(uCodes, ivec2(i, row), 0);
    for (int j = 0; j < 4; j++) {
      int k = i * 4 + j + 1;
      v += texelFetch(uPatterns, ivec3(spot, k), 0).rgb * uScale[k] * w[j];
    }
  }
  float r = v.x + v.y, b = v.x + v.z;
  outColor = clamp(vec4(r, (v.x - .25 * r - .16 * b) / .59, b, v.x), 0., 1.);
}`;

// The same for PGN7: fields that choose between three colours of the strand,
// so a border stays sharp however softly the patterns blend.
export const crispSheet = `#version 300 es
precision highp float;
precision highp sampler2D;
precision highp sampler2DArray;
uniform sampler2DArray uPatterns;
uniform sampler2D uCodes;
uniform float uScale[128];
out vec4 outColor;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  int row = at.x / 16;
  vec2 spot = vec2(float(at.x % 16) + .5, gl_FragCoord.y) / vec2(16., 48.);
  int fields = textureSize(uPatterns, 0).z, texel = -1;
  vec4 v = vec4(0), w = vec4(0);
  for (int k = 0; k < fields; k++) {
    if (k % 4 == 0) w = texelFetch(uCodes, ivec2(++texel, row), 0);
    v += textureLod(uPatterns, vec3(spot, float(k)), 0.) * uScale[k] * w[k % 4];
  }
  vec3 share = exp(4. * (v.xyz - max(v.x, max(v.y, v.z))));
  share /= share.x + share.y + share.z;
  vec3 color = vec3(.5 * v.w);
  for (int k = 0; k < 9; k++) {
    int i = fields + k;
    color[k % 3] += share[k / 3] / (1. + exp(-texelFetch(uCodes, ivec2(i / 4, row), 0)[i % 4]));
  }
  color = clamp(color, 0., 1.);
  outColor = vec4(color, dot(color, vec3(.25, .59, .16)));
}`;
