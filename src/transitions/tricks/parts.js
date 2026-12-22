// Parts that several tricks share.

// Small copies of both pictures with mipmaps, so that a tile a few pixels
// wide shows the average of its picture and does not sparkle. LOD 0 is 1024
// texels across the whole frame, whatever its shape.
export const albumSize = 1024;
export const albumGLSL = /* glsl */ `
uniform sampler2D oldAlbum,newAlbum;
vec3 wasSoft(vec2 uv,float lod){return textureLod(oldAlbum,clamp(uv,0.,1.),max(lod,0.)).rgb;}
vec3 willSoft(vec2 uv,float lod){return textureLod(newAlbum,clamp(uv,0.,1.),max(lod,0.)).rgb;}
// The live picture while it is large, its small copy when it shrinks.
float shrunk(float lod){
  float native=log2(${albumSize}./(height*aspect.x));
  return smoothstep(0.,1.,lod-max(native+.1,-.7));
}
vec3 wasAt(vec2 uv,float lod){
  float k=shrunk(lod);
  return k<=0.?was(uv):mix(was(uv),wasSoft(uv,lod),k);
}
vec3 willAt(vec2 uv,float lod){
  float k=shrunk(lod);
  return k<=0.?will(uv):mix(will(uv),willSoft(uv,lod),k);
}
`;
export function album(kit) {
  const { T } = kit;
  const options = {
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
    magFilter: T.LinearFilter,
  };
  const pages = [0, 1].map(() => kit.buffer(albumSize, albumSize, options));
  const image = { value: null };
  const copy = kit.pass(
    `uniform sampler2D image;
    void main(){
      const float o=.25/${albumSize}.;
      gl_FragColor=vec4(.25*(textureLod(image,st+vec2(-o,-o),0.).rgb+textureLod(image,st+vec2(o,-o),0.).rgb+
        textureLod(image,st+vec2(-o,o),0.).rgb+textureLod(image,st+vec2(o,o),0.).rgb),1.);
    }`,
    { image }
  );
  return {
    uniforms: { oldAlbum: { value: pages[0].texture }, newAlbum: { value: pages[1].texture } },
    update(prev, next) {
      image.value = prev.texture;
      copy(pages[0]);
      image.value = next.texture;
      copy(pages[1]);
    },
  };
}

// The last four beats as seconds since each one struck. A trick can send a
// ripple out from every one of them. An old beat has a large age.
export const beatsGLSL = /* glsl */ `
uniform vec4 beats;
`;
export function beats() {
  const struck = [-99, -99, -99, -99];
  const uniform = { value: struck.map(() => 99) };
  let armed = true;
  return {
    uniforms: { beats: uniform },
    listen(pass, first) {
      if (first) {
        struck.fill(-99);
        armed = true;
      }
      const hit = pass.sound[3];
      if (armed && hit > 0.32 && pass.age - struck[0] > 0.24) {
        struck.pop();
        struck.unshift(pass.age);
        armed = false;
      } else if (hit < 0.26) armed = true;
      struck.forEach((t, i) => (uniform.value[i] = pass.age - t));
    },
  };
}

// Start gently, hold one speed, stop gently. `a` is the share of each end.
export const glideGLSL = /* glsl */ `
float glide(float x,float a){
  x=clamp(x,0.,1.);
  float v=1./(1.-a);
  if(x<a)return .5*v*x*x/a;
  if(x>1.-a)return 1.-.5*v*(1.-x)*(1.-x)/a;
  return v*(x-.5*a);
}
`;
