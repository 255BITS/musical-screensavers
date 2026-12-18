// A local adapter for Midwinter. Run with tools/attach-player.mjs --media.
// Drop audio files, press N for the next track, Y for the next scene, Z to undo.
// A queue removal never modifies a file. Reloading clears all session edits.
const tracks = globalThis.exampleTracks ?? [];
const removed = [];
const audio = new Audio();
audio.preload = 'metadata';
let current, context, tap;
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
  tap?.reset();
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
    const source = context.createMediaElementSource(audio);
    source.connect(context.destination);
    tap = listen(source);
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
  return tap?.read() ?? null;
}

function listen(source) {
  const { sampleRate } = context;
  const meter = window.Midwinter.musicMeter(sampleRate);
  // Leave the play path untouched. Upmix mono only on the meter branch,
  // then keep left and right separate as on the Bazzite playback sink.
  const stereo = context.createGain();
  stereo.channelCount = 2;
  stereo.channelCountMode = 'explicit';
  const split = source.connect(stereo).connect(context.createChannelSplitter(2));
  const span = Math.min(32768, meter.size * 4);
  const taps = [0, 1].map((i) => {
    const node = context.createAnalyser();
    node.fftSize = span;
    split.connect(node, i);
    return node;
  });
  const left = new Float32Array(span);
  const right = new Float32Array(span);
  let head, levels;
  return {
    reset() {
      head = levels = null;
      meter.reset();
    },
    read() {
      // A slow display may skip several 512-sample hops. Recover the
      // intervening attacks from the analyser's rolling PCM window.
      const tail = Math.round(context.currentTime * sampleRate);
      if (head == null || head < tail - span + meter.size) head = tail;
      if (head <= tail) {
        taps[0].getFloatTimeDomainData(left);
        taps[1].getFloatTimeDomainData(right);
        for (; head <= tail; head += meter.hop) levels = meter.read(left, right, span + head - tail);
      }
      return levels;
    },
  };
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
      title: current.chapters?.findLast(([time]) => time <= audio.currentTime)?.[1] ?? current.title,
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
