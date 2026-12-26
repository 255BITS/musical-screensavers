import { smooth } from './random.js';
import { verseIndex } from './score.js';

// The program and the verse generator choose the words and the musical
// phrase they land on. Both renderers keep the same recent-line veto.
const greetings = {
  wishes: [
    ['Under the', 'Northern Lights'],
    ['Across the', 'Ice'],
    ['Beneath the', 'Winter Moon'],
    ['Over the', 'Lake'],
    ['A sky full of', 'Stars'],
  ],
  railway: [
    ['Northbound', 'Midwinter Express'],
    ['Over the', 'Mountain Pass'],
    ['Northbound', 'At Midnight'],
    ['Through the', 'Pines'],
    ['Across the', 'Valley'],
  ],
};
const christmasDay = {
  wishes: [
    ['Merry', 'Christmas'],
    ['Christmas', 'Night'],
    ['Under the', 'Northern Lights'],
    ['Across the', 'Ice'],
  ],
  railway: [
    ['Home for', 'Christmas'],
    ['Northbound', 'Christmas Express'],
    ['Over the', 'Mountain Pass'],
    ['Christmas', 'Night'],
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
      span = (lake ? 9.8 : 8.7) + 1.4 * v[6];
      // Over the lake the words wait until the sleigh has climbed out of the picture.
      onset = lake
        ? 0.354 * span + 14.8 + 0.1 * (duration - 31) + 0.6 * v[9]
        : duration - 5.92 + 0.75 * v[9];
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
