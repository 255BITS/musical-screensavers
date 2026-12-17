// A fixed celestial sphere. Sample the sprite over its footprint so small
// stars don't blink as a camera glides under them.
export const heavens = /* glsl */ `
float pinpoints(vec2 p,float chance){
  vec2 cell=floor(p);
  float k=hash21(cell+salt);
  vec2 q=fract(p)-.14-.72*fract(k*vec2(187.7,344.5));
  float blur=max(length(fwidth(p)),.01);
  float radius=.021+.066*pow(fract(94.1*k),5.);
  float v=radius*radius+.12*blur*blur;
  return step(k,chance)*exp(-dot(q,q)/v)*radius*radius/v;
}
vec3 heavens(vec3 ray){
  vec2 uv=vec2(atan(ray.x,-ray.z),asin(ray.y));
  vec2 p=turn(.59+.31*movement.z)*uv*5.1+salt;
  float v=fbm(p*.82);
  float lane=bell((p.y-salt+2.*v)*.41);
  vec3 haze=mix(vec3(.013,.035,.098),vec3(.164,.047,.13),v);
  float stars=pinpoints(uv*64.,.12)+pinpoints(uv*137.,.094)*.61;
  return vec3(.0017,.003,.009)+haze*(.113+.74*lane)*v*v
    +mix(vec3(.5,.74,1.),vec3(1.,.79,.51),sat(1.8*v-.4))*stars;
}
`;
