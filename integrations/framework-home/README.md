# Framework Home playback

In **Music**, choosing **Soundbar** on the TV or laptop sends the shared queue to the paired Bazzite player. The stream appears in the system mixer as **Framework Home**. Choosing **This browser** on the laptop keeps the audio on the laptop. Select **Soundbar** to run the light show on the TV while controlling the queue from the laptop.

In the [Bazzite TV app](https://github.com/255BITS/framework-home/tree/main/bazzite), **Screensaver** follows the calendar. Choose **Music visuals** or press **Y** for the non-holiday rotation. Y also switches from a running holiday and skips within the rotation. B closes the viewer without stopping playback. While the general collection plays, the TV launcher requests a temporary idle hold from Steam. It also publishes an expiry time in the local screensaver folder. A second Steam viewer reads that time once and honors a current general session. Closing the viewer releases the hold, and a missing or expired time leaves holiday selection to the calendar.

## Now Playing

Both entry points show a particle title when the song starts and occasionally during playback. Each scene writes it in its own typeface and material. The controls dim after a few seconds without input. The D-pad brings back the title and moves the selection in one press. A light follows the playback position. The line stays bright after the buttons dim. Markings on the played section follow the music. Use the D-pad and A or OK to play, pause, favorite or trash the current recording. When idle, press A to see a song before starting it. Trash initially selects Cancel. B backs out of the prompt. A change of source or track cancels the prompt. Open **Music → Deleted → Restore** to bring a song back.

The paired TV adapter uses the same [callbacks](../../PLAYER.md) as the standalone player. The TV owns the buttons, reads its own audio clock or the current Soundbar clock, and looks up the exact Shared track identifier. A matching title alone never enables a library edit. The iframe sends only visual cues. The host checks the frame and origin before animating its controls. It loads `alphabets.bin`, `faces.bin` and `grafts.bin` from `assets/transport` once on the paired TV. If one is unavailable, a simpler title is drawn and the next launch tries again.

## Install or update

Use the current [Framework Home](https://github.com/255BITS/framework-home) checkout and its [paired TV instructions](https://github.com/255BITS/framework-home/blob/main/docs/bazzite.md). [PR #2](https://github.com/255BITS/framework-home/pull/2) added the paired player. [PR #3](https://github.com/255BITS/framework-home/pull/3) added particle alphabets and scene controls. [PR #4](https://github.com/255BITS/framework-home/pull/4) added title choreography and idle dimming. [PR #5](https://github.com/255BITS/framework-home/pull/5) added controls for the eight scenes in Afterimages. [PR #6](https://github.com/255BITS/framework-home/pull/6) added Lightwriting, its lighting and motion networks and the larger alphabet. [PR #7](https://github.com/255BITS/framework-home/pull/7) adds Gravity, the string that remembers earlier notes and the optional optical response from the viewer.

Update the paired TV dashboard assets on the Framework, including the entire `transport` directory with `cast/`. Keep the three `.bin` archives and the matching JavaScript together. On Bazzite, use the current launcher including `screensaver.py`, install [Midwinter Express 1.12 or later](../../INSTALL.md) and reopen the Steam tile once. The launcher checks which buttons the file supports. The viewer opts in to [two small optical responses](../../PLAYER.md#embed-the-controls-beside-an-isolated-renderer). This lets passing letters bend the scenery without sending any track details into the frame. The browser on a laptop has no screensaver controls.

[Soundbar PR #1](https://github.com/255BITS/framework-home/pull/1) includes the session audio route, the Sendspin clock adapter and the private timing controls. Install `soundbar.py` and `soundbar_clock.py` together with the matching service and environment. On Bazzite, verify that `spin-env/bin/sendspin audio-devices list` includes `pipewire`. Update the player between songs and preserve its private pairing directory and volume settings.

The player uses the PipeWire session device with no physical output pinned. The dashboard leaves its output to the session too. Bazzite decides where playback goes. The meter follows the active output without changing it. A fixed physical device could bypass the application mixer and make the music invisible to a visualizer.

During a song, compare the selected output to the running streams.

```sh
pactl get-default-sink
pactl list short sinks
pactl list short sink-inputs
```

The [original patch](session-output.patch) is archived for Framework Home commit `89458221f065acb191bb528b0a67116530359491`. Current installations include those routing changes.
