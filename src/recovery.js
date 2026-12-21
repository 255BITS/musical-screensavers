// What to do when the graphics fail. One broken scene is skipped, a lost
// WebGL context is rebuilt when the browser returns it, and Canvas takes
// over while we wait or when failures keep coming.

// True on the last of `limit` failures within `span` milliseconds.
export function strikes(limit = 3, span = 60000) {
  let times = [];
  return (now) => {
    times = times.filter((t) => now - t < span);
    times.push(now);
    return times.length >= limit;
  };
}

// Double the wait while failures continue. Start over after a quiet spell.
export function backoff(first = 1000, longest = 60000) {
  let last = -Infinity,
    delay = 0;
  return (now) => {
    delay = now - last > delay + longest ? first : Math.min(longest, delay * 2 || first);
    last = now;
    return delay;
  };
}

// Own the visible canvas and whichever renderer is drawing on it. `canvas`
// already has the WebGL context `gl`. It keeps that context for life, so
// Canvas 2D draws on a clone and the original returns with the context.
// With `isolate` off (QA), any WebGL exception falls back at once.
export function graphics({
  canvas,
  gl,
  accelerated,
  theater,
  paper,
  frameQueue,
  isolate = true,
  now = () => performance.now(),
}) {
  const surface = canvas;
  const banned = new Set();
  const failures = strikes(),
    losses = strikes(),
    wait = backoff();
  let renderer, queue;
  let flat = false,
    waiting = false,
    dead = false,
    since = 0,
    elapsed = 0,
    retryAt = 0;

  function show(next) {
    if (next === canvas) return;
    canvas.replaceWith(next);
    canvas = next;
  }
  function drop() {
    const old = renderer;
    renderer = queue = undefined;
    try {
      old?.dispose?.();
    } catch (error) {
      console.error(error);
    }
  }
  // Canvas 2D is not rebuilt on every frame if it cannot draw either.
  function stumble(error) {
    console.error(error);
    drop();
    retryAt = now() + wait(now());
  }
  // Each new renderer starts its own show at time zero.
  function sketch() {
    drop();
    show(canvas.cloneNode(false));
    flat = true;
    since = elapsed;
    try {
      renderer = paper(canvas);
    } catch (error) {
      stumble(error);
    }
  }
  function unlisten() {
    surface.removeEventListener('webglcontextlost', lost);
    surface.removeEventListener('webglcontextrestored', restored);
  }
  function abandon() {
    dead = true;
    waiting = false;
    unlisten();
    sketch();
  }
  function suspend() {
    if (waiting) return;
    waiting = true;
    sketch();
  }
  function lost(event) {
    if (losses(now())) {
      console.warn('Midwinter keeps losing WebGL. Staying on Canvas.');
      if (!waiting) return abandon();
      dead = true;
      unlisten();
    } else {
      // Without this the browser never offers the context again.
      event.preventDefault();
      suspend();
    }
  }
  function restored() {
    if (dead || !waiting) return;
    waiting = false;
    build();
  }
  function build() {
    drop();
    show(surface);
    flat = false;
    since = elapsed;
    for (;;) {
      try {
        renderer = theater(surface, { banned, failed });
        queue = frameQueue(gl);
        return;
      } catch (error) {
        console.error(error);
        if (gl.isContextLost()) return suspend();
        const name = error?.scene;
        if (!isolate || !name || banned.has(name) || failures(now())) break;
        console.warn('Midwinter skips the scene', name);
        banned.add(name);
      }
    }
    abandon();
  }
  // An exception from the running theater, during a draw or idle warmup.
  function recover(error) {
    for (;;) {
      console.error(error);
      if (gl.isContextLost()) return suspend();
      const name = error?.scene;
      if (!isolate || !name || failures(now())) break;
      console.warn('Midwinter skips the scene', name);
      try {
        if (renderer.reject(name)) return;
      } catch (next) {
        error = next;
        continue;
      }
      break;
    }
    abandon();
  }
  function failed(error) {
    if (!flat && renderer) recover(error);
  }

  if (accelerated) {
    surface.addEventListener('webglcontextlost', lost);
    surface.addEventListener('webglcontextrestored', restored);
    build();
  } else {
    dead = true;
    sketch();
  }
  return {
    get renderer() {
      return renderer;
    },
    get frameRate() {
      return renderer?.frameRate || 30;
    },
    ready: () => !queue || queue.ready(),
    submitted: () => queue?.submitted(),
    resize: () => renderer?.resize(),
    music: () => renderer?.music(),
    // True when a picture was drawn.
    draw(t, music, displayTime) {
      elapsed = t;
      if (!renderer) {
        if (now() < retryAt) return false;
        sketch();
      }
      while (renderer) {
        try {
          renderer.draw(t - since, music, displayTime);
          return true;
        } catch (error) {
          if (flat) stumble(error);
          else recover(error);
        }
      }
      return false;
    },
  };
}
