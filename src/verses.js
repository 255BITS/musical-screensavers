import { smooth } from './random.js';
import { verseIndex } from './score.js';

// The program and the verse generator choose the words and the musical
// phrase they land on. Both renderers keep the same recent-line veto.
const greetings = {
  wishes: [
    ['All is', 'Bright'],
    ['Under the', 'Northern Lights'],
    ['Make a', 'Wish'],
    ['A little', 'Christmas Magic'],
    ['Let it', 'Snow'],
    ['Silent', 'Night'],
    ['Peace on', 'Earth'],
    ['Winter', 'Wonderland'],
    ['A sky full of', 'Stars'],
  ],
  railway: [
    ['Next stop', 'Christmas'],
    ['All aboard', 'Midwinter Express'],
    ['Northbound', 'At Midnight'],
    ['Special delivery', 'North Pole'],
    ['Home for', 'Christmas'],
  ],
};
const christmasDay = {
  wishes: [
    ['Merry', 'Christmas'],
    ['Comfort and', 'Joy'],
    ['Joy to', 'the World'],
    ['A Christmas', 'Wish'],
    ['Peace on', 'Earth'],
  ],
  railway: [
    ['Home for', 'Christmas'],
    ['Special delivery', 'Just for You'],
    ['All aboard', 'the Christmas Star'],
    ['Next stop', 'Christmas Morning'],
    ['A very merry', 'Christmas'],
  ],
};

export function winterVerse(scene, edition) {
  const lake = scene === 'wishes';
  const festive = edition?.name === 'musicbox';
  const lines = (festive ? christmasDay : greetings)[scene];
  let previous, current, hand, onset, span;
  function read(t, age, duration, v) {
    if (hand !== v) {
      hand = v;
      const choices = lines.filter((p) => p !== current && p !== previous);
      previous = current;
      current = choices[verseIndex(v, choices.length)];
      span = (lake ? 17.3 : 13.64) + 2.967 * v[6];
      // Over the lake the words wait until the sleigh has climbed out of the picture.
      onset = lake
        ? 0.354 * span + 11.6 + 0.1 * (duration - 31) + 0.6 * v[9]
        : duration - 6.31 + 1.384 * v[9];
    }
    const q = (age - onset) / span + 0.412;
    return {
      q,
      words: current.join(' '),
      writingAt: t + (0.266 - q) * span,
      opensAt: onset - 0.354 * span,
      endsAt: onset + 0.364 * span,
      cover: smooth(0.068, 0.186, q) * (1 - smooth(0.636, 0.771, q)),
    };
  }
  return { read, message: () => ({ heading: current[0], script: current[1] }) };
}
