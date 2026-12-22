// A star with four rays.
export const glimmer = `
  vec2 uv=st*.74;
  float radius2=dot(uv,uv);
  float core=exp(-radius2*75.);
  float spikes=exp(-29.*min(abs(uv.x),abs(uv.y)))*exp(-4.*sqrt(radius2));
  float halo=.052*exp(-radius2*4.)+.29*exp(-radius2*21.);
  gl_FragColor=vec4(paint,(core+halo+.45*spikes)*alpha);
`;
