# Add a player to Musical Screensavers

The song title forms from particles. Play and Pause share the largest object. The heart and bin appear when your player supports them. A moving light follows the song clock. You can operate the same buttons as they transform into railcars, jellyfish, koi, spiral shells and other pieces of each scene.

Watch for a name at the start of a track, then on occasional musical accents. Each scene writes it in its own typeface and material, from neon tubing to burning letters. Long titles continue in short phrases. The full name stays available to assistive technology even while the particles are gone.

The selected control gets the brightest light. Leave the controls alone for just over three seconds and they start dimming. After about five seconds only faint buttons remain. The bottom line stays bright whenever the player supplies position and duration. Its star follows the playback clock. A passing phrase sends a wave out from the part of the scene it touched. Moving the pointer brings the buttons back. Navigate to recall the title too. The first press still takes effect, and a trash confirmation stays readable until you choose.

![Fifteen scenes with the same actions inside different objects, from railcars to jellyfish](previews/player-buttons.jpg)

## Follow the beat

Try **Jellyfish** and **Octopus** with a track that leaves a little room between the drums and the melody. Bass squeezes the bell. The long and short threads take different cues. On the octopus, follow a bend all the way from the base of one arm to the suckers at its tip. The next arm to move depends on what just played. The flow continues while the controls change shape. The [listening notes for all 53 scenes](https://github.com/255BITS/musical-screensavers/blob/v1.14.0/training/antiphon.md#listening-notes) point out the smaller details, from the train’s suspension to the tips of a manta’s fins.

To see the timing change on its own, choose **Antiphon** in the lab and play the *Overtones* excerpt. The two little diagrams show how strongly each of eight arms receives the bass, mids and treble. On the right the new network takes each note as if it followed a rest. Drag along the rows under either picture to find where each arm picked up a note. The diagrams appear only in the lab. [See how this works](https://github.com/255BITS/musical-screensavers/blob/v1.14.0/training/antiphon.md).

Look along a title when a note lands. The bass and middle voices travel from opposite ends of the line. The treble opens out from its centre. The same travelling waves catch the edges of the picture behind it. Each scene has its own places for the notes to start. If the scene changes, the next picture picks up the notes already in flight.

In the [offline lab](https://github.com/255BITS/musical-screensavers/releases/download/v1.14.0/crossings-lab.html), choose **Overtones** as both the view and the music. Switch **Bass** off and on near 1.25 seconds to see exactly what the kick changes. The buttons in this view only change the picture. The soundtrack stays the same.

## Try the controls

When music is audible, the played section remembers up to 192 short impressions. Bass strikes reach down and treble reaches up. A scene change can turn those same notes from bubbles into facets. Skipping a section leaves a gap. Switching tracks or closing the player clears the marks. No waveform or listening log is saved.

![One passage on six different strings](previews/gravity-string.png)

[Download the offline player](https://github.com/255BITS/musical-screensavers/releases/download/v1.14.0/now-playing.html) and open it in a browser. It starts paused with seven original scores. Press **Space** to start *Overtones*. The six movement titles share a single favorite and playback position. No account or server is needed.

| Action | Controller in Framework Home | Keyboard |
| --- | --- | --- |
| Choose a control | D-pad or left stick | Arrows or Tab |
| Activate it | A or OK | Enter |
| Play or pause from anywhere in the row | Select the largest symbol and press A | Space or the play/pause media key |
| Switch to the gallery or advance a scene | Y | Y |
| Cancel a trash prompt | B or Back | Escape |

On the paired TV, **B** or **Back** outside the prompt closes the viewer and leaves playback alone. When idle, press **A** once to preview a title, then **A** again to start. Framework Home follows TV playback, the soundbar or its group, including music started on a laptop. Choose the output on the Music page. Favorite and trash change the same Shared library as Music. Trash starts on **Cancel**. To reverse a removal, open **Music → Deleted → Restore**. A change of recording or source cancels a pending confirmation. An unrecognized recording gets playback controls only.

In the offline example, press **N** for the next track or drop audio files on the animation. The heart lasts for this session. Trash removes a queue entry and **Z** brings it back. Original files stay untouched. Reloading resets the demo.

Steam's automatic idle screen still closes on input. Use Framework Home's **Screensaver** or **Music visuals** for the interactive paired version. The audio meter provides levels. Track titles, playback position and edit permissions come from the player.

## Use your own callbacks

Start in the extracted installer directory or the project root. This command uses Node's standard library and the prebuilt `standalone.html`. Choose a new output name on each run.

```sh
node tools/attach-player.mjs examples/playlist.js my-player.html --media
```

Open `my-player.html` and choose audio files. The [playlist example](examples/playlist.js) uses the browser's audio element for transport. Copy the example and replace its functions to use another player.

With `--media`, `Midwinter.musicMeter(sampleRate)` supplies the [local stereo meter](examples/meter.mjs). It measures the same twelve bands, three broad envelopes, level, beat and edge as the Bazzite meter. It adds power from both channels so sounds panned wide stay visible. Only the player's output goes to the meter. It never opens a microphone.

Pass arrays of floating-point samples to `meter.read(left, right, end)`. The window contains `meter.size` samples up to but excluding `end` and advances by `meter.hop`. With mono audio, use the same array for both channels. The returned array contains the 18 controls for `spectrum()` and is reused on every call. Use `.slice()` to keep a frame. Call `meter.reset()` between tracks. At 24 kHz, the window and hop are exactly 1,024 and 512 samples. Other rates use the nearest power-of-two window and a similar hop duration.

The smallest adapter needs three functions. This one plays an audio file served next to a self-hosted viewer.

```js
const player = new Audio('./song.mp3')
player.preload = 'metadata'

const disconnect = window.Midwinter.connect({
  read() {
    return {
      id: 'song-1',
      title: 'Afterglow',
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

The snapshot needs a stable string or numeric `id`, a `title` and a boolean `playing`. Supply `position` and `duration` in seconds to move the light. If either is missing or invalid, the name and controls still work. The title is the only track text shown. Optional `artist` and `output` fields remain available to callbacks. Use `source` as a stable player or room identifier. `ready: true` describes an idle song preview.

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

A host that already owns its player can import `mountPlayer` from [controls.js](src/transport/controls.js). Copy the [transport directory](src/transport/) including `cast/`, the [alphabet archive](models/letterpress/alphabets.bin), the [typefaces](models/faces/faces.bin) and the [title materials](models/grafts/grafts.bin) together, preserving the paths below. Mount into a positioned element over the animation. Supply the same provider as above. The host handles audio metering and key events in this arrangement.

```js
import { mountPlayer, warmPlayer } from './src/transport/controls.js'
import { installAlphabet } from './src/transport/press.js'
import { installFaces, installGrafts } from './src/transport/cast/archive.js'

warmPlayer() // optional, evaluates common symbols during idle time
const archives = {
  'letterpress/alphabets.bin': installAlphabet,
  'faces/faces.bin': installFaces,
  'grafts/grafts.bin': installGrafts
}
for (const [path, install] of Object.entries(archives)) {
  fetch(new URL('./models/' + path, import.meta.url))
    .then(async response => {
      if (response.ok) install(new Uint8Array(await response.arrayBuffer()))
    })
    .catch(() => { /* a simpler title is drawn without this file */ })
}
const controls = mountPlayer(container, provider)
function onKey(event) {
  const key = event.key === 'Tab' && event.shiftKey ? 'Shift+Tab' : event.key
  if (controls.key(key, event.repeat)) event.preventDefault()
}
window.addEventListener('keydown', onKey)
// After verifying a frame's origin and source, call controls.scene(event.data).
// When closing, remove the key listener and call controls.destroy().
```

If the host handles a separate shortcut, call `controls.wake()` on that press to restore the buttons. Pass `true` to request the song name too. `controls.key()` does this for navigation and playback. Playback updates and scene changes leave the idle timer alone.

The [player builder](tools/attach-player.mjs) includes the three archives and all 84 lettering and motion networks for local and self-hosted players. Calling `Midwinter.connect()` directly on a bare `standalone.html` uses its smaller onboard set of 40. The installed Steam `index.html` reads its weights from a separate file before it starts, so it stays within the 8 MiB viewer limit. Its automatic idle mode has no song metadata. A script which calls `connect()` as the page loads needs the standalone file. A custom host can preload the archive once and keep it across sessions on that page. Without it, the player uses a trained particle brush and local text shaping. The [PGF2 archive](https://github.com/255BITS/musical-screensavers/blob/v1.14.0/training/letterpress.md) supplies 222 characters for the music titles and 94 for prompts. The reader also accepts the original PGF1 archive. The brush handles the remaining characters and keeps joining scripts together. Install fonts covering your song titles on the viewing device. Preload the archive before mounting when possible. If it takes longer than 650 ms of active drawing to arrive, the current player keeps using the brush until it closes. The next player can use the loaded archive.

The scene cue can include a `strings` field with 108 bytes of wave samples. Forward it with the rest of the cue. Hosts without that field can still use the same controls and title renderer. No additional callbacks are required.

Keep the [transport files](src/transport/) together when updating a host. The title reads the picture’s colours from a 32 × 18 sample and follows a 64 × 10 map of the transition. The viewer can also send a waterline and reserve space for a seasonal greeting. The [lighting and lettering networks](https://github.com/255BITS/musical-screensavers/blob/v1.14.0/training/lightwriting.md) operate in the player, so it can draw a line across two scenes without handing the song name to the viewer. The same callbacks and focused buttons remain active throughout.

For a separate trusted player page, the optional third argument to `mountPlayer` lets the letters bend the image they touch. The renderer advertises `refraction === 1` on a scene cue. Route only its 16-byte optical reply to that same frame. For example, with an iframe called `viewer` and its trusted origin in `origin`, replace the mount and scene forwarding above with this code.

```js
let optics = false
const controls = mountPlayer(container, provider, lens => {
  if (optics && lens instanceof Uint8Array && lens.buffer.byteLength === 16 && lens.length === 16) {
    viewer.contentWindow.postMessage({ type: 'midwinter-wake', lens }, origin)
  }
})
function receive(event) {
  if (event.source !== viewer.contentWindow || event.origin !== origin) return
  if (event.data?.type !== 'midwinter-scene') return
  optics = event.data.refraction === 1
  controls.scene(event.data)
}
window.addEventListener('message', receive)
// Remove this listener when the viewer closes.
```

The [two optical responses](src/refraction.js) fade out within 235 ms of the last packet. The player builder wires this up internally. The play, pause, favorite and trash callbacks are identical in all three versions.

The paired Framework Home host uses this path. It accepts scene names, bounded numbers and small typed arrays only from the current viewer frame. The frame receives no song IDs, library credentials or edit commands. `controls.refresh()` reads the latest snapshot immediately. The component also checks it about five times a second.
