import { unpack, survey, excerpt } from './excerpt.js';

const clock = (t) => {
  const minutes = Math.floor(t / 600);
  return minutes + ':' + ((t - minutes * 600) / 10).toFixed(1).padStart(4, '0');
};

export function localMusic(menu, clips, refresh, pause) {
  const byId = (id) => document.getElementById(id);
  const bar = document.querySelector('.song');
  const picker = byId('file');
  const message = byId('local');
  const cue = byId('cue');
  const canvas = byId('whole');
  const c = canvas.getContext('2d');
  const windowLabel = byId('window');
  const slot = String(clips.length);
  const browse = new Option('Choose a song…', 'browse');
  const selected = new Option('My excerpt', slot);
  menu.add(browse);
  let song,
    wave,
    version = 0,
    current = menu.value,
    pending;
  function paint() {
    const t = +cue.value;
    const length = wave.last + 30;
    c.clearRect(0, 0, canvas.width, canvas.height);
    c.fillStyle = '#21413e';
    c.fillRect((t / length) * canvas.width, 0, Math.max(3, (30 / length) * canvas.width), canvas.height);
    for (const [i, amp] of wave.bars.entries()) {
      const h = 1 + amp * 56;
      const x = (i * length) / canvas.width;
      c.fillStyle = x >= t && x < t + 30 ? '#afffea' : '#777387';
      c.fillRect(i, 30 - h / 2, 1, h);
    }
    const handle = (t / length) * canvas.width;
    c.fillStyle = '#ffffff';
    c.fillRect(handle, 0, 2, canvas.height);
    c.fillRect(Math.min(canvas.width - 2, handle + (30 / length) * canvas.width), 0, 2, canvas.height);
    windowLabel.textContent = clock(t) + ' – ' + clock(t + 30);
    cue.setAttribute('aria-valuetext', windowLabel.textContent);
  }

  function choose() {
    clearTimeout(pending);
    pending = null;
    bar.hidden = menu.value !== slot;
    current = menu.value;
    if (!bar.hidden) {
      paint();
      clips[slot] = excerpt(song, +cue.value);
    }
    refresh();
  }
  async function open(file) {
    if (!file) return;
    pause();
    const id = ++version;
    message.textContent = 'Reading your song on this device…';
    try {
      const track = await unpack(file);
      if (id !== version) return;
      song = track;
      wave = survey(track);
      byId('track').textContent = track.name;
      menu.add(selected, browse);
      menu.value = slot;
      cue.max = String(wave.last);
      cue.value = String(wave.cue);
      cue.disabled = !wave.last;
      choose();
      message.textContent = '';
    } catch {
      if (id === version) message.textContent = 'Could not read this song. Try an MP3 or WAV file.';
    }
  }
  picker.onchange = () => open(picker.files[0]);
  menu.onchange = () => {
    message.textContent = '';
    version++;
    if (menu.value !== 'browse') return choose();
    menu.value = current;
    picker.value = '';
    picker.click();
  };
  byId('forget').onclick = () => {
    version++;
    selected.remove();
    message.textContent = '';
    picker.value = '';
    byId('track').textContent = '';
    song = wave = null;
    clips.pop();
    menu.value = '0';
    choose();
    menu.focus();
  };
  cue.oninput = () => {
    pause();
    paint();
    clearTimeout(pending);
    // Moving the window stays immediate. Measure the preceding song and
    // run inference once the listener pauses or releases the handle.
    pending = setTimeout(choose, 90);
  };
  cue.onchange = () => {
    if (!bar.hidden && pending) choose();
  };
  addEventListener('dragover', (e) => e.preventDefault());
  addEventListener('drop', (e) => {
    e.preventDefault();
    open(e.dataTransfer.files[0]);
  });
}
