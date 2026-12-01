# Audio sources and processing

The runtime now uses recorded diesel beds instead of the earlier sine-wave oscillator. These are generic diesel recordings, not a recording of the exact Mahindra engine.

- **car engine under bonnet.wav**, greatsoundstube, Freesound 628539: https://freesound.org/people/greatsoundstube/sounds/628539/ — CC0 1.0. Public HQ MP3 preview used to derive `diesel-idle.wav` (6–16 s) and `diesel-load.wav` (16–24 s). Mono, 24 kHz; high-pass 45/55 Hz, low-pass 2300/1800 Hz, light denoising, 100 ms loop crossfade and controlled peak/RMS. The load bed is an EQ/level variation of an idle recording, not a separately recorded loaded Mahindra engine. RPM follows playback pitch; throttle crossfades the beds.
- **tractor-engine-start.wav**, radwoc, Freesound 256808: https://freesound.org/people/radwoc/sounds/256808/ — CC0 1.0. Public MP3 preview, 0.35–1.35 s, filtered and crossfaded into the starter loop. Generic diesel starter approximation.
- `key-click`, `indicator-click`, `gear-thunk`, `latch`, `wiper`: original short designed foley cues, authored for this prototype; these are not field recordings of Jeep parts.

Source licences: https://creativecommons.org/publicdomain/zero/1.0/

All processed files are 16-bit mono PCM WAV. `levels.json` records the file durations, peaks and RMS values. Actual mix gains are separately controlled in `scripts/jeep_audio.gd`; all engine loops crossfade rather than abruptly switching.

- **gear select.wav**, greatsoundstube, Freesound 629324: https://freesound.org/people/greatsoundstube/sounds/629324/ — CC0 1.0. Recorded interior gear-lever movement with the engine stopped; filtered and trimmed to 0.8 s as `gear-select.wav`. Replaces the original pitched gear-change thunk. It is a generic mechanical shifter reference.
- `shutdown-clatter.wav` is a short, low-passed, faded fragment of the credited diesel-idle bed. The engine mixer also ramps the recorded running beds down in both speed and amplitude before this final compression/clatter tail. Controlled shutdown, a stall and a seized engine use different rundown times.

- **Metal Hit 2**, dslrguide, Freesound 321482: https://freesound.org/people/dslrguide/sounds/321482/ — CC0 1.0. Recorded metal wheelbarrow impact, filtered, trimmed and attenuated for `body-impact.wav`. Impact intensity controls playback gain; this is physical metal foley, not an exact recording of a Jeep crash.

Gear-selection revision: the runtime clip is now a single 0.23 s engagement segment from the previously credited recording, with a short decay and moderate level increase; the earlier 0.8 s clip included a second movement.

- **Glass Break**, unfa, Freesound 221528: https://freesound.org/people/unfa/sounds/221528/ — CC0 1.0. A recorded small glass sheet broken with a rock. The public preview was filtered, attenuated and faded into `glass-break.wav`; it plays only on a newly broken glass event. This file is used as game audio, not for model training.
