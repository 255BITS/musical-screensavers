import { instrument } from './art.js';

// Self-contained so the same component can run in a local HTML player or in
// the trusted host of a sandboxed visualizer. No third-party icons or fonts.
const style = `
:host {display:block;position:absolute;inset:0;pointer-events:none;z-index:2;
  color:white;user-select:none;overflow:hidden;text-align:left;letter-spacing:normal;
  font:500 10px/1.2 DM,system-ui,sans-serif;--night:#080e1f;}
*,*::before,*::after {box-sizing:border-box}
[hidden] {display:none!important}
.veil {position:absolute;inset:auto 0 0;height:23em;pointer-events:none;
  background:linear-gradient(to top,rgba(3,7,19,.90),rgba(3,7,19,.72) 36%,rgba(3,7,19,.53) 58%,rgba(3,7,19,0));}
.deck {--tone:#9ef0ff;--flare:#b1bfff;--round:50%;position:absolute;bottom:0;left:50%;
  transform:translateX(-50%);width:100%;height:18.5em;opacity:1;animation:arrival .68s ease-out;}
@keyframes arrival{from{opacity:0;translate:0 .55em}}
canvas {width:100%;height:100%;position:absolute;inset:0;pointer-events:none}
.row {position:absolute;bottom:10.1em;left:14.4em;right:6.4em;display:flex;align-items:center;
  transform:translateY(50%);gap:3.8em;text-shadow:0 .15em .6em #01050e;}
.song {flex:auto;min-width:0;overflow:hidden;white-space:nowrap;padding:.25em 0;line-height:1.25;}
h2 {margin:0;font:630 3.75em/1.26 DM,system-ui,sans-serif;letter-spacing:-.035em;width:max-content;
  max-width:none;white-space:nowrap}
.details {display:flex;align-items:baseline;margin-top:.3em;font-size:1.85em;gap:.63em;}
.artist {white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#f1f4fa;}
.source {display:flex;align-items:center;font-size:.78em;color:var(--tone);letter-spacing:.06em;
  font-weight:660;white-space:nowrap;text-transform:uppercase;gap:.72em}
.artist:not([hidden])+.source::before{content:'';height:.3em;width:.3em;border-radius:50%;background:currentColor}
.time {width:10em;text-align:center;flex:none;font-variant-numeric:tabular-nums;}
.number{display:block;font-size:3.25em;letter-spacing:-.04em;line-height:1.13;font-weight:560;}
.caption {display:block;font-size:1.35em;letter-spacing:.12em;font-weight:670;color:var(--tone);
  text-transform:uppercase;margin-top:.34em}
.actions,.choices {display:flex;align-items:center;gap:2.1em;pointer-events:auto;cursor:default}
button {appearance:none;font:inherit;display:grid;place-items:center;position:relative;
  border:1px solid color-mix(in srgb,var(--tone) 53%,transparent);
  background:color-mix(in srgb,var(--night) 59%,transparent);color:#fff;
  border-radius:var(--round);cursor:pointer;padding:0;margin:0;
  width:5.65em;height:5.65em;outline:0;transition:color .23s,background-color .23s,box-shadow .2s;}
.toggle {width:6.8em;height:6.8em;margin-right:.85em;border-radius:50%;color:var(--night);
  background:linear-gradient(143deg,white -15%,var(--tone) 90%);border:0;}
button:hover,button:focus-visible,.picked{box-shadow:0 0 0 .32em #091326,0 0 0 .56em white,0 0 1.65em .51em #08122399;}
.favorite[aria-pressed=true] {color:#ffacc6;background:#40172bdb;border-color:#ffa4c6;}
[aria-pressed=true] .heart {fill:currentColor}
[aria-busy=true] .waiting::after {content:'';position:absolute;inset:-.87em;border-radius:50%;
  border:.22em solid transparent;border-top-color:var(--tone);border-left-color:var(--flare);
  animation:waiting 1s linear infinite;}
@keyframes waiting{to{transform:rotate(1turn)}}
button.trash:hover,button.trash.picked,button.trash:focus-visible {color:#ffbec3}
button svg{width:2.66em;height:2.66em;display:block;pointer-events:none}
.toggle svg{width:3.3em;height:3.3em;}
[aria-busy=true] .waiting svg{opacity:.72}
.notice, .ask {position:absolute;left:50%;transform:translateX(-50%);max-width:90%;
  border-radius:1em;text-align:center;background:rgba(7,13,30,.96);color:#fafcff;}
.notice {bottom:1.7em;min-width:12em;z-index:4;pointer-events:none;font-size:1.82em;
  width:max-content;padding:.67em 1em;}
.veil:not([hidden])~.notice {bottom:9.1em;}
.ask {pointer-events:auto;cursor:default;width:47em;top:46%;transform:translate(-50%,-50%);
  padding:2.65em 2.8em;border-radius:2em;border:1px solid #ffffff50;box-shadow:0 1.1em 5em #0007;
  max-height:92%;overflow:auto;z-index:3;}
.ask strong {display:block;font-size:2.45em;line-height:1.1;letter-spacing:-.015em;}
.target {font-size:2.15em;font-weight:560;margin:.72em 0 .46em;color:#b9e7ff;overflow-wrap:anywhere}
.note {font-size:1.65em;line-height:1.38;color:#dae3f5;margin:.4em 0 1.6em;}
.choices {justify-content:center;gap:2.3em}
.choices button {font-weight:640;border-radius:2em;border-color:#8291a8;background:#243345;
  width:auto;height:auto;min-width:7.7em;padding:.72em 1em;font-size:1.7em;--tone:white;}
.choices .confirm {color:#250d16;background:#ffb3bd;border:1px solid #ffacbe}
.choices .picked,.choices button:focus-visible,.choices button:hover{box-shadow:0 0 0 .15em #091326,0 0 0 .29em white}
.compact .veil {height:30em}
.compact .deck {height:24em;}
.compact .row {left:2.5em;right:2.5em;bottom:0;top:0;transform:none;display:grid;
  grid-template-columns:1fr auto;grid-template-rows:12.8em 7em;column-gap:1em;row-gap:.6em;}
.compact .song {margin-left:8em;grid-column:1/3;}
.compact h2 {font-size:2.98em}
.compact .details{font-size:1.7em;}
.compact .time{width:auto;justify-self:start;}
.compact .number{font-size:2.86em}
.compact .caption{font-size:1.16em}
.compact .actions{gap:1.75em;}
.compact .toggle {margin-right:.6em;}
@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
`;

const icons = {
  play: '<path fill="currentColor" stroke="currentColor" stroke-linejoin="round" d="M6.6 4.7Q6.6 3.3 8 4L20 11.2Q21.4 12 20 12.8L8 20Q6.6 20.7 6.6 19.3Z"/>',
  pause:
    '<g fill="currentColor"><rect x="5" y="4" width="5" height="16" rx="1.5"/><rect x="14" y="4" width="5" height="16" rx="1.5"/></g>',
  heart:
    '<path d="M12 20.5C10 18.9 2.5 13.6 2.5 8.2A5.2 5.2 0 0 1 12 5.4a5.2 5.2 0 0 1 9.5 2.8c0 5.4-7.5 10.7-9.5 12.3Z"/>',
  trash:
    '<path d="M3.7 6.4h16.6M9.2 6V4.1A1.1 1.1 0 0 1 10.3 3h3.4a1.1 1.1 0 0 1 1.1 1.1V6M5.5 6.5l.95 13A1.7 1.7 0 0 0 8.15 21h7.7a1.7 1.7 0 0 0 1.7-1.5l.95-13M10 10v7M14 10v7"/>',
};
const icon = (name) =>
  '<svg aria-hidden="true" viewBox="0 0 24 24" class="' +
  name +
  '" stroke="currentColor" fill="none" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.85">' +
  icons[name] +
  '</svg>';

const html = `<style>${style}</style><div class="layout">
  <div class="veil" hidden></div>
  <section class="deck" aria-label="Now playing" hidden>
    <canvas aria-hidden="true"></canvas>
    <div class="row">
      <div class="song" aria-live="polite" aria-atomic="true">
        <h2 dir="auto"></h2>
        <div class="details"><span class="artist" dir="auto"></span><span class="source"></span></div>
      </div>
      <div class="time" role="timer"><span class="number"></span><span class="caption"></span></div>
      <div class="actions" role="group" aria-label="Music controls">
        <button type="button" class="toggle" aria-label="Play">${icon('play')}${icon('pause')}</button>
        <button type="button" class="favorite" aria-label="Favorite">${icon('heart')}</button>
        <button type="button" class="trash" aria-label="Trash song">${icon('trash')}</button>
      </div>
    </div>
  </section>
  <div class="notice" role="status" hidden></div>
  <section class="ask" role="alertdialog" aria-modal="true" aria-labelledby="question" aria-describedby="target note" hidden>
    <strong id="question">Move song to trash?</strong>
    <p id="target" class="target" dir="auto"></p>
    <p id="note" class="note"></p>
    <div class="choices">
      <button type="button" class="cancel">Cancel</button>
      <button type="button" class="confirm">Move to trash</button>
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
  if (node.title === value) return;
  node.setAttribute('aria-label', value);
  node.title = value;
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
  const art = instrument(get('canvas'), strip);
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
    marquee,
    animation,
    lastFrame = -Infinity,
    lastRead = -Infinity;

  function say(message) {
    clearTimeout(hideTimer);
    text(notice, message);
    notice.hidden = false;
    hideTimer = setTimeout(() => {
      notice.hidden = true;
    }, 3000);
  }

  function fitTitle() {
    marquee?.cancel();
    const overflow = title.offsetWidth - get('.song').clientWidth;
    if (overflow <= 1 || reduced.matches) return;
    const ms = (1000 * overflow) / 39;
    const duration = ms + 3900;
    marquee = title.animate(
      [
        { transform: 'translateX(0)' },
        { transform: 'translateX(0)', offset: 2500 / duration },
        { transform: 'translateX(-' + overflow + 'px)', offset: (ms + 2500) / duration },
        { transform: 'translateX(-' + overflow + 'px)' },
      ],
      { duration, iterations: Infinity, direction: 'alternate', easing: 'linear' }
    );
  }

  function resize() {
    if (closed || !current) return;
    const { width: w, height: h } = host.getBoundingClientRect();
    if (!w || !h) return;
    const compact = (w < 710 && h > 350) || (w < 800 && h >= w);
    const scale = compact
      ? Math.min(1.12, w / 385, h / 420)
      : Math.min(w / 1030, h / 540, Math.max(0.81, w / 1280));
    host.style.fontSize = 10 * scale + 'px';
    get('.layout').classList.toggle('compact', compact);
    strip.style.maxWidth = compact ? '68em' : '146em';
    const deck = strip.getBoundingClientRect(),
      button = toggle.getBoundingClientRect();
    art.resize({
      compact,
      scale,
      width: deck.width / scale,
      height: deck.height / scale,
      play: {
        x: (button.x + button.width / 2 - deck.x) / scale,
        y: (button.y + button.height / 2 - deck.y) / scale,
      },
    });
    fitTitle();
    lastFrame = -Infinity;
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
    text(get('.target'), [song.title, song.artist].filter(Boolean).join(' · '));
    text(get('.note'), provider.trashNote || 'This will remove the song from your library.');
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
    current = item?.id != null && item.title ? { ...item } : null;
    if (pending && (!sameTrack(pending, current) || current.canTrash === false)) {
      dismiss(true);
      say('Song changed. Nothing was removed.');
    }
    if (!current) {
      progress = null;
      if (before) {
        strip.hidden = get('.veil').hidden = true;
        marquee?.cancel();
        pick(toggle, false);
      }
      return;
    }
    const s = current,
      playing = !!s.playing;
    const heart = typeof provider.favorite === 'function' && s.canFavorite !== false;
    const bin = typeof provider.trash === 'function' && s.canTrash !== false;
    const resizeNeeded =
      !before ||
      favorite.hidden === heart ||
      trash.hidden === bin ||
      s.title !== before.title ||
      !!s.ready !== !!before.ready;
    if (!before) strip.hidden = get('.veil').hidden = false;
    if (before && title.textContent !== s.title && !reduced.matches) {
      get('.song').animate(
        [
          { opacity: 0.45, translate: '0 3px' },
          { opacity: 1, translate: '0' },
        ],
        { duration: 400, easing: 'ease-out' }
      );
    }
    text(title, s.title);
    const artist = get('.artist');
    text(artist, s.artist || '');
    artist.hidden = !s.artist;
    text(
      get('.source'),
      [s.ready ? 'Ready' : !playing ? 'Paused' : '', s.output].filter(Boolean).join(' · ') || 'Now playing'
    );
    if (!before || playing !== !!before.playing) {
      label(toggle, playing ? 'Pause' : 'Play');
      get('svg.play').style.display = playing ? 'none' : '';
      get('svg.pause').style.display = playing ? '' : 'none';
    }
    if (favorite.hidden === heart) favorite.hidden = !heart;
    if (trash.hidden === bin) trash.hidden = !bin;
    label(favorite, s.favorite ? 'Remove from favorites' : 'Add to favorites');
    if (!before || !!s.favorite !== !!before.favorite) {
      favorite.setAttribute('aria-pressed', String(!!s.favorite));
      if (s.favorite && sameTrack(before, s) && !reduced.matches) {
        get('.heart').animate([{ scale: 0.88 }, { scale: 1.2 }, { scale: 1 }], {
          duration: 360,
          easing: 'ease-out',
        });
      }
    }
    label(trash, 'Trash song');
    if (selection.hidden) pick(toggle, !!root.activeElement || selection.classList.contains('picked'));
    if (get('.time').hidden !== !!s.ready) get('.time').hidden = !!s.ready;
    const q = fraction(s);
    if (!sameTrack(before, s) || !playing || progress == null || q == null || Math.abs(progress - q) > 0.035)
      progress = q;
    text(get('.number'), q == null ? (s.live ? 'Live' : '—') : Math.ceil(100 - q * 100 - 1e-8) + '%');
    text(get('.caption'), q == null ? (s.live ? 'stream' : 'remaining') : 'remaining');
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
        if (!closed) say(song.favorite ? 'Removed from favorites' : 'Added to favorites');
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
    if (!current || closed) return false;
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
      art.draw(now, progress, current.playing, reduced.matches);
      lastFrame = now;
    }
    animation = requestAnimationFrame(tick);
  }
  root.addEventListener('pointerdown', () => {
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
      pick(button);
      activate(button);
    }
  });
  root.addEventListener('focusin', (event) => {
    if (choices().includes(event.target) && selection !== event.target) pick(event.target, false);
  });
  const watch = new ResizeObserver(resize);
  watch.observe(host);
  document.fonts?.ready.then(resize);
  update();
  animation = requestAnimationFrame(tick);
  return {
    key,
    scene: art.scene,
    refresh: update,
    destroy() {
      closed = true;
      watch.disconnect();
      marquee?.cancel();
      clearTimeout(hideTimer);
      cancelAnimationFrame(animation);
      host.remove();
    },
  };
}
