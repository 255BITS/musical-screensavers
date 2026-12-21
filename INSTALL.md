# Midwinter Express

To see the animation, open `dist/midwinter-express/standalone.html` in a WebGL2 browser. The browser preview runs in quiet mode. The Steam version can also follow Bazzite's sound output.

Leave **midwinter-express** selected. The regular entry follows the Bazzite machine’s local date. A holiday show can roll over at midnight. Once the music collection starts, it keeps playing until you dismiss it, even if Steam calls the seasonal entry again. Christmas Day, New Year's Day, Groundhog Day, Valentine's Day and the local day of the March equinox each get a full day of their own. The date requires no internet connection. Outside the three-week lead-up to a major holiday, the default is a rotation of 44 music visuals. Christmas takes priority until December 26. Groundhog Day takes over for February 2 only.

## Control your music

In **Framework Home** on the paired Bazzite TV, start either animation and use the **D-pad** to select Play or Pause, Favorite or Trash. **A** or **OK** activates a button. **B** cancels a trash prompt or closes the animation. If the player is idle, press A once to preview a song and again to start. Playback follows the TV or the soundbar, including its group and queues started from a laptop. The title appears briefly and returns with the music. The D-pad recalls it. The buttons dim on their own and respond to the first press. With a track clock the progress line stays visible. Marks on its played section respond to the music and to the arrival and departure of the title.

Update the [Framework Home TV dashboard](https://github.com/255BITS/framework-home/tree/main/bazzite) for the controls. Its Shared library remembers favorites. Trash asks for confirmation and moves the named song to **Deleted** across the house. Restore it from **Music → Deleted**. An unrecognized source can drive the visuals without library access. Steam's own idle screen still dismisses on input.

For an independent player with seven included tracks, download [now-playing.html](https://github.com/255BITS/musical-screensavers/releases/download/v1.14.0/now-playing.html) and open it locally. Press Space to begin. See [PLAYER.md](PLAYER.md) to use your own callbacks or add the optional heart and trash buttons.

## Install in Steam Game Mode

Sign in as the user who runs Steam. Unzip the package and open a terminal in the folder with this file. The prebuilt animation needs no npm installation or internet access. The installer copies a small `index.html` and the `weights-….json` file it reads.

```sh
python3 tools/install.py
```

Open **Steam → Settings → Customization → Screensaver**. Choose **midwinter-express** under **User Created** and select **Preview**. Use your normal idle timeout. Press a controller button or Escape to leave.

In the paired Framework Home TV app on Bazzite, choose **Screensaver** in the left rail to start it immediately. Back or B returns to the dashboard. Reopen the Steam tile once after installing or updating the launcher. With the current launcher, later HTML updates load the next time you choose **Screensaver**.

Choose **Music visuals** or press **Y** in Framework Home to skip the holidays for this session. Press **Y** during a holiday to switch to the collection or during a visual to advance to the next one. A scene change takes a few seconds. Pressing **Y** while the images are changing queues one more skip. The next regular launch follows the calendar. Use the updated Framework Home launcher with version 1.5 or later of the saver to keep Steam’s own holiday viewer from covering an open music show. Only the paired TV gets these controls. In a browser preview of the local file, the Y key works too.

## Let the lights follow the music

This optional helper requires Python 3.10 or newer, PipeWire's PulseAudio interface, `pactl`, `parec`, `libfftw3f.so.3` and the Bazzite `gamescope-session-plus@ogui-steam.service` user unit.

```sh
python3 tools/audio-install.py
systemctl --user is-active midwinter-audio.service
```

Start music before or during the saver. The helper checks the active playback output while the saver is open. It never requests a microphone. The latest levels stay in one local file. The helper never saves audio samples or changes the output or volume. Any audio routed through the monitored Bazzite output can move the scene.

If the scene stays quiet, run `pactl list short sink-inputs` in a terminal while a song plays. Music played on another device needs to reach Bazzite. For Framework Home, choose **Play on → Soundbar** from the TV or laptop. **This browser** on a laptop plays only there. Direct hardware output can bypass the system mixer.

## Update or remove

The installer leaves a different existing HTML file or an edited weights file untouched. To update a known previous version, use `python3 tools/install.py --previous OLD_SHA256` with the digest of the previous installation. Run `python3 tools/audio-install.py` again to update the meter from the previous release and restart it. It leaves edited files alone. For a meter from any other version, remove it with the matching package before installing the new one.

Keep the animation and stop audio response by running the first command below. To remove everything, first select a different screensaver in Steam, then run both commands from the matching release.

```sh
python3 tools/audio-install.py --remove
python3 tools/install.py --remove
```

Both HTML files include Three.js and ParticleGAN license notices. The source, Framework Home integration notes, preview films and original scores are in [Musical Screensavers](https://github.com/255BITS/musical-screensavers).
