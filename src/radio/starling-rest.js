// Most of what this evening has is only there for a part of it. While there is
// nothing of a thing to see, none of its copies are drawn. Its shader is still
// got ready with the others, so that nothing halts when its time comes.
export function resting(w, mesh, awake) {
  (w.resting ??= []).push([mesh.geometry, mesh.geometry.instanceCount, awake]);
}
export function rouse(w) {
  for (const [geometry, count, awake] of w.resting) geometry.instanceCount = awake() ? count : 0;
}
