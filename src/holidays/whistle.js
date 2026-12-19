// One treble stroke travels across the clearing. The beak opens
// first. The nearer ear catches the note before the other one. The
// hat tips over the raised ear and settles back under its own weight.
export function whistle(stroke, cue = {}) {
  cue.call = 0.32 * stroke.at(2, 0) + 0.68 * stroke.part(2, 0.04, 0);
  cue.fan = stroke.part(2, 0.27, 0.17);
  cue.right = stroke.part(2, 0.32, 0);
  cue.left = stroke.part(2, 0.51, 0.5);
  cue.listen = stroke.part(2, 0.86, 0) - stroke.part(2, 1, 0.5);
  cue.tip = 0.17 * (cue.right - cue.left) - 0.106 * cue.listen;
  return cue;
}
