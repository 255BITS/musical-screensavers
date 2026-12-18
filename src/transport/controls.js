import { instrument } from './art.js';
export { warmPlayer } from './ink.js';

import { lettering, write } from './ink.js';
import { prepareType, edition, wrapLines } from './press.js';

// Browser controls retain the same accessible names, pointer targets and
// focus order while the canvas draws all the visible type and symbols.
const style = `
:host{display:block;position:absolute;inset:0;pointer-events:none;z-index:2;
 user-select:none;overflow:hidden;text-align:left;letter-spacing:normal;font:10px/1 system-ui;}
*,*::before,*::after{box-sizing:border-box}
[hidden]{display:none!important}
.sr, h2{position:absolute;width:1px;height:1px;white-space:nowrap;clip-path:inset(50%);overflow:hidden;margin:0}
.deck{position:absolute;bottom:0;left:50%;width:100%;height:31em;transform:translateX(-50%)}
canvas{width:100%;height:100%;position:absolute;inset:0;pointer-events:none}
.deck[hidden]~canvas{display:none}
.row,.actions,.choices{display:flex;align-items:center}
.row{position:absolute;bottom:5.45em;height:10em;left:14.8em;right:4.7em;gap:4.4em}
.song{flex:1 1 auto;overflow:hidden;min-width:0;height:8.5em}
.actions{gap:1.45em;pointer-events:auto}
button{font:inherit;background:transparent;color:transparent;cursor:pointer;appearance:none;border:0;
 outline:none;position:relative;width:9.2em;height:9.8em;margin:0;padding:0;touch-action:manipulation}
.toggle{width:10.2em}
.notice,.ask{position:absolute;left:50%;transform:translateX(-50%);text-align:center}
.notice{bottom:17.8em;width:60em;max-width:96%;height:8.4em;z-index:4;pointer-events:none;
background:radial-gradient(ellipse,#030b1ff5,rgba(3,11,30,.84) 42%,transparent 73%)}
.ask{pointer-events:auto;cursor:default;top:45%;width:76em;height:40em;max-width:100%;max-height:98%;
 transform:translate(-50%,-50%);z-index:3;isolation:isolate}
.ask::before{content:'';position:absolute;inset:-38% -44%;z-index:-1;
 background:radial-gradient(ellipse,#020714 12%,rgba(3,9,28,.94) 39%,#06152c66 60%,transparent 72%)}
.choices{position:absolute;bottom:7%;left:17%;height:20%;width:66%;gap:10%}
.choices button{height:100%;width:45%}
.compact .deck{height:36em}
.compact .row{height:19.6em;bottom:4.2em;left:2.4em;right:2.4em;display:grid;gap:.65em;grid-template-rows:8.3em 10.65em;grid-template-columns:100%}
.compact .song{margin-left:6.4em}
.compact .actions{justify-content:center;gap:.9em}
.compact .notice{bottom:23.7em}
.compact .ask{height:37em;top:44%}
.compact .choices{width:89%;left:5.5%;gap:10%}
@media (forced-colors: active){button:focus-visible {outline:.2em solid Highlight}}
`;

const html = `<style>${style}</style><div class="layout">
  <section class="deck" aria-label="Now playing" hidden>
    <canvas aria-hidden="true"></canvas>
    <div class="row">
      <div class="song" aria-live="polite" aria-atomic="true"><h2 dir="auto"></h2></div>
      <div class="actions" role="group" aria-label="Music controls">
        <button type="button" class="toggle" aria-label="Play"></button>
        <button type="button" class="favorite" aria-label="Favorite"></button>
        <button type="button" class="trash" aria-label="Trash song"></button>
      </div>
    </div>
  </section>
  <canvas class="score" aria-hidden="true"></canvas>
  <canvas class="glass" aria-hidden="true"></canvas>
  <div class="notice" role="status" hidden><span class="sr"></span><canvas aria-hidden="true"></canvas></div>
  <section class="ask" role="alertdialog" aria-modal="true" aria-labelledby="question" aria-describedby="target note" hidden>
    <strong class="sr" id="question">Trash this song?</strong>
    <p id="target" class="target sr" dir="auto"></p>
    <p id="note" class="note sr"></p>
    <canvas aria-hidden="true"></canvas>
    <div class="choices">
      <button type="button" class="cancel" aria-label="Cancel"><span class="sr">Cancel</span></button>
      <button type="button" class="confirm" aria-label="Move to trash"><span class="sr">Move to trash</span></button>
    </div>
  </section>
</div>`;

export function fraction(song) {
  const { duration, position } = song;
  return Number.isFinite(duration) && duration > 0 && Number.isFinite(position)
    ? Math.max(0, Math.min(1, position / duration))
    : null;
}

function text(node, value) {
  if (node.textContent !== value) node.textContent = value;
}

function label(node, value) {
  if (node.getAttribute('aria-label') !== value) node.setAttribute('aria-label', value);
}

function sameTrack(a, b) {
  return a && b && a.id === b.id && a.source === b.source;
}

// read() returns the player's latest synchronous snapshot or null. Every
// action gets the same snapshot with a stable track id and optional source.
// Player I/O stays in the adapter and can be asynchronous.
export function mountPlayer(parent, provider) {
  for (const name of ['read', 'play', 'pause']) {
    if (typeof provider?.[name] !== 'function') throw new TypeError('Missing player.' + name);
  }
  const host = document.createElement('div');
  host.className = 'midwinter-player';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = html;
  parent.append(host);
  const get = (name) => root.querySelector(name);
  const strip = get('.deck'),
    actions = get('.actions'),
    ask = get('.ask'),
    notice = get('.notice');
  const toggle = get('.toggle'),
    favorite = get('.favorite'),
    trash = get('.trash');
  const cancel = get('.cancel'),
    confirm = get('.confirm'),
    title = get('h2');
  const art = instrument(get('.deck canvas'), get('.score'), get('.glass'));
  const words = lettering();
  const note = provider.trashNote || 'This will remove the song from your library.';
  const captions = 'Trash this song? Cancel Move to trash ' + note;
  let prepared = 0,
    dialogLayout;
  const main = [toggle, favorite, trash];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let current = null,
    pending = null,
    selection = toggle,
    locked = null,
    closed = false;
  let replay = false,
    pressed,
    progress;
  let hideTimer,
    serial = 0,
    scale = 1,
    noticeAt = 0,
    askAt = 0,
    animation,
    lastFrame = -Infinity,
    lastRead = -Infinity;

  // Only human input restores the controls. Clock polls, visual cues and
  // automatic track changes must leave a quiet screen quiet.
  let activeAt = performance.now(),
    recall = 0,
    pointerX,
    pointerY;
  function wake(askForTitle = false) {
    activeAt = performance.now();
    if (askForTitle) recall++;
  }
  function move(event) {
    if (!current || event.pointerType === 'touch') return;
    if (pointerX != null && Math.hypot(event.clientX - pointerX, event.clientY - pointerY) < 5) return;
    pointerX = event.clientX;
    pointerY = event.clientY;
    wake();
  }

  function say(message) {
    clearTimeout(hideTimer);
    text(get('.notice span'), String(message));
    noticeAt = performance.now();
    notice.hidden = false;
    hideTimer = setTimeout(() => {
      notice.hidden = true;
    }, 3000);
  }

  function resize() {
    if (closed) return;
    const { width: w, height: h } = host.getBoundingClientRect();
    if (!w || !h) return;
    const compact = (w < 710 && h > 350) || (w < 800 && h >= w);
    scale = compact
      ? Math.min(1.12, w / 374, h / 400)
      : Math.min(w / 1030, h / 540, Math.max(0.81, w / 1280));
    host.style.fontSize = 10 * scale + 'px';
    get('.layout').classList.toggle('compact', compact);
    strip.style.maxWidth = compact ? '68em' : '156em';
    if (!current) return;
    const deck = strip.getBoundingClientRect();
    function rect(el, center) {
      if (el.hidden) return null;
      const b = el.getBoundingClientRect();
      return {
        x: (b.x - deck.x + (center ? b.width * 0.5 : 0)) / scale,
        y: (b.y + b.height * 0.5 - deck.y) / scale,
        w: b.width / scale,
      };
    }
    art.resize({
      compact,
      scale,
      viewport: { width: w / scale, height: h / scale },
      width: deck.width / scale,
      height: deck.height / scale,
      pad: compact ? 25 : 55,
      song: rect(get('.song'), false),
      buttons: main.map((el) => rect(el, true)),
    });
    lastFrame = -Infinity;
  }

  function messageArt(now) {
    const box = pending ? ask : notice;
    const stage = box.querySelector('canvas');
    const w = stage.clientWidth / scale,
      h = stage.clientHeight / scale;
    if (!w || !h) return;
    const px = Math.min(2, scale * devicePixelRatio);
    const width = Math.round(w * px),
      height = Math.round(h * px);
    if (stage.width !== width || stage.height !== height) {
      stage.width = width;
      stage.height = height;
    }
    const c = stage.getContext('2d');
    c.setTransform(width / w, 0, 0, height / h, 0, 0);
    c.clearRect(0, 0, w, h);
    const t = (now - (pending ? askAt : noticeAt)) * 0.001;
    const small = w < 590;
    const book = art.book ?? !!edition();
    function line(content, em, x, y, span, ink, focus = null, song = false) {
      const job = words(content, song, em, span, ink, em * 0.85, undefined, song ? book : undefined);
      write(c, job, x, y, span, Math.max(0, t) * 1.9 + 1.03, focus === false ? 0.57 : 1, {
        center: true,
        reduce: reduced.matches,
        flow: art.script,
        ink,
      });
      if (focus) {
        const left = x + span / 2;
        const r = Math.min(job.full / 2 + 21, span / 2 - 3);
        c.strokeStyle = ink;
        c.lineWidth = 2.4;
        c.beginPath();
        c.ellipse(left, y + 1, r, em * 0.96, 0, 0, 2 * Math.PI);
        c.stroke();
        c.fillStyle = ink;
        for (const sign of [-1, 1]) {
          c.beginPath();
          c.arc(left + sign * r, y + 1, 4.3, 0, 2 * Math.PI);
          c.fill();
        }
      }
    }
    const subject = pending ? get('.target').textContent : get('.notice span').textContent;
    // Layout only when something changes. Use the same learned advances
    // as the nameplate, including when a new alphabet arrives mid-prompt.
    const key = JSON.stringify([!!pending, subject, w, h, edition(), book]);
    if (dialogLayout?.key !== key) {
      const span = w * (pending ? 0.88 : 0.92);
      const fs = pending ? (small ? 22 : 30) : small ? 17 : 23;
      const size = small ? 17.5 : 22;
      const heading = wrapLines(subject, span / fs, pending ? 3 : 2, !!pending, book);
      const lines = pending ? wrapLines(note, (w * 0.87) / size, 3) : [];
      dialogLayout = { key, span, fs, heading, size, lines };
    }
    const { span, fs, heading, size, lines } = dialogLayout;
    const center = pending ? h * 0.337 : h * 0.49;
    const font = Math.min(fs, (h * (pending ? 0.24 : 0.88)) / (heading.length * 1.21));
    for (let i = 0; i < heading.length; i++) {
      line(
        heading[i],
        font,
        (w - span) / 2,
        center + (i - 0.5 * (heading.length - 1)) * 1.21 * font,
        span,
        '#abf3ff',
        null,
        !!pending
      );
    }
    if (!pending) return;
    line(get('#question').textContent, small ? 31 : 42, 0, h * 0.122, w, '#ffd3aa');
    const body = Math.min(size, (h * 0.216) / (lines.length * 1.23));
    for (let i = 0; i < lines.length; i++) {
      line(
        lines[i],
        body,
        w * 0.065,
        h * 0.58 + (i - 0.5 * (lines.length - 1)) * 1.23 * body,
        w * 0.87,
        '#ccdfff'
      );
    }
    const outer = stage.getBoundingClientRect();
    for (const item of [cancel, confirm]) {
      const b = item.getBoundingClientRect();
      line(
        item === cancel ? 'Cancel' : 'Trash',
        small ? 23 : 28,
        (b.x - outer.x) / scale,
        (b.y + b.height * 0.5 - outer.y) / scale,
        b.width / scale,
        item === cancel ? '#9df8ec' : '#ff8b95',
        selection === item
      );
    }
  }

  function choices() {
    return pending ? [cancel, confirm] : [toggle, favorite, trash].filter((b) => !b.hidden);
  }
  function pick(button, focus = true) {
    selection.classList.remove('picked');
    selection = button;
    if (focus) {
      button.classList.add('picked');
      button.focus({ preventScroll: true });
    }
  }
  function dismiss(lost = false) {
    if (!pending) return;
    ask.hidden = true;
    pending = null;
    strip.inert = false;
    pick(lost ? toggle : trash, !!current);
  }
  function prompt(song) {
    pending = song;
    text(get('.target'), song.title);
    askAt = performance.now();
    text(get('.note'), note);
    strip.inert = true;
    ask.hidden = false;
    notice.hidden = true;
    pick(cancel);
  }

  function update() {
    if (closed) return;
    const before = current;
    let item;
    try {
      item = provider.read();
    } catch {
      if (before) say('Player unavailable.');
    }
    current = item?.id != null && typeof item.title === 'string' && item.title.trim() ? { ...item } : null;
    if (pending && (!sameTrack(pending, current) || current.canTrash === false)) {
      dismiss(true);
      say('Song changed. Nothing was removed.');
    }
    if (!current) {
      progress = null;
      if (before) {
        strip.hidden = true;
        art.clear();
        pick(toggle, false);
      }
      return;
    }
    const s = current,
      playing = !!s.playing;
    const heart = typeof provider.favorite === 'function' && s.canFavorite !== false;
    const bin = typeof provider.trash === 'function' && s.canTrash !== false;
    const resizeNeeded = !before || favorite.hidden === heart || trash.hidden === bin;
    if (!before) strip.hidden = false;
    if (!sameTrack(before, s) || before.title !== s.title) serial++;
    text(title, s.title);
    label(toggle, playing ? 'Pause' : 'Play');
    if (favorite.hidden === heart) favorite.hidden = !heart;
    if (trash.hidden === bin) trash.hidden = !bin;
    label(favorite, s.favorite ? 'Remove from favorites' : 'Add to favorites');
    if (!before || !!s.favorite !== !!before.favorite)
      favorite.setAttribute('aria-pressed', String(!!s.favorite));
    if (selection.hidden) pick(toggle, !!root.activeElement || selection.classList.contains('picked'));
    const q = fraction(s);
    if (!sameTrack(before, s) || !playing || progress == null || q == null || Math.abs(progress - q) > 0.035)
      progress = q;
    if (resizeNeeded) resize();
  }

  async function activate(button) {
    if (closed || !current) return;
    // One extra tap can arrive after play() starts audio but before its
    // promise settles. Honor it only on success, on this same recording.
    if (locked) {
      if (locked === toggle && button === toggle) replay = !replay;
      return;
    }
    if (button === cancel) return dismiss();
    const expected = pending || current;
    update();
    if (!sameTrack(expected, current) || !choices().includes(button)) return;
    const song = current;
    if (button === trash) return prompt(song);
    if (button === confirm) dismiss(true);
    locked = button;
    actions.setAttribute('aria-busy', 'true');
    const target = button === confirm ? trash : button;
    const timer = setTimeout(() => target.classList.add('waiting'), 260);
    try {
      if (button === toggle) {
        if (song.playing) await provider.pause(song);
        else await provider.play(song);
      } else if (button === favorite) {
        await provider.favorite(song, !song.favorite);
        // The heart fills or empties in place. No extra text over the scene.
      } else if (button === confirm) {
        await provider.trash(song);
        if (!closed) say(provider.trashed || 'Song moved to trash');
      }
    } catch (error) {
      replay = false;
      if (!closed) say(error?.message || 'Unable to change playback.');
    } finally {
      locked = null;
      clearTimeout(timer);
      target.classList.remove('waiting');
      actions.removeAttribute('aria-busy');
      update();
      if (replay) {
        replay = false;
        if (!closed && sameTrack(song, current) && current.playing !== song.playing) activate(toggle);
      }
    }
  }

  function key(key, repeat = false) {
    if (closed) return false;
    if (
      !repeat &&
      (key.startsWith('Arrow') ||
        ['Tab', 'Shift+Tab', ' ', 'MediaPlayPause', 'Enter', 'Escape'].includes(key))
    )
      wake(!pending);
    if (!current) return false;
    if (key === 'Escape') {
      if (!pending) return false;
      if (!repeat) dismiss();
      return true;
    }
    const buttons = choices();
    if (key === 'Enter' || key === ' ' || key === 'MediaPlayPause') {
      // A media key must never approve a destructive action.
      if (!repeat && (!pending || key === 'Enter')) {
        if (key === 'Enter') pick(selection);
        activate(key === 'Enter' ? selection : toggle);
      }
      return true;
    }
    const step = ['ArrowLeft', 'ArrowUp', 'Shift+Tab'].includes(key)
      ? -1
      : ['ArrowRight', 'ArrowDown', 'Tab'].includes(key)
        ? 1
        : 0;
    if (!step) return false;
    if (key.endsWith('Tab') && !root.activeElement) {
      pick(step > 0 ? buttons[0] : buttons.at(-1));
      return true;
    }
    const pos = buttons.indexOf(selection) + step;
    const next = key.endsWith('Tab')
      ? (pos + buttons.length) % buttons.length
      : Math.max(0, Math.min(buttons.length - 1, pos));
    pick(buttons[next]);
    return true;
  }

  function tick(now) {
    if (closed) return;
    if (now - lastRead >= 190) {
      update();
      lastRead = now;
    }
    if (current && now - lastFrame >= 1000 / 30 - 1) {
      if (progress != null) {
        const dt = Math.min(0.12, (now - lastFrame) / 1000);
        progress += (fraction(current) - progress) * (1 - Math.exp(-dt * 9));
      }
      art.draw(now, progress, current.playing, reduced.matches, {
        serial,
        activeAt,
        recall,
        prompt: !!pending,
        waitingForPlayer: !!locked,
        title: current.title,
        playing: !!current.playing,
        favorite: !!current.favorite,
        focus: pending ? -1 : main.indexOf(selection),
        waiting: main.findIndex((b) => b.classList.contains('waiting')),
      });
      lastFrame = now;
    }
    if (!ask.hidden || !notice.hidden) messageArt(now);
    else if (current && !trash.hidden && prepared !== edition() && prepareType(captions, false, 1.15))
      prepared = edition();
    animation = requestAnimationFrame(tick);
  }
  window.addEventListener('pointermove', move, { passive: true });
  root.addEventListener('pointerover', (event) => {
    const button = event.target.closest('button');
    if (button && choices().includes(button)) {
      wake(!pending);
      if (!pending) pick(button, false);
    }
  });
  root.addEventListener('pointerdown', () => {
    wake(!pending);
    pressed = current;
  });
  root.addEventListener('pointercancel', () => {
    pressed = null;
  });
  root.addEventListener('click', (event) => {
    event.stopPropagation();
    const start = pressed;
    pressed = null;
    if (event.detail && start && !sameTrack(start, current)) return;
    const button = event.target.closest('button');
    if (button && choices().includes(button)) {
      wake(!pending);
      pick(button);
      activate(button);
    }
  });
  root.addEventListener('focusin', (event) => {
    if (choices().includes(event.target) && selection !== event.target) {
      wake(!pending);
      pick(event.target, false);
    }
  });
  const watch = new ResizeObserver(resize);
  watch.observe(host);
  document.fonts?.ready.then(resize);
  update();
  animation = requestAnimationFrame(tick);
  return {
    key,
    scene: art.scene,
    wake,
    refresh: update,
    destroy() {
      closed = true;
      watch.disconnect();
      art.destroy();
      window.removeEventListener('pointermove', move);

      clearTimeout(hideTimer);
      cancelAnimationFrame(animation);
      host.remove();
    },
  };
}
