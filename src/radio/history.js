import * as T from 'three';

// A circular texture, one row per 30 Hz sample, shared between the
// history visualizations. It contains twelve magnitudes, never PCM.
export function attachHistory(w) {
  const tex = new T.DataTexture(w.meter.history, 12, 128, T.RedFormat, T.FloatType);
  w.uniforms.historyMap = { value: tex };
  w.uniforms.headRow = { value: 0 };
  w.updates.push(() => {
    w.uniforms.headRow.value = w.meter.head;
    tex.needsUpdate = true;
  });
  w.dispose = () => tex.dispose();
}
export const history = `
  uniform highp sampler2D historyMap;
  uniform int headRow;
  float ago(int column,int delay){
    return texelFetch(historyMap,ivec2(column,(headRow-delay)&127),0).r;
  }
  float historyAt(float column,int delay){
    int k=int(clamp(column,0.,11.));
    float a=ago(k,delay),b=ago(min(k+1,11),delay);
    return mix(a,b,smoothstep(0.,1.,fract(column)));
  }
`;
