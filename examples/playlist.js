// A local adapter for Midwinter. Run with tools/attach-player.mjs --media.
// Drop audio files, press N for the next track, Y for the next scene, Z to undo.
// A queue removal never modifies a file. Reloading clears all session edits.
const tracks = globalThis.exampleTracks ?? [];
const removed = [];
const audio = new Audio();
audio.preload = 'metadata';
let current,
  context,
  analyser,
  bins,
  previousLevel = 0;
let serial = tracks.length,
  revision = 0,
  fault = '';

const open = document.createElement('button');
open.textContent = 'Open audio files';
open.style.cssText =
  'position:fixed;left:50%;bottom:16%;transform:translateX(-50%);border:1px solid #d2f9ff88;border-radius:2em;color:white;background:#071735dd;padding:.8em 1.4em;font:600 20px system-ui;cursor:pointer';
document.body.append(open);

function select(track, play = false) {
  revision++;
  audio.pause();
  fault = '';
  previousLevel = 0;
  current = track;
  open.hidden = !!track;
  if (!track) {
    audio.removeAttribute('src');
    audio.load();
    return;
  }
  audio.src = track.url;
  // Selecting again or pausing before the next source buffers can cancel
  // its play() promise. Only a current failure belongs to the player.
  if (play)
    start().catch((error) => {
      if (track === current && error.name !== 'AbortError') fault = 'Unable to play';
    });
}

async function start() {
  if (!current) return;
  const choice = revision;
  fault = '';
  if (!context && !current.score) {
    context = new AudioContext();
    analyser = context.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.65;
    bins = new Uint8Array(analyser.frequencyBinCount);
    context.createMediaElementSource(audio).connect(analyser).connect(context.destination);
  }
  if (context?.state === 'suspended') await context.resume();
  if (choice !== revision) return;
  try {
    await audio.play();
  } catch (error) {
    if (choice === revision && error.name !== 'AbortError') throw error;
  }
}

// Built-in songs have meter data sampled every 512 frames at 24 kHz.
// For dropped files, analyze only this player's output in the browser.
function spectrum() {
  if (!current || audio.paused) return null;
  if (current.score) {
    const index = Math.floor((audio.currentTime * 24000) / 512);
    return current.score[index];
  }
  if (!analyser) return null;
  analyser.getByteFrequencyData(bins);
  const bands = [];
  for (let i = 0; i < 12; i++) {
    const first = Math.round((32 * Math.pow(2, i * 0.75) * 2048) / context.sampleRate);
    const limit = Math.round((32 * Math.pow(2, (i + 1) * 0.75) * 2048) / context.sampleRate);
    let peak = 0;
    for (let j = first; j < Math.min(bins.length, limit); j++) peak = Math.max(peak, bins[j]);
    bands.push((peak / 255) ** 2);
  }
  const mean = (range) => range.reduce((sum, n) => sum + n, 0) / range.length;
  const level = mean(bands);
  const beat = Math.max(0, level - previousLevel) * 6;
  previousLevel = level;
  return [
    mean(bands.slice(0, 3)),
    mean(bands.slice(3, 8)),
    mean(bands.slice(8)),
    beat,
    level,
    beat,
    ...bands,
  ];
}

function next(play = !audio.paused) {
  if (tracks.length) return select(tracks[(tracks.indexOf(current) + 1) % tracks.length], play);
}

function undo() {
  if (!removed.length) return;
  const { song, index } = removed.pop();
  tracks.splice(index, 0, song);
  select(song, !audio.paused);
}

function add(files) {
  const extra = Array.from(files)
    .filter((file) => file.type.startsWith('audio/'))
    .map((file) => ({
      id: 'local-' + ++serial,
      title: file.name.replace(/\.[^.]+$/, ''),
      url: URL.createObjectURL(file),
    }));
  if (!extra.length) return;
  tracks.push(...extra);
  select(extra[0], !audio.paused);
}

open.onclick = () => {
  if (removed.length) return undo();
  const picker = document.createElement('input');
  picker.type = 'file';
  picker.multiple = true;
  picker.accept = 'audio/*';
  picker.onchange = () => add(picker.files);
  picker.click();
};
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => {
  e.preventDefault();
  add(e.dataTransfer.files);
});
addEventListener('keydown', (e) => {
  if (e.altKey || e.metaKey || e.ctrlKey || e.repeat) return;
  if (e.key.toLowerCase() === 'n') next();
  if (e.key.toLowerCase() === 'z') undo();
});
audio.onended = () => next(true);
select(tracks[0]);

window.Midwinter.connect({
  read() {
    if (!current) return null;
    return {
      id: current.id,
      title: current.title,
      artist: current.artist,
      output: fault || 'Local player',
      duration: Number.isFinite(audio.duration) ? audio.duration : current.duration,
      position: audio.currentTime,
      playing: !audio.paused,
      favorite: !!current.favorite,
    };
  },
  play: start,
  pause: () => {
    revision++;
    audio.pause();
  },
  favorite(song, wanted) {
    if (current.id === song.id) current.favorite = wanted;
  },
  trash(song) {
    if (current.id !== song.id) throw Error('Song changed.');
    const index = tracks.indexOf(current);
    removed.push({ song: current, index });
    tracks.splice(index, 1);
    open.textContent = 'Restore last song';
    select(tracks[index] || tracks[0], !audio.paused);
  },
  trashNote: 'Only this local queue will change. Your files stay untouched. Press Z to restore.',
  trashed: 'Removed from queue. Press Z to restore.',
  spectrum,
});
