import { execFileSync } from 'node:child_process';

// All the lab instruments audition the same three seconds. Let the meter
// and the history of the notes settle for four seconds before the cursor.
export function scoreExcerpt(score, name, start, song) {
  const levels = Array.from({ length: 211 }, (_, i) => {
    if (start === null) return Array(18).fill(0);
    const row = score[Math.floor(((start - 4 + i / 30) * 24000) / 512)];
    if (row.length !== 18) throw Error('Expected all twelve bands for ' + name);
    return row;
  });
  const wave =
    start === null
      ? null
      : execFileSync('ffmpeg', [
          '-loglevel',
          'error',
          '-ss',
          String(start),
          '-t',
          '3',
          '-i',
          'build/' + song + '.wav',
          '-af',
          'afade=t=in:d=0.015,afade=t=out:st=2.92:d=0.08',
          '-ac',
          '1',
          '-ar',
          '24000',
          '-acodec',
          'pcm_s16le',
          // Keep the FFmpeg version out of the WAV header. It would
          // change the standalone lab's digest even with identical PCM.
          '-fflags',
          '+bitexact',
          '-f',
          'wav',
          'pipe:1',
        ]);
  const peaks = Array(91).fill(0);
  if (wave) {
    const offset = wave.indexOf('data') + 8;
    if (offset < 8 || wave.length - offset !== 144000) throw Error('Expected 3 seconds of mono PCM16');
    // Piped WAVs have placeholder lengths. Fix them for seeking in local media elements.
    wave.writeUInt32LE(wave.length - 8, 4);
    wave.writeUInt32LE(wave.length - offset, offset - 4);
    for (let i = 0; i < 72000; i++) {
      const j = Math.round(i / 800);
      peaks[j] = Math.max(peaks[j], Math.abs(wave.readInt16LE(offset + i * 2)));
    }
  }
  return {
    name,
    sound: wave ? 'data:audio/wav;base64,' + wave.toString('base64') : '',
    levels,
    peaks: peaks.map((p) => Math.round((p * 1000) / 32768) / 1000),
  };
}
