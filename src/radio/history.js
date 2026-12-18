import * as T from 'three';

// A circular texture, one row per 30 Hz sample, shared between the
// history visualizations. It contains twelve magnitudes, never PCM.
export function attachHistory(w) {
  const tex = new T.DataTexture(w.meter.history, 12, 128, T.RedFormat, T.FloatType);
  w.uniforms.historyMap = { value: tex };
  w.uniforms.headRow = { value: 0 };
  w.uniforms.historyBlend = { value: 0 };
  w.updates.push((_, fraction) => {
    w.uniforms.headRow.value = w.meter.head;
    w.uniforms.historyBlend.value = fraction;
    tex.needsUpdate = true;
  });
  w.dispose = () => tex.dispose();
}
export const history = `
  uniform highp sampler2D historyMap;
  uniform int headRow;
  uniform float historyBlend;
  float ago(int column,int delay){
    return texelFetch(historyMap,ivec2(column,(headRow-delay)&127),0).r;
  }
  float historyAt(float column,int delay){
    int k=int(clamp(column,0.,11.));
    float a=ago(k,delay),b=ago(min(k+1,11),delay);
    return mix(a,b,smoothstep(0.,1.,fract(column)));
  }
  // Keep the crest on the same display clock as the camera. Never wrap
  // from the oldest sample straight back to the newest one.
  // Pass the current value straight to the line lights. Carry the height
  // across three rows to avoid folding a ridge in a single analysis tick.
  float movingHistory(float column,float delay,out float energy){
    float where=clamp(delay+1.-historyBlend,0.,127.);
    int i=int(where);
    vec4 rows=vec4(historyAt(column,i),historyAt(column,min(i+1,127)),
                   historyAt(column,min(i+2,127)),historyAt(column,min(i+3,127)));
    vec3 curve=mix(rows.xyz,rows.yzw,fract(where));
    energy=curve.x;
    return dot(curve,vec3(.47,.35,.18));
  }
`;
