# Add a player to Musical Screensavers

One player stays on screen as the scenes change. The illustration, button rims, colors and song ribbon follow the animation. The buttons themselves stay under your thumb. Play and pause share one button. The number is **percent remaining** in the song. A marker on the ribbon shows elapsed time.

## Try the controls

[Download the offline player](https://github.com/255BITS/musical-screensavers/releases/download/v1.7.0/now-playing.html) and open it in a browser. It starts paused with three original scores. No account or server is needed.

| Action | Controller in Framework Home | Keyboard |
| --- | --- | --- |
| Choose a control | D-pad or left stick | Arrows or Tab |
| Activate it | A or OK | Enter |
| Play or pause from anywhere in the row | Select the large circle and press A | Space or the play/pause media key |
| Switch to the gallery or advance a scene | Y | Y |
| Cancel a trash prompt | B or Back | Escape |

On the paired TV, **B** or **Back** outside the prompt closes the viewer and leaves playback alone. When idle, press **A** once to see a song and the selected output, then **A** again to start. Framework Home can show **This TV**, the **Soundbar** or its group, including music sent to the soundbar from a laptop. Favorite and trash change the same Shared library as Music. Trash starts on **Cancel**. To reverse a removal, open **Music → Deleted → Restore**. A change of recording or source cancels a pending confirmation. An unrecognized recording gets playback controls only.

In the offline example, press **N** for the next track or drop audio files on the animation. The heart lasts for this session. Trash removes a queue entry and **Z** brings it back. Original files stay untouched. Reloading resets the demo.

Steam's automatic idle screen still closes on input. Use Framework Home's **Screensaver** or **Music visuals** for the interactive paired version. The audio meter provides levels. Track titles, playback position and edit permissions come from the player.

## Use your own callbacks

Start in the extracted installer directory or the project root. This command uses Node's standard library and the prebuilt HTML. Choose a new output name on each run.

```sh
node tools/attach-player.mjs examples/playlist.js my-player.html --media
```

Open `my-player.html` and choose audio files. The [playlist example](examples/playlist.js) uses the browser's audio element for transport and a local Web Audio analyser for the meter. It reads only the music you supply. Copy the example and replace the functions to use another player.

The smallest adapter needs three functions. This one plays an audio file served next to a self-hosted viewer.

```js
const player = new Audio('./song.mp3')
player.preload = 'metadata'

const disconnect = window.Midwinter.connect({
  read() {
    return {
      id: 'song-1',
      title: 'Afterglow',
      artist: 'Studio session',
      position: player.currentTime,
      duration: player.duration,
      playing: !player.paused,
    }
  },
  play: () => player.play(),
  pause: () => player.pause(),
})
```

Save the script as `adapter.js`. To run it on your own site, substitute the exact site origin, including any nondefault port. Serve `show.html` and `song.mp3` there.

```sh
node tools/attach-player.mjs adapter.js show.html --origin=https://player.example
```

| Option | Effect |
| --- | --- |
| No options | Use a local file and start in the music gallery. |
| `--calendar` | Start on the local calendar. Y still opens the gallery. |
| `--media` | Also allow local blob and data audio URLs, as used by dropped files. |
| `--origin=https://player.example` | Run the adapter on a top-level page at exactly that HTTP or HTTPS origin. Use the site's own endpoints for requests. |

Only attach trusted, self-contained JavaScript. The tool embeds that code, recalculates the script hash, removes the TV capability markers and writes a separate copy. It leaves the installed Steam viewer alone. The page allows same-origin requests. Keep private keys and permission checks on the server. Use your server's usual authentication and request protections.

### Player contract

Call `window.Midwinter.connect(provider)` once per player. It returns a disconnect function. A later connection replaces the previous one. `window.Midwinter.next()` acts like Y. An old disconnect function cannot tear down a newer connection.

| Function | What to supply |
| --- | --- |
| `read()` | A synchronous snapshot or `null` to hide the row. For a remote player, keep a local snapshot updated by events or polling. |
| `play(song)`, `pause(song)` | Start or pause the indicated recording. Update the snapshot when the player acknowledges the change. |
| `favorite(song, wanted)` | Optional. Set the saved state to the requested boolean. |
| `trash(song)` | Optional. Runs only after explicit confirmation of the named track. |
| `spectrum()` | Optional synchronous array of six normalized values in bass, mid, high, beat, level and edge order. Append twelve low-to-high band levels for greater detail. |

The snapshot needs a stable string or numeric `id`, a `title` and a boolean `playing`. Supply `position` and `duration` in seconds. The percentage rounds up until the end and clamps to 0–100%. Missing or invalid timing displays a dash or **Live** when `live` is true. Use `artist` and `output` for display and `source` for the stable player or room identifier. `ready: true` describes an idle song preview.

The heart and bin appear independently when the matching function exists. Return the current `favorite` state. Set `canFavorite: false` or `canTrash: false` per recording to hide an action. Set `provider.trashNote` and `provider.trashed` to explain the scope of removal and how to recover a track.

```js
// Add these methods to the same provider when your library supports them.
async function favorite(song, wanted) {
  await library.setFavorite(song.id, wanted)
  await refreshSnapshot()
}
async function trash(song) {
  await library.moveToTrash(song.id)
  await refreshSnapshot()
}
```

Actions may return promises. Reject with a short user-facing error on failure. Use the supplied song ID and source, verify the current recording again at the service and enforce permissions there. The component ignores repeat activations during a save. A second play/pause tap can follow a successful first tap on the same track. Neither Space nor a media key can confirm removal.

### Embed the controls beside an isolated renderer

A host that already owns its player can import `mountPlayer` from [controls.js](src/transport/controls.js). Keep [art.js](src/transport/art.js) and [seals.js](src/transport/seals.js) beside it. Mount into a positioned element over the animation. Supply the same provider as above. The host handles audio metering and key events in this arrangement.

```js
import { mountPlayer } from './src/transport/controls.js'
const controls = mountPlayer(container, provider)
function onKey(event) {
  const key = event.key === 'Tab' && event.shiftKey ? 'Shift+Tab' : event.key
  if (controls.key(key, event.repeat)) event.preventDefault()
}
window.addEventListener('keydown', onKey)
// After verifying a frame's origin and source, call controls.scene(event.data).
// When closing, remove the key listener and call controls.destroy().
```

The paired Framework Home host uses this path. It accepts scene names, bounded numbers and small typed arrays only from the current viewer frame. The frame receives no song IDs, library credentials or edit commands. `controls.refresh()` reads the latest snapshot immediately. The component also checks it about five times a second.
