# Framework Home playback

In **Music**, choosing **Soundbar** on the TV or a laptop sends the shared queue to the paired Bazzite player. It appears in the PipeWire mixer as **Framework Home**. **This browser** stays on the device running the tab. Use Soundbar for a laptop-controlled light show.

The old player used a physical device name that selected a direct JACK connection on the test machine. The system mixer saw no regular playback stream. This patch uses the PipeWire session PCM with no device target. The dashboard also leaves its output to the session. Volume stays under the player's software control. The patch leaves the system default, other apps, pairing, volume limits and private dashboard permissions alone.

[session-output.patch](session-output.patch) is an optional change to [255BITS/framework-home](https://github.com/255BITS/framework-home) based on commit `89458221f065acb191bb528b0a67116530359491`. It is already installed on the original Bazzite host. The standalone saver works with ordinary Bazzite playback without this integration.

## Reproduce on another paired system

Use the Framework Home checkout with its development environment. Save the absolute path to this patch in `PATCH` before changing directories.

```sh
git apply --check "$PATCH"
git apply "$PATCH"
python -m pytest -q tests/test_soundbar.py tests/test_bazzite.py
```

On the Bazzite player, verify `spin-env/bin/sendspin audio-devices list` includes `pipewire`. With Soundbar idle and ungrouped, back up the current three program files and the installed service file. From the patched Framework Home checkout on that machine run the following as the Steam user.

```sh
p="$HOME/.local/share/framework-home-tv/program"
install -m 600 bazzite/soundbar.py bazzite/dashboard.py bazzite/framework-home-soundbar.service "$p/"
install -m 600 bazzite/framework-home-soundbar.service "$HOME/.config/systemd/user/"
systemctl --user daemon-reload
systemctl --user restart framework-home-soundbar
systemctl --user is-active framework-home-soundbar
```

Relaunch the TV dashboard for its browser setting to take effect. Start a shared song and compare `pactl get-default-sink`, `pactl list short sinks` and `pactl list short sink-inputs`. The Soundbar stream should follow the active session output. To roll back, restore the four backed-up files and repeat the service reload and restart. All private pairing files stay on the paired machine.
