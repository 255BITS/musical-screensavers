# Musical Screensavers

Watch a bass note pull the bell of a jellyfish in. The long ribbons catch up, then a cymbal combs through the fine threads. When the octopus takes over, the music passes from arm to arm.

[![Eight scenes in Antiphon, from the jellyfish to the moonlit koi pond](previews/antiphon.jpg)](https://github.com/255BITS/musical-screensavers/releases/download/v1.14.0/antiphon.mp4)

**[Watch Antiphon · 61 seconds](https://github.com/255BITS/musical-screensavers/releases/download/v1.14.0/antiphon.mp4)** · **[Try the offline player](https://github.com/255BITS/musical-screensavers/releases/download/v1.14.0/now-playing.html)** · [Download the Steam installer](https://github.com/255BITS/musical-screensavers/releases/download/v1.14.0/midwinter-express-1.14.0.zip) · [Explore transitions](#crossings)

Open the downloaded player and press **Space** to hear *Overtones*, the recording in this film. The same [networks that move the picture](training/overtones.md) played the stereo harmony on this track. Drop in a song of your own and listen for a fast run, a pause, then the first note after the break. [Antiphon](training/antiphon.md) learns how far to move on each one. Your audio plays unchanged.

<details>
<summary>See what a bass note, a middle note and a high note move</summary>

Follow the koi across the first row. The bass bends their tails, the melody cups the fins, and the treble sends rings across the surface. In the next row the pupil, fibres and outer edge of the iris answer separately. The colours mark where the picture changed with the camera held still.

![Six motion studies showing the response to bass, midrange and treble in the pond, iris, octopus, piano, jellyfish and fireplace](previews/antiphon-voices.jpg)

[Read the listening guide](training/antiphon.md#listening-notes) · [See the software drawings](previews/antiphon-paper.jpg) · [See the coils, planet and rose window](previews/antiphon-orbits.jpg)

</details>

**Play your name.** Open the [offline lab](https://github.com/255BITS/musical-screensavers/releases/download/v1.14.0/crossings-lab.html), choose **Weight**, set **Motion** to **Both** and **Music** to **Title music**. Type your name, turn on sound and press **Play**. Six notes come in from one scene. The other answers with the letters in reverse order.

**N** moves to the next track, **Y** changes the scene and **Z** restores a song removed from the local queue. Drop your own files to hear them. Nothing is uploaded or deleted from disk.

The collection has 56 music visuals and nine seasonal scenes. There are 12 ways to move between them, plus [12 tricks](#tricks). The [listening notes](training/antiphon.md#listening-notes) cover the first 53 scenes. The images run live in WebGL2 or Canvas. The show works offline, with or without sound. [Watch Afterimages · 53 seconds](https://github.com/255BITS/musical-screensavers/releases/download/v1.10.0/afterimages.mp4)

## Now Playing

[![The song title Electric Reef and three tiny octopuses carrying Pause, Favorite and Trash](previews/now-playing.jpg)](https://github.com/255BITS/musical-screensavers/releases/download/v1.14.0/now-playing.html)

Every scene writes your song’s name in its own material. The city bends it from neon tubing. The turntable presses it into the record. On the mantelpiece it burns, and above the sunset lake a flock of starlings holds the letters. [How a scene learns to write](training/grafts.md)

[![One song title in twelve scenes: neon tubes, a record, a brass orrery, fire, starlings, a carousel, a corona, tentacles, koi, jellyfish, a railway bridge and northern lights](previews/titles.jpg)](training/grafts.md)

Snowy railcars carry Pause, Favorite and Trash. A wave rolls across the tracks, and the railcars become jellyfish. Each scene has its own [playable objects](PLAYER.md). The buttons stay under your thumb throughout the transition.

[Watch Now Playing · 25 seconds](https://github.com/255BITS/musical-screensavers/releases/download/v1.9.0/now-playing.mp4) · [Connect your own player](PLAYER.md)

In the paired **Framework Home** app on Bazzite, start **Music visuals** or **Screensaver**. With a song playing, use the **D-pad** and **A** or **OK** to pause, play, favorite or move it to Deleted. When idle, press **A** to see the song before pressing **A** to play. A laptop can control the same **Soundbar** session. The heart and trash use the Shared library. Trash starts on **Cancel**. **B** cancels the prompt or returns to the dashboard. Use **Music → Deleted → Restore** to recover a track.

[![The title Midwinter Waltz forms in gold next to a miniature train with three playable railcars](previews/now-playing-railway.jpg)](PLAYER.md)

[Watch Overtones · 61 seconds](https://github.com/255BITS/musical-screensavers/releases/download/v1.13.0/overtones.mp4). The [original film](training/overtones.md) introduced 13 ParticleGANs. A kick, a bowed note and the brush of a cymbal travel through each scene at different speeds. The strings can carry several notes at once. A change of scene gives the same note a different shape. When the title leaves, its particles can sink into a lake, curl off a tentacle or break into slivers of glass.

[Watch Gravity · 61 seconds](https://github.com/255BITS/musical-screensavers/releases/download/v1.12.0/gravity.mp4). Its [score](tools/gravity.py) uses the points of each character to tune an instrument. [Gravity](training/gravity.md) introduced 49 ParticleGANs. A word arrives from a local feature of the picture and can leave through a different one after a transition. Neighbours share momentum. The passing type briefly bends the light underneath it.

[![Sea Silk among the jellyfish and Moonfall above the koi. The words disperse as the octopus and the moonlit lake come into view.](previews/gravity-duet.webp)](https://github.com/255BITS/musical-screensavers/releases/download/v1.12.0/gravity.mp4)

[Watch Lightwriting · 61 seconds](https://github.com/255BITS/musical-screensavers/releases/download/v1.11.0/lightwriting.mp4). [Lightwriting](training/lightwriting.md) adds 28 ParticleGANs for the light, position, pressure and motion of the ink. The title finds room beside the subject, then stays put while the music travels through it. When two pictures meet, the change in colour follows their moving edge across each word. A title can appear on a musical accent, drift away and leave the screen to the scene.

A title changes hands when the scene changes: each scene has its own typeface, [material](src/transport/cast/README.md) and way to arrive and leave. A [small ParticleGAN per scene](training/grafts.md), trained on pictures of that scene, paints the strokes. Browsers without WebGL2 keep the [learned serif alphabet](training/letterpress.md), and a trained particle brush handles text that needs local shaping.

At a peak in the music, some scenes gather their own particles into a figure. Watch the koi: gold leaves the ring, becomes one great carp, and the carp becomes a dragon.

Most of the time the scene has the screen to itself. The buttons dim after a few seconds. The progress line stays bright when the player supplies a clock. Bass leaves marks below it, higher notes above. A passing title sets earlier notes ringing. Skipping ahead leaves space for the music the player missed. Press the D-pad to bring back the title. The first press still moves the selection.

The beat bends and turns objects. Broad light follows the phrase, with a [rare glint for a strong chord](training/antiphon.md#what-catches-the-light). We replayed seven passages in each of the 53 scenes. The median peak change in whole-picture brightness over 100 ms [fell by 90% in WebGL and 91% in Canvas](training/antiphon.md#how-we-checked-the-light) from v1.13 to v1.14.

In an earlier [matched replay of 45 returning scenes](training/afterimages.md#keeping-the-beat-without-a-jump), 12 large changes in 1.9 fell to zero in 1.10 across 50,490 frame comparisons. The bass lights caught all 56 scored kicks in each of 16 seeded runs.

## Crossings

Watch a wave peel a galaxy away to reveal a school of jellyfish. A flock of fireflies carries their colors into the arms of an octopus. Then ribbons of light weave a new scene through the gaps.

On Bazzite, choose **Music visuals** in **Framework Home** or press **Y**. Press **Y** again for the next piece. During a transition, extra presses queue one skip. **B** or **Back** returns to the dashboard. The music collection keeps playing through a holiday change or an idle timeout. The next regular **Screensaver** launch follows the calendar.

[![Nine midpoints in Crossings, from the galaxy and jellyfish to stained glass, a moonlit lake and a dahlia](previews/crossings.webp)](https://github.com/255BITS/musical-screensavers/releases/download/v1.6.0/crossings.mp4)

**[Watch Crossings · 64 seconds](https://github.com/255BITS/musical-screensavers/releases/download/v1.6.0/crossings.mp4)** · [Install or update](#install-or-restore)

### How one scene becomes the next

The [director](src/transitions/direction.js) considers both scenes and the current musical phrase. One ParticleGAN suggests a transition and another draws the path and particle streams. Pace learns where to linger. A patch of color in the middle of an octopus can matter more than a whole corner of dark water. Relay reads a light profile for each scene and plots 80 short flights between them. Each transition keeps its direction through the next beat. Music can still bend the light along the moving edge.

| Transition | What moves |
| --- | --- |
| Wave | A crest refracts the two views along a trail of foam. |
| Spiral | Seven curved blades open around a moving center. |
| Honeycomb | Beveled hexagons turn in groups, each at its own angle. |
| Fireflies | A stream of small lights picks up color on one side and carries it to the other. |
| Wormhole | A circular lens pulls both views through a ring of light. |
| Ribbons | Neighboring strips of silk cross in opposite directions. |
| Ink | A drop spreads through curling veins of color. |
| Folds | The scene creases into alternating illuminated and shaded faces. |
| Lotus | Petals unfurl around the subject, revealing the next scene through a flower. |
| Droplets | Lenses gather into a pool, each carrying a fragment of the incoming picture. |
| Weave | The two pictures interlace in a moving over-and-under pattern. |
| Comet | A bright head curves across the frame and leaves the new scene in its wake. |

Follow one note across the cut. In a spiral it moves from blade to blade. In a weave, threads on top answer the ones underneath. Both sides of the comet’s tail move together. [See where to look in all twelve transitions.](training/antiphon.md#who-answers-during-a-transition)

### Tricks

Every other change of scene in the live show does something to the picture as a whole. Coin, Knit, Mosaic and Tablecloth rest for now (`shelved` in the [list](src/transitions/tricks/index.js)); the other eight take turns. Both scenes keep playing to the music until the trick lands on a beat.

| Trick | What happens |
| --- | --- |
| Alchemy | The old picture runs through an hourglass as sand. The next one piles up at the bottom. |
| Anamorph | The picture lies on a table. A silver drum rises out of its middle and pulls it into a smear, and in the curved mirror the smear is the next scene. |
| Coin | Heads or tails. The picture is one side of an old iron coin, flicked into the air of a dark room. It spins on its edge until both worlds show at once, then falls with the next one up. |
| Droste | The old picture holds a copy of itself, which holds the next one, without end. The nest twists into a spiral and you fall in. |
| Knit | Somebody pulls the loose end. The picture comes undone row by row, and the same yarn knits the next one. |
| Marble | The picture is the skin of a pond. A glass marble with the next world inside falls in, and the splash spreads that world over the water. |
| Match | A moon covers the old subject. The last bead of sunlight turns the eclipse into a diamond ring, and the next world is on the other side of it. |
| Mirror | Still water comes in under the picture, but the next world is reflected in it. Then the reflection stands up as a wave and breaks over you. |
| Mosaic | The picture is one card held up in a crowd. The whole stand turns its cards over to show the next one, except for somebody who was not paying attention. |
| Origami | The picture is a sheet of paper. It folds itself into a crane, flies one wide turn and opens with the other side down. |
| Tablecloth | The picture is the cloth on a laid table. Somebody whips it away, the glasses wobble and stay up, and the next picture lies underneath. |
| Zip | The old world was a jacket. The slider comes down in two long tugs. |

[How to add one](src/transitions/tricks/README.md)

The player avoids the last three transitions. Every 18 consecutive handoffs include all 12 styles. Automatic changes take about 2.3 to 3.2 seconds. The animation on a **Y** skip within the gallery takes 1.34 seconds once the new scene is ready. Both scenes keep moving. At a calendar change the player captures the previous picture without its old date, even if a transition is already in progress. The midnight countdown has a shorter handoff.

[![Polar lights part into petals around a nautilus. The diagram on the right traces the 80 separate flights.](previews/afterimages-lab.jpg)](https://github.com/255BITS/musical-screensavers/releases/download/v1.14.0/crossings-lab.html)

**[Download the transition lab](https://github.com/255BITS/musical-screensavers/releases/download/v1.14.0/crossings-lab.html)** and open it locally. Pick two stills, a transition and a music excerpt. Scrub through the cut, then try the seven views. Sound starts off.

- **Antiphon** plays the same notes twice. Both sides know the pitch and strength. On the left the generator also knows the timing of recent notes. Choose *Jellyfish*, *Octopus*, *Fireflies* and the *Overtones* recording, then scrub to 2.1 seconds. Drag along the eight rows under either diagram. Each row follows one arm, clockwise from the white dot.
- **Overtones** lets you mute the visual response to bass, mids and treble separately. Pick the *Overtones* excerpt and scrub through the kick at 1.25 seconds.
- **Timing** compares the trained clock with simple easing.
- **Music input** plays the same variation with and without an audio signal to the networks.
- **Light trails** traces every route from takeoff to landing, even when the particles are faint.
- **Lettering** lets you type a title and follow one letter through the change of scene. The lab holds the first phrase in view for the whole crossing.
- **Weight** plays the same music and lighting cues twice. Scrub through an arrival or departure to see how the extra networks keep the letters together.

[![The same transition between jellyfish and octopus with and without the timing of preceding notes. Eight spokes show where each voice goes.](previews/antiphon-lab.jpg)](https://github.com/255BITS/musical-screensavers/releases/download/v1.14.0/crossings-lab.html)

[![Three waveforms and the scene they play through in the Overtones study](previews/overtones-lab.jpg)](https://github.com/255BITS/musical-screensavers/releases/download/v1.14.0/crossings-lab.html)

[![Two versions of the same title in the Weight study](previews/gravity-lab.jpg)](https://github.com/255BITS/musical-screensavers/releases/download/v1.14.0/crossings-lab.html)

Select **Weight**, set **Motion** to **Both** and try *Moonlit Tide*. For a fixed soundtrack, choose **Gravity**. To hear the letters, choose **Title music**. Try *iiiiii*, then *WWWWWW*. Swap the scenes and listen for the change in how the notes land. [How the instrument works](training/gravity.md#play-your-name)

[![The title Cœur de mer crosses from jellyfish to a moonlit lake. The lens shows all 2,048 points of œ and the 682 selected for this line.](previews/lightwriting-lab.jpg)](https://github.com/255BITS/musical-screensavers/releases/download/v1.14.0/crossings-lab.html)

Select **Jellyfish → Moon lake**, **Wave** and **Lightwriting**. In **Lettering**, choose **2 · œ**. The mint points on the grid are the ones that reach the screen. The lens beside them follows those same points as the light changes. Switch the music to **Quiet** and scrub back to the same instant. The [character generator](training/letterpress.md) stays fixed while the strokes react to what they hear.

You can also drop a song or choose **Music → Choose a song**. The lab suggests a three-second excerpt near a strong attack. Slide the top waveform to hear another passage, then scrub the lower waveform to see its effect. The lab reads the preceding four seconds to give the transition a musical lead-in. The file stays in memory on your device.

The films use a [directed running order](tools/cut.mjs). The live show chooses as it goes. See the [training notes](training/afterimages.md) for what the networks learn and how to test them.

## Music visuals

| Collection | Pieces |
| --- | --- |
| Ocean | Moon jelly, comb jellies, octopus, cuttlefish, manta ray, drifting jellyfish, seahorses and a chambered nautilus |
| Space and night skies | Solar eclipse, a ship on a planet’s ring, a spiral galaxy, a brass orrery, a planet with grooves in its rings, a black hole, a cinema full of film strips, polar lights and a magnetar |
| Living landscapes | Hummingbirds at a water lily, a flock at sunset, balloons over the dunes, koi under lily pads and a mycelium that grows over old bones |
| Instruments and machines | Piano, turntable, swinging pendulums, a wire that throws two shadows, a city across the harbor, Tesla coils and a violin covered in sand |
| Optical effects | Marbled ink, an eye, a jeweled floor, a glass prism, a stained-glass window, one long silk ribbon, liquid metal, a double helix and a flower that looks back |
| Moving sculptures | A trefoil knot, a drawing machine, an unfolding dahlia, a lava lamp, a gothic nave at night and soap bubbles with a world in each |

Twelve newer pieces each hide a surprise:

| Piece | What to watch for |
| --- | --- |
| Powers | Eleven worlds, each inside a detail of the one before. The first is inside the last. |
| Freighter | A rusty cargo ship passes a ringed giant and flies into a nebula that a network learned from Hubble pictures. |
| Fractal | A cathedral folded out of mirrors, its walls painted live by a network that has seen beetles and butterflies. |
| Solstice | A tree in winter whose reflection stands in summer. |
| Tessera | Tiles that are animals, in a wall that is an animal. |
| Lampyris | Fireflies that fall into step with the song, and light up who is hiding in the meadow. |
| Epicycle | Circles turning on circles, and one pen that draws anything. |
| Zoetrope | Still figures on a spinning drum. A strobe makes them gallop. |
| Domino | Eight thousand dominoes that paint a picture as they fall. |
| Umbra | One floating heap of cut stones that throws two different shadows. |
| Reliquary | One storm of particles that sets into a skull, a dragon, a hand with a heart. |
| Loom | A loom that weaves the song, until the cloth comes alive. |

Many of the older pieces have one too. Give these half a minute:

| Piece | What to watch for |
| --- | --- |
| Manta ray | The sand is somebody's back. So is the next one. |
| Drifting jellyfish | Hundreds of them have rehearsed something. |
| Moon jelly | Look at the bell again. It is a skirt. |
| Koi | Two fish, one black and one white. A carp that climbs the waterfall does not stay a carp. |
| Nautilus | Every chamber is let. |
| Seahorses | Each spiral is a tail, and small seahorses hold on to it. |
| Eye | See whose eye it is, and what it is watching. |
| Turntable | The record is the floor of a carousel. |
| Piano | The black keys would rather be penguins. |
| City | The lit windows add up to a face. |
| Tesla coils | The spark is a cat. |
| Soap bubbles | In the bubble is a world. Somebody in it is blowing bubbles. |
| Galaxy | Somebody is thirsty. |
| Black hole | It has a visitor, who is hungry. |
| Film strip | One of the hares has noticed you. |
| Orrery | Find out where it stands. |
| Pendulums | The wave belongs to an animal. |
| Marbles | One tangle of wire, two lamps, two animals. |
| Jeweled floor | It is a spot on somebody's back. |
| Comb jelly | Watch the waterline. |
| Octopus | There was no octopus on that pot. |
| Northern lights | See who paints them. |
| Nave | The floor falls away, and there are more naves behind the glass. |
| Trefoil | Run with the cats, all the way round. |

Of the 56 pieces, 41 take turns and fifteen rest (`shelved` in the [catalog](src/radio/catalog.js)). Scenes under the sea come half as often, the five newest a little more often. The [playlist](src/radio/playlist.js) alternates four groups and remembers the last six picks across rotations. It listens for a beat near each transition and keeps moving in silence. Each visit draws a new arrangement. Use **Y** to move ahead at any time.

![The near edge of the glowing accretion disk passes in front of the shadow. The lensed far side arcs above it.](previews/accretion.jpg)

The [black hole](src/radio/space.js) draws the nearby gas in front of the shadow. The far side curves over the top, with a second, fainter image below. This is a stylized approximation of [gravitational lensing](https://science.nasa.gov/svs/black-hole-with-accretion-disk-visualization/).

![Three full-frame views of a Julia spiral, the hyperbolic mosaic and the rose window](previews/infinity.jpg)

In Julia every curl of a spiral unrolls into a seahorse, and the spiral is the tail of a larger one. The mosaic moves through a repeating hyperbolic tiling. The rose window computes the rings within reach of each pixel, including the corners of wide screens.

[Watch Electric Reef · the underwater collection](https://github.com/255BITS/musical-screensavers/releases/download/v1.5.0/electric-reef.mp4) · [Watch Night Drive · the first 20 pieces](https://github.com/255BITS/musical-screensavers/releases/download/v1.4.0/music-visuals.mp4) · [Earlier preview frames](previews/music-visuals.webp)

## Holiday shows

In the run-up to Christmas, four scenes take turns. A sleigh crosses the lake upside down, as a reflection, until it breaks the surface and paints the northern lights behind it. A toy train hauls firs over a frozen lake, and animals of steam run above it. A tabby by the fire dreams of a fish made of flames. A reindeer made of lights gallops a Christmas tree into being.

<a href="https://github.com/255BITS/musical-screensavers/releases/download/v1.2.1/midwinter-express.mp4">
  <picture>
    <source media="(prefers-reduced-motion: no-preference)" srcset="previews/sleigh.webp">
    <img src="previews/sleigh.jpg" alt="Watch the music preview. A sleigh and reindeer made of lights cross the lake under the aurora." width="100%">
  </picture>
</a>

[Watch the original trailer](https://github.com/255BITS/musical-screensavers/releases/download/v1.1.0/midwinter-express-trailer.mp4) · [Watch the Christmas Eve preview](https://github.com/255BITS/musical-screensavers/releases/download/v1.2.1/midwinter-express.mp4) · [Original soundtrack](https://github.com/255BITS/musical-screensavers/releases/download/v1.1.0/midwinter-waltz.flac)

[Prebuilt screensaver](dist/midwinter-express/standalone.html) · [Installation](#install-or-restore) · [Framework Home](integrations/framework-home) · [How ParticleGAN animates the scenes](#particlegan)

Steam opens an offline HTML file with its packed weights beside it. The saver draws every frame locally. Play music through Bazzite and watch the beat travel through the houses and train cars. In silence the snow, train, fire and lights keep moving. The screensaver never plays a track itself.

### A paper Christmas

![The Canvas 2D album with a candy cane over the lake, the express, the tabby yawning and the countdown](previews/paper-christmas.jpg)

With WebGL switched off, the same four scenes unfold like a paper theatre. Watch the cat's ears and the lights in the windows. The gestures, fire and snow use the same generators as the 3D show. [Rebuild both contact sheets](tools/album.mjs) with `npm run preview:album`.

## The calendar

Use the same **midwinter-express** selection year round. The [calendar](src/holidays/calendar.js) reads the Bazzite machine's local time, including after sleep. Holiday shows follow the date overnight. Once the general music collection is running, it stays on until you dismiss it. The next regular launch checks the calendar again.

| Dates on the TV | Program |
| --- | --- |
| December 4 through December 24 | Four Christmas scenes and the Christmas countdown |
| December 25 | Christmas Day opens with a fifth scene. All five rotate for the rest of the day. |
| December 26 through December 31 | New Year's countdown with a live final minute |
| January 1 | New Year's Day |
| January 2–23 | Music visuals |
| January 24 through February 1 | Valentine's countdown |
| February 2 | Groundhog Day, for this day only |
| February 3–14 | Valentine's countdown resumes, then the special on February 14 |
| February 15 until the spring countdown | Music visuals |
| Three weeks before the March equinox through the equinox | Spring countdown, then the special on the first day of spring |
| Day after the equinox through December 3 | Music visuals |

Countdowns start at most 21 days ahead. Christmas has priority through December 25, leaving six days for New Year's countdown. Groundhog Day has no lead time.

Spring uses the Northern Hemisphere convention. The [offline table](src/holidays/equinox-date.js) contains March equinox times for 2020–2100 from the [US Naval Observatory](https://aa.usno.navy.mil/data/Earth_Seasons). The whole local day is special, starting at midnight. The code estimates the date outside that range. Counting civil dates keeps the text correct across daylight saving changes.

In the last two minutes of December 31, the WebGL renderer prepares January offscreen. During the final minute it draws the next number and places the lights along its strokes on separate frames. Only a match with the current clock can put that number on screen. If the TV sleeps through the change, the first frame after wake checks the date again.

## On the TV

![The lake, express, tabby by the fire and Christmas countdown in the 1.2.1 preview](previews/four-scenes.jpg)

Open **Steam → Settings → Customization → Screensaver** and choose **midwinter-express** under **User Created**. Preview starts it immediately. Use a controller button or Escape to dismiss it. The existing idle, game, sleep and display settings control when Steam shows it.

In the updated [Framework Home TV app](https://github.com/255BITS/framework-home/tree/main/bazzite) on Bazzite, choose **Screensaver** above **Exit to Steam** for the calendar. While a holiday is playing, **Y** switches to music visuals for that session. Press Back or B to return to the same page while music keeps playing. Install the [current prebuilt files](dist/midwinter-express/) and reopen the Steam tile once after updating the launcher. The launcher reads the installed files on each launch. Both buttons appear only on a compatible paired TV. While the general collection plays, the updated Bazzite launcher asks Steam to hold its own idle screen. A five-second timestamp in `playing.json` guards against a second viewer starting anyway. Closing or hiding the music viewer lets the hold expire. Steam's own idle screen still dismisses on input.

Music needs to play through **Bazzite**. For Framework Home, choose **Music → Play on → Soundbar** from either the laptop or TV. **This browser** on the laptop plays locally. With the optional playback meter running, start any player on Bazzite before or during the saver. A TV's own Android apps, another HDMI source or a phone playing through its own speakers are outside that audio path. The unmodified HTML preview runs the quiet choreography. The separate interactive demo reacts to its own player. A browser preview has no access to other applications’ audio.

| Scene | What to look for |
| --- | --- |
| Wishing lake | Look into the water first. The sleigh is there before it is in the sky. Its wake is the aurora, and on some visits it throws a line around the moon and takes it along. |
| [The railway](previews/low-bridge.jpg) | Follow the steam. It gathers into a horse, a whale or a dragon that runs above the train. Then look for who is watching from behind the hills, and for a [message above the village](previews/rail-lettering.jpg). |
| [Christmas Eve](previews/tabby.jpg) | The tabby dreams. A fish of firelight leaves the hearth and swims through the room while his paw twitches after it. When he wakes he may yawn, wash, knead the cushion or bat a snowflake away. Bass feeds the fire and high notes stir the embers. |
| Tree of lights | The reindeer runs up a spiral and leaves 65,536 lights behind. Once the star is lit, the tree may turn out to be the antlers of something larger. The date follows the TV's local calendar, including “1 day until Christmas” and “Merry Christmas”. |

The 1.2.1 preview uses the original waltz and sets the calendar to Christmas Eve. The installed saver uses the local date and live sound. Earlier Steam frames show the [snowman over the lake](previews/live-snowman.jpg) and [the observation car crossing the bridge](previews/live-smooth.jpg).

Each start gets a new random seed. The Christmas rotation visits every active scene once, then the selection accounts for recent visits, audio and how long each scene has been away. Scene lengths vary with the performance.

In WebGL the railway targets 60 fps. The other scenes and transitions target 30 fps. Axle position, rods and the headlight follow the continuous camera clock. Snow and light trails interpolate between physics steps. The renderer caps its internal drawing buffer at 2,560 pixels on the longer side, with presentation at the display’s resolution. Fifteen scenes measured on the TV (`crisp` in [the catalog](src/radio/catalog.js)) use up to 3,840 pixels while they play alone. The size changes only as a transition begins or ends, unless such a scene falls below 27 fps, when it returns to 2,560 until the next launch. `tools/check-sharpness.mjs` compares a scene’s light at both sizes. If music visuals run below 25.5 fps for 2.4 seconds of steady playback, they can reduce that cap as far as 1,280 pixels. After at least 12 smooth seconds, the next piece can try a higher resolution. The two scenes in a crossing share a separate budget. If a handoff runs below 26 fps, the next one can render the two scenes at a smaller size while keeping the controls and moving edge sharp. After six smooth crossings it tries more detail. Steady playback returns to its own resolution as soon as the handoff ends. This leaves the physics, music timing and holiday rendering unchanged. Steam's 3,840 × 2,161 view on the test TV gave a 2,560 × 1,442 buffer. WebGL2 with floating-point color buffers gives the full show. The Canvas 2D fallback includes all 56 music visuals and nine seasonal scenes with the same controls and calendar. At Christmas its animated paper album visits the lake, train, tabby and tree. The music box opens the show on Christmas Day. Software playback targets 30 fps, starts with a 1,600-pixel cap and can lower it to 960 pixels on slower screens. During a crossing it briefly uses a smaller buffer so both pictures can keep moving. If a WebGL scene throws an error, the show skips it until the next launch and carries on in WebGL. Canvas fills in while a lost graphics context comes back. It takes over for the rest of the session after three scene errors or three lost contexts within a minute, or an error that no scene caused. Run `npm run check:recovery` to break the release build on purpose and watch it recover.

### Transition performance

We timed all 12 transitions in 1.10 on Bazzite’s Radeon 760M, using Chrome 160 with ANGLE Vulkan. The [benchmark](tools/benchmark-crossings.mjs) keeps both worlds moving and reads the GPU at the end of each batch of 13 frames. For each transition we took the median time per frame across three batches.

| Drawing buffer | Fastest transition | Median of 12 | Slowest transition |
| --- | ---: | ---: | ---: |
| 1920 × 1080 | 10.9 ms | 12.7 ms | 15.3 ms |
| 2560 × 1440 | 17.8 ms | 21.3 ms | 26.2 ms |

All 12 medians fit the 33.3 ms budget for 30 fps. Individual frames can go over. For example, an early **Y** skip can arrive before the next scene has finished loading. In 12 simulated skips at 1080p with no preparation and a blocking readback on every one of the first five frames, the slowest took 43 ms.

The live viewer prepares the next scene up to 4.5 seconds ahead and keeps the current one moving while the shaders link. On a slower GPU the [resolution controller](src/radio/resolution.js) can reduce the size of the two background images during the next crossing. It keeps the controls and transition edges at the viewer’s normal resolution. It tries a higher setting after six smooth crossings. The [animation clock](src/clock.js) limits movement after a stall.

For a live check, we pressed **Y** through a full rotation on each display size. All 43 skips at each resolution kept keyboard focus and the same button positions. The median time from a key press to the first transition cue was 82 ms at 1080p and 81 ms at 1440p. The [control tests](training/afterimages.md#keeping-the-controls-in-step) also simulate the browser delivering several updates at once.

In [the full Antiphon rotation](training/antiphon.md#a-full-rotation-with-the-controls), WebGL2 and Canvas each played all 44 music visuals before repeating. We left the heart selected for about 25 minutes in each run. It kept focus through every transition. We also [tested Overtones](training/overtones.md#a-full-rotation-with-music).

### Galaxy performance

The spiral keeps its 91,840 stars. [Stardust](src/radio/space.js) draws 2,048 foreground glints at full resolution, soft star clusters at half width and height and diffuse gas at 5/32 scale. The renderer combines all three layers in linear light before the shared glow pass.

| Drawing buffer | 1.4.0 | 1.5.0 |
| --- | ---: | ---: |
| 1920 × 1080 | 20.9 ms | 8.2 ms |
| 2560 × 1440 | 35.8 ms | 13.8 ms |

These are medians per frame across seven alternating batches of 14 and 13 frames respectively on Bazzite's Radeon 760M, in headless Chromium 160 with ANGLE Vulkan. The [benchmark](tools/benchmark.mjs) uses seed 713, the same music and a GPU readback once per batch. The player separately caps presentation at 30 fps. To compare two QA builds, run `WIDTH=2560 FRAMES=13 GROUPS_COUNT=7 node tools/benchmark.mjs path/to/old.html build/qa/index.html`.

## Files and privacy

The paths below are relative to the Steam user's home directory.

| Path | Purpose |
| --- | --- |
| `.steam/root/config/uioverrides/screensavers/midwinter-express/index.html` | The saver's rendering code and licenses. |
| `.steam/root/config/uioverrides/screensavers/midwinter-express/weights-….json` | The packed weights, named after their digest. |
| `.steam/root/config/uioverrides/screensavers/midwinter-express/bands.json` | One private 112-byte record holding the timestamp, six overall controls and twelve frequency levels. It is overwritten in place and cleared to quiet on stop. |
| `.steam/root/config/uioverrides/screensavers/midwinter-express/playing.json` | The updated Framework Home TV launcher publishes a brief expiration time while the general collection is visible. |
| `.local/share/midwinter-express/meter.py` | On-demand playback analysis for the optional helper. |
| `.config/systemd/user/midwinter-audio.service` | The helper runs with the Bazzite Game Mode user session. |

Steam's local screensaver origin and the paired Bazzite TV viewer can read the latest levels. The TV launcher serves the same files and meter on a separate, temporary loopback address. It checks the TV origin and uses a fresh path for each launch. With no open saver, the helper sleeps on an inotify watch. With the saver open, it watches for playback changes. It chooses a running output with an active stream and explicitly opens that output's monitor. When several are active it prefers the default output, then HDMI. It never requests a microphone, changes the sound route, writes raw audio, stores a listening history, opens a network port or sends data off the machine. The service is restricted to local Unix sockets. The monitor closes after playback stops or about 1.1 seconds after the last request. Missing or stale data fades to quiet mode. While a saver is reading, the helper refreshes the timestamp at least twice a second, even in silence. If the file stays readable but old for several seconds, the saver shows a small **Audio helper not running** note.

The analyzer uses stereo power, a 1,024-sample Hann window at 24 kHz, 512-sample hops, 12 bands from 32 Hz to 10.5 kHz and transient detection. It can react to **any** Bazzite playback, including dialogue and system sounds. The two new response models trained on original instrumental scores, generated variations and [81 unordered calibration summaries](training/calibration.json) of Bazzite playback. The summaries contain coarse frequency levels and onset measurements, with no recording, track names, timestamps or playback order. The installed saver runs inference locally. It includes no calibration log, music or test playback.

## Install or restore

For the smallest download, unzip the [offline installer](https://github.com/255BITS/musical-screensavers/releases/download/v1.14.0/midwinter-express-1.14.0.zip) and follow [INSTALL.md](INSTALL.md). Both the release archive and this checkout support the same commands.

The prebuilt files in `dist` need no Node or Python for rendering. Run the following as the Game Mode user from the root of this folder on a Bazzite system with Steam's custom screensavers support. The second command enables the optional meter and requires Python 3.10+, PipeWire's PulseAudio interface, `pactl`, `parec`, `libfftw3f.so.3` and the Bazzite `gamescope-session-plus@ogui-steam.service` user unit.

```sh
python3 tools/install.py
python3 tools/audio-install.py
systemctl --user is-active midwinter-audio.service
```

Choose the entry in Steam as described above. An update takes effect on the next launch. To copy it over an existing trusted SSH route, use `python3 tools/install.py --host USER@HOST --identity KEY`. The installer verifies the SHA-256 before and after writing. For an update, supply `--previous OLD_SHA256` from the version being replaced. Running the meter installer again updates the previous release's meter files and restarts the helper. It leaves files you have edited alone.

To disable audio response while keeping the animation, run `python3 tools/audio-install.py --remove`. To remove the whole installation, first switch to a different screensaver in Steam, then run the commands below from a matching release.

```sh
python3 tools/audio-install.py --remove
python3 tools/install.py --remove
```

## Build and verify

The sources use ES modules. The tested environment had Node 24, Python 3, Chromium and a hardware GPU.

```sh
npm ci
npm run build
npm test
npm run check:variety
npm run check:cues
npm run check:graphics
npm run package
```

Set `CHROME_BIN` to a Chromium binary if there is no cached Playwright headless shell. Vulkan is the default for offline rendering. Set `ANGLE_BACKEND=gl` for OpenGL or `ANGLE_BACKEND=metal` for Metal on macOS. The graphics checks open the actual offline release, check motion and resizing with and without WebGL, and compare GPU generator outputs to the CPU using a separate QA build. The [holiday checks](tools/holidays.mjs) simulate midnight, skipped dates, two annual cycles, both renderers and a leap year. They check the visible contribution of each new field and track resource use through repeated rollovers. The [collection checks](tools/radio.mjs) run two full rotations, test individual field contributions and exercise both renderers and the Y shortcut. They swap low and high bands at equal overall levels, compare the resulting pixels for every piece and check that a stale meter goes quiet. The final HTML has no QA controls or performance logging.

For a renderer upgrade, run `node tools/build.mjs --qa --out=build/reference` with the previous version and its dependencies. Keep that directory, install the new dependencies with `npm ci` and run the comparison on the same GPU.

```sh
npm run check:renderer -- build/reference/index.html
WIDTH=1920 SEED=16579 npm run check:renderer -- build/reference/index.html --all
```

The [screenshot check](tools/check-renderer.mjs) compares Zoetrope and Lava at three times and presses **Y** through all twelve spatial transitions in WebGL2 and Canvas. `--all` adds the rest of the collection. The test checks for motion, rejects blank frames and fails if more than 0.5% of pixels change by over 8 levels in any RGB channel or the average absolute channel change exceeds 0.5 out of 255. Failed image pairs go to `build/renderer/`. Add `--save` to keep every pair. Before releasing on Bazzite, repeat on the Radeon 760M and verify that the reported renderer uses Vulkan.

```sh
SCENE=wishes SEED=709 npm run preview -- 1280 720 0 3 8 14
SCENE=illumination MUSIC=1 npm run preview -- 1280 720 0 2 5
DATE=2027-07-09 SCENE=octopus MUSIC=1 npm run preview -- 1280 720 0 3 9
```

Use monotonically increasing times in seconds. Other winter values of `SCENE` are `railway` and `hearth`. QA previews default to December 17. Set `DATE` to a local timestamp such as `2026-12-24T12:00:00` and omit `SCENE` to exercise the calendar. This sets the preview browser's clock only. The screenshots go to `build/frames`. `npm run movie` synthesizes the original demo waltz, analyzes it through the same playback meter and renders 3,168 video frames on a 60 Hz timeline, with a fresh draw for each railway frame. It also requires NumPy, an H.264-capable Chromium WebCodecs encoder and FFmpeg. The movie illustrates one run with shorter visits and chosen cuts. It is never installed into Steam.

`npm run movie:antiphon` makes the eight-scene cut at 1080p30. `npm run check:antiphon` decodes it and checks timing, motion and stereo sound. Run `sh tools/trailer/antiphon.sh` to extract the eight frames above. `npm run check:articulation` tests each register in each scene, then plays a drum pattern with the cameras moving. [The study](training/antiphon.md) includes Canvas, the recordings and all twelve transitions. To measure a complete set with the music and animation clocks locked to 30 fps, run `npm run player:demo` and `node tools/check-set.mjs`. Add `--canvas` for the software drawings.

`npm run movie:overtones` renders twelve scenes at 1080p30. `npm run check:overtones` checks the soundtrack, frame count and changes in the image. `npm run lab:steps` builds the offline training plots and tests them in Chromium. `npm run lab:hammer` builds the [listening test](training/hammer.md) and checks audio, scoring and layout offline. `npm run check:hammer` also replays all 4,800 combinations from the saved weights.

`npm run movie:gravity` creates the [six-part score](tools/gravity.py) and the Gravity film at 1080p30. `npm run check:gravity` checks each frame and the audio. See [Gravity](training/gravity.md) for the matched recording, momentum and contrast tests.

`npm run movie:lightwriting` synthesizes the [three movements](tools/lightwriting.py) and renders 13 scenes and all 12 transitions at 1080p30. `npm run check:lightwriting` checks the picture, motion and sound. The [lettering benchmark](tools/benchmark-lettering.mjs) measures the work of drawing the particles through each phase of a title.

`npm run movie:afterimages` synthesizes the [Afterimages score](tools/afterimages.py) and renders the 1080p film with the live player and all twelve transitions. `npm run check:afterimages` checks the finished film.

Run `npm run player:demo` to synthesize all seven original tracks and build `build/now-playing.html`. This needs Python with NumPy and FFmpeg with MP3 encoding. Run `node tools/check-scores.mjs` to compare the browser’s stereo meter with the Bazzite one on all seven scores. `npm run check:player` also exercises local files, self-hosted callbacks, the sandboxed viewer and both graphics paths. `npm run preview:player` captures all 65 scenes with a sample track title. See [PLAYER.md](PLAYER.md) for the same callback interface used by Framework Home.

Run `node tools/check-host.mjs --tour` to exercise 43 consecutive Y skips in the paired player. It uses an isolated browser with a simulated dashboard and music meter. It checks the scene order, verifies that the controls keep focus and measures the time from input to the first transition cue. Set `WIDTH=2560` for a 1440p test. For repeatable comparisons, set `SEED=58071 SILENT=1` to keep the same starting seed and remove the live beat. Set `VIEWER` to compare another build. To follow a complete rotation with automatic transitions and live title cues, run `npm run player:demo` first. The seven scores play through a simulated meter without using the speakers or a music account. Allow about half an hour for each test.

```sh
SEED=1709 WIDTH=1920 node tools/check-host.mjs --rotation
SEED=1709 WIDTH=960 node tools/check-host.mjs --rotation --canvas
```

To measure the light across [a continuous music rotation](training/antiphon.md#one-unbroken-set), run `node tools/check-set.mjs` and `node tools/check-set.mjs --canvas` after building the QA viewer and the seven scores. The test samples every frame, including the joins between scenes.

Use `npm run check:response` to replay 24 variations of all 56 music visuals and check each music network's effect on the picture. Use `npm run check:phrasing` to measure the idle, focused and recalled controls on wide and compact screens. `npm run check:infinity` checks the fractal joins and the brightness at the edges. `npm run check:disc` samples both sides of the black hole's shadow at nine camera positions. Use `npm run check:masks` to compare the moving edges on WebGL and Canvas.

Run `npm run movie:player` to render the [Now Playing clip](tools/movie-player.mjs) at 1080p30 with hardware WebGL and FFmpeg with libx264. It uses the real controls with a demonstration track. Play starts the final 24 seconds of *Electric Reef*. The favorite press lands midway through a wave. The trash prompt stays on Cancel until Back dismisses it. The renderer checks the song clock, focus and button position. `npm run check:player-movie` decodes all 750 frames of `previews/now-playing.mp4` and checks motion and audio timing.

`npm run movie:crossings` synthesizes the [Crossings score](tools/crossings_score.py), analyzes its spectrum and renders twelve transitions at 1080p30. `npm run check:crossings` decodes all 1,920 frames and checks the stereo mix. Run `DENSE=1 node tools/crossings.mjs` after a QA build to inspect every frame of twelve manual transitions on both renderers. The [pixel tests](tools/crossings.mjs) check the exact entry and exit, stability of the composition with the same source images, retention of detail from both scenes and how much the midpoint differs from a flat dissolve.

`npm run lab:crossings` captures all 65 scenes, builds five scores and writes `build/crossings-lab.html`. Use `npm run check:lab -- --preview` to test both renderers and recreate the flight and lettering previews. The lab includes the 15 transition networks, the musical response and lettering models, scene stills and seven excerpts plus silence. Add `--weight-preview` for the **Weight** comparison, `--overtone-preview` for the kick in **Overtones** or `--antiphon-preview` for the close view of the arms. The [lettering study](tools/lab/lettering.js) measures the light on each still and samples the moving edge at each meter location. `npm run check:lab` exercises playback, endpoints, scrubbing, local audio, the particle lens and offline behavior. Add `-- --atlas` to check every music character across 53 pairs of scenes. Run `node tools/lab/hold.mjs` to [measure letter movement](training/lightwriting.md#how-much-does-a-readable-letter-move) with and without music. `node tools/lab/motion.mjs` compares the actual frame changes with and without learned timing. Set `CANVAS=1` to test the fallback. The experiment and film are separate downloads and stay out of the TV bundle.

`npm run movie:reef` renders the [Electric Reef edit](tools/cut.mjs) and [original score](tools/electric_reef.py) at 1080p30. `npm run check:reef` decodes all 1,920 frames, checks motion, verifies timing and checks the stereo mix. `npm run check:gestures` tests the response to the scored kick pattern with 16 different styles, with and without the monitor filter.

`npm run movie:music` cuts the original 20 visuals to the original 32-bar score [Night Drive](tools/night_drive.py). It uses the same meter and movie prerequisites, with 1,920 frames at 1080p30. Run `npm run check:music` to decode and verify the result. A local file preview also accepts `#music` in the address or **Y** on the keyboard.

`npm run trailer` makes the separate 1080p60 trailer with close-up camera moves, animated titles and a stereo mix of the original *Midwinter Waltz* and sound effects. See the [trailer production notes](tools/trailer) for prerequisites, shot timings and how to change the edit.

For a hardware integration test with the saver dismissed and no active playback, `python3 -B tests/route.py --detailed` checks three isolated tones on a temporary silent sink. It checks route preservation and monitor shutdown. The Python unit tests work without a running audio server.

## ParticleGAN

All 65 WebGL scenes sample [ParticleGAN](https://github.com/HyperGAN/ParticleGAN/releases/tag/v0.19.0). The full player uses **581 trained generators**, plus 65 that paint the song titles and 10 that draw figures in the scenes. The standalone Steam viewer carries 215 scene, music, transition and choreography networks plus six marks. The player kit adds 44 motion and lighting networks and 316 glyph generators. Each scene runs a subset. Each of the five holiday specials has five of its own. A director interprets the music, three independent fields animate the scene and a point generator draws the holiday emblem. The [training notes](training/) explain how to reproduce a training stall and why we removed the extra refinement stage from 1.0. Download the [interactive comparison](https://github.com/255BITS/musical-screensavers/releases/download/v1.14.0/reindeer.html) or open [the local file](previews/reindeer.html) to inspect the reindeer and snowman before animation.

[Explore the validation curves](https://github.com/255BITS/musical-screensavers/releases/download/v1.14.0/steps.html) from all 555 returning networks. The first round gave each fit at least twice as long. **454** chose a step beyond the previous budget. After the [coverage and motion checks](training/README.md#what-did-the-longer-training-buy), we kept 292 replacements and 263 originals. Choose **Matched budgets** to compare two ParticleGAN releases on the same hardware. Try [Samara](training/conditioning.md) to see why a split input can change the result, or [follow a single stroke](training/letterpress.md) to see why a lower error can still lose part of a letter.

**[Did it hear the beat?](https://github.com/255BITS/musical-screensavers/releases/download/v1.14.0/hammer.html)** Open the listening test, press **Play** and choose **Next difference**. Switch between the screensaver and three experimental note detectors to hear their strikes over the same music. Try a recording of your own to hear the effect of switching from a full meter to three bands or changing the training seed. Open **All 64 phrases** to see what changed when we quadrupled the training budget.

[![Four rows of detected notes across a short musical phrase](previews/hammer.png)](https://github.com/255BITS/musical-screensavers/releases/download/v1.14.0/hammer.html)

Three more offline studies let you see where the training made a difference. [Samara](https://github.com/255BITS/musical-screensavers/releases/download/v1.14.0/samara.html) plays the same departing title through three networks. [Afterglow](https://github.com/255BITS/musical-screensavers/releases/download/v1.14.0/afterglow.html) follows neighbouring particles as a note hits. [Ink under glass](https://github.com/255BITS/musical-screensavers/releases/download/v1.14.0/ink.html) shows when a network lost a stroke and which change brought it back.

### What runs each frame

A single [WebGL2 pass](src/neural.js) per visible world evaluates independent generators in parallel. Each fragment runs a small network and writes eight outputs. The scene and its reflections read the same results. Both worlds render during a Christmas scene change. On calendar changes, the renderer captures the previous view without its text and releases its resources before drawing the next one. The viewer keeps all scene weights in its HTML. The paired TV loads the optional character archive locally when it finds the viewer.

| Scene | Parallel networks | Samples per draw |
| --- | --- | ---: |
| Lake | village, frost, swell, veil, kindle, draft, lace | 12,032 |
| Railway | village, frost, swell, veil, draft, express, lace | 11,264 |
| Hearth | village, frost, veil, flame, kindle, draft | 10,496 |
| Tree | village, frost, swell, veil, bough, filament, lace | 23,040 |

Each [music visual](src/radio/catalog.js) combines three fields of 2,048, 1,024 and 1,024 samples. The 56 combinations are distinct. During a transition, both scenes keep responding to playback. The old scene releases its buffers afterward.

Each [holiday](src/holidays/catalog.js) adds three fields of 2,048 samples each. They share the same GPU pass with the sky, the lettering when present, and any local water, snow or lighting fields. The packed weights and inputs support six- and eight-dimensional generators side by side.

In the original four scenes, the common networks control light and landscape (`village`), snow (`frost`) and the aurora (`veil`). The others shape water, sparks, air, train lighting, fire, branches, garlands and lettering. The [graphics test](tools/effects.mjs) freezes time, mutes each of the 27 network layers in turn and checks that the scene changes. It also mutes the beat on each lamp type in turn while holding the music fixed. House lights and carriage lights must respond in the railway shot. Steady lights and an identical control draw must both match the reference frame exactly. The [tour test](tools/tour.mjs) follows several visits to each scene, checking for changes to the train, cat and greeting while tracking GPU resource use.

[The moving title](src/transport/inertia.js) has one pivot per printed mark. The renderer measures the spread of the actual particles, passes the proposals through [two more networks](src/transport/links.js) and transfers the resulting impulse to both the [picture](src/transport/wake.js) and the [progress line](src/transport/groove.js). The lateral position of the playhead comes only from the player clock.

[Counterpoint](src/transport/counterpoint.js) evaluates nine positions across the player with a shared, slowly changing latent code. Its outputs shape the height, spacing, twist, lights and accents of the ribbon. The eight new scenes each have their own [trained emblem](src/transport/seals.js) and moving frame. Koi weave around a carp, for instance, and the nautilus carries a tiny spiral. [Calligraphy](models/calligraphy.json) uses its own prior and the same nine anchors to guide the lettering and the action symbols. The [title renderer](src/transport/phrase.js) animates the points individually. The [symbol renderer](src/transport/ink.js) draws generated clouds inside [scene-specific shapes](src/transport/vessels.js). [The shared component](src/transport/controls.js) keeps accessible names and real focusable buttons behind the artwork throughout a crossing.

The [transition director](src/transitions/direction.js) uses 15 networks. Segue picks an effect, one of twelve path generators steers the crossing, Pace controls its timing and [Relay](src/transitions/relay.js) sends lights from one scene toward details in the next. Each path generator samples 25 points and a pair of controls for each of 80 particle streams. The [WebGL compositor](src/transitions/gl.js) bends both live images around the moving front and draws 7,680 particles plus 1,280 trail points. [Canvas](src/transitions/paper.js) uses the same networks with simpler masks, 2,160 motes and 960 trail points. The shapes of the masks and the rules of refraction are authored. The generators supply motion, focus, breadth, rotation, curl, refraction strength and tint.

### How a scene is set up

The CPU also evaluates generators. The music collection adds one `setlist` model for the rotation, 56 directors, 22 shared movement fields and four conditional generators. The [spectrum](src/radio/meter.js) tracks peaks and attacks independently in twelve bands. The helix and harmonograph carry a rolling history of about four seconds. The marbles follow collision physics at 120 Hz with musical impulses from the bumpers.

For Christmas, [Program](src/program.js) uses `overture` with recent history and music to choose a scene and duration. It avoids immediately repeating an entire sequence of up to 32 scenes when another eligible choice is available. Scene builders take samples for the skyline, terrain, houses, trees, chimneys and camera. On each [crossing](src/railway.js), `express` supplies a shared set of values for paint, cargo, car order, direction, viewpoint and speed. The [train](src/engine.js) reuses the same meshes and integrates wheel travel continuously. The camera and rail hardware share a clock.

Twenty-nine scene point generators provide shapes and particle clouds. The `cadence` model samples motion compatible with the current spectrum. The `drowse` model gives the cat a different wake time, tempo and pose. The Christmas models were trained on synthetic examples. Three.js, articulated geometry, physics, camera rules and shaders turn the samples into an animation. The [Canvas Christmas album](src/holidays/folio.js) shares the same program, verse selection, train arrangement and cat performance. It renders them as animated paper cutouts and draws the lake's flying sculptures with a smaller flock. In both versions, the tabby can watch a star, a butterfly or a snow crystal, track its flight and bat it away.

### What the music changes

[Antiphon](training/antiphon.md) listens to the spaces between notes. In a quick run the next arm can take a short step. A different voice answering a moment later can turn back toward the first. The key, string or fin that started moving finishes its stroke even when another note arrives. [The same three voices](src/radio/stroke.js) carry through a scene change. A low note bows a flight of particles, a middle note pushes along it and a high one parts the tail.

The scene gives that motion a body. A train car bobs on its suspension while its wheels stay on the rails. A fish flicks its tail and the fin follows. A drop of ferrofluid grows longer and thinner. Across large surfaces the light follows the phrase. Strong chords can briefly catch polished edges, with at least 5.5 seconds between these accents across both sides of a transition.

Every music visual feeds the original two [conditional ParticleGANs](src/radio/response.js) twelve frequency bands, two attack signals and two changes relative to recent levels. At 30 Hz, `downbeat` controls quick changes such as a contracting pupil, the height of solar arcs and bright strands sliding through a fold of silk. `afterglow` shapes slower changes in color, twist, focus and depth. A learned style drifts between phrases. The same note can get a different interpretation each time.

The third network, `legato`, hears how the same sound has changed over [three time scales](src/radio/memory.js). The weight of a gesture can build over a few frames while a small light responds immediately. A strong attack after a lull can pull the larger shapes along sooner. A sustained note cannot keep retriggering that accent. The [animation clock](src/clock.js) spreads recovery from missed frames over several draws. Display timing and the local calendar still use real time.

A fourth network, [Undertow](training/afterimages.md), listens for the rise and decay of a phrase. Its early and late responses change the inputs of the three parallel fields, the color mix and the way a pose settles. In winter it helps move the snow and the curtains of light above the lake. It also reaches the controls.

The [graphics checks](tools/radio.mjs) freeze the camera clock and music, then mute the direct outputs of each network separately. They check the pixels in each of the 56 music visuals. The [training results](training/afterimages.md) include checks for conditional collapse, temporal continuity and the response to held-out music.

[Five more generators](src/score.js) work at different time scales. Four listen for energy, tone, rhythm and the rise or fall relative to the last few seconds. `overture` chooses among eligible scenes. `vantage` sets destinations for the camera. `mischief` directs the tabby's gestures and `verse` chooses a sculpture or a line from the [handwritten greetings](src/verses.js) and shapes its motion. The first scene gets an unrestricted opening draw while the meter starts.

Each [holiday director](src/holidays/direction.js) samples a new pose for a musical phrase. The camera can move independently between lines of text. Poses respond early when playback starts and discrete gestures finish before the next one is chosen. The calendar continues to run in silence.

`carillon` responds to individual attacks. A bass hit can carry a warm wave along the cottage windows and coach roofs. A held note decays instead of retriggering. The same sound can lead to a different performance next time.

The [lighting rules](src/lighting.js) keep each beat local.

* **Houses and train cars** get the strongest accents. Each window or bulb and its halo share a lighting role and a note. The halo keeps a fixed radius.
* **The tree, lettering, flying figures and embers** share a softer shimmer. Simultaneous musical cues add up to at most 30% extra particle intensity and 6.5% extra radius in the shimmer pass.
* **The surroundings** keep moving with the music. Snow follows the wind, the aurora follows longer phrases and bass stirs the lake. A beat never raises the whole scene’s bloom. The [water shader](src/weather.js) softens bright reflections before they reach that pass.

The [Afterimages study](training/afterimages.md) tests whether the discriminator can learn to detect gaps by seeing neighboring points. The [music visuals results](training/#music-visuals-in-14) compare matched pairs of ParticleGAN runs for the first 33 models. The [holiday training results](training/#the-holiday-programs-in-13) compare input widths, check for crowding and measure variety on Christmas Day. The [original music experiments](training/#music-and-whole-scenes-in-12) include a test for loops. All generator weights and learned input tables come directly from ParticleGAN checkpoints.

### Reuse the greeting

[inscription](src/inscription.js) takes a world with a `lace` field and an optional function returning two lines. [The default](src/greetings.js) checks the calendar even if the saver stays up overnight. To change the message, adapt the `inscription` call in [illumination.js](src/illumination.js) and rebuild.

```js
inscription(w, () => ({ heading: 'An evening on', script: 'The Lake' }))
```

The [calendar](src/holidays/calendar.js) supplies the date and countdown. For the lake and railway, `verse` selects among written greetings and helps choose the direction and timing of the reveal. [Font outlines](src/greetings.js) and a system serif fallback supply the actual letter shapes. On the WebGL signs, 2,048 targets sampled along those strokes guide the particles. The `lace` ParticleGAN, trained on branching crystal patterns, influences the paths, arrival times and glints. The separate title cards in the [original trailer](tools/trailer/titles.mjs) use conventional typography. The [font](notices/lettering.txt), Three.js and ParticleGAN notices are embedded in the offline file.
