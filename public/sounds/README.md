# Switch sounds

Recorded mechanical-keyboard switch samples for the optional "Tactile sounds" setting. They are loaded lazily by `src/utils/tactileSound.js` the first time a sound plays (`/sounds/<profile>-<n>.wav` for presses, `/sounds/<profile>-up-<n>.wav` for releases) and are never fetched on page load or while the setting is off.

30 files, mono 16-bit 44.1 kHz WAV, 4-12 KB each, about 287 KB in total. WAV was chosen on purpose: it decodes in every browser with no encoder delay, so the click lands on the tap. Opus/MP3/AAC would be smaller but add priming delay or uneven Safari support.

## Licenses

Every recording is CC0 1.0 (public domain), so no attribution is required; it is recorded here anyway. The individual Freesound pages were checked and show CC0.

The cut samples were taken from the CC0 sample set in [abraraltaf92/mechanify](https://github.com/abraraltaf92/mechanify) (`Resources/Profiles/<switch>/{down,up}/`). That repo's own LICENSE (MIT) covers its code only and states the recordings are CC0 by their original authors. Original recordings:

| Switch (used for profile) | Original recording | Author | License |
| --- | --- | --- | --- |
| Cherry MX Clear (Brown) | "Mechanical keyboard clicking. Different keys (4)", https://freesound.org/s/412926/ | humi74 | CC0 |
| Cherry MX Red (Red) | "Keyboard clicking typing Cherry Red Mechanical", https://freesound.org/s/499773/ | handygaber | CC0 |
| Cherry MX Blue (Clicky) | "wKey.wav", "qKey.wav", "ctrlKey.wav", https://freesound.org/s/421581/, /421583/, /421584/ | UberBosser | CC0 |
| Gateron Black (Soft) | "Gateron Black Switches Sound", https://freesound.org/s/643559/ | el_boss | CC0 |

Honest notes on the profiles:
- **Brown** uses Cherry MX **Clear** (the tactile, heavier cousin of Brown). No CC0 Brown recording was downloadable without a login.
- **Clicky** has only three real Blue presses (`press-01..03`). `clicky-4..6` are the same three recordings pitch-shifted by plus or minus 3% (the `-p97`/`-p103` files in the mechanify set), so they are not independent takes. The playback code adds its own plus or minus 3% variation on top.
- **Soft** is Gateron Black (a heavy linear switch) low-passed at 3.8 kHz to dampen it, and played quieter in code. It is a processed recording, not a silent switch.
- Clicky and Soft have no release samples (the source's releases were derived from the presses, so they are not used). Brown and Red have three real releases each.

## Files

Source names are paths inside `Resources/Profiles/` of the mechanify repo.

| File | Source file | Processing |
| --- | --- | --- |
| brown-1..6.wav | Cherry MX Clear/down/press-01, 12, 13, 14, 15, 16 | trim, 140 ms max, RMS norm |
| brown-up-1..3.wav | Cherry MX Clear/up/release-04, 10, 11 | trim, 80 ms max, RMS norm |
| red-1..6.wav | Cherry MX Red/down/press-02, 03, 05, 08, 11, 15 | trim, 120 ms max, RMS norm |
| red-up-1..3.wav | Cherry MX Red/up/release-02, 04, 08 | trim, 80 ms max, RMS norm |
| clicky-1..6.wav | Cherry MX Blue/down/press-01, 02, 03, 01-p103, 02-p97, 03-p103 | trim, 120 ms max, RMS norm |
| soft-1..6.wav | Gateron Black/down/press-01..06 | low-pass 3.8 kHz, trim, 120 ms max, RMS norm |

Processing (ffmpeg): leading silence removed down to 1.5 ms before the attack (threshold -40 dB), cut to the maximum length above (shorter if the source ended sooner), resampled to 44.1 kHz mono, 35 ms fade-out so there is no click at the end, then gain set so every file has an RMS of -27 dBFS with the peak capped at -3 dBFS (a few brown takes end at -29 dB RMS because of that cap). Measured: no file is clipped or silent, the first transient is within 1-4 ms of the start (one soft take is 9 ms because of the low-pass), and the largest file is 12.4 KB.
