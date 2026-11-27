# StudyFlow launch film

A 60-second launch film for StudyFlow, built in code: real product screens recorded from the running
app, a seekable HTML composition (`window.seek(seconds)` draws any exact frame), a beat-synced
score, and a frame-exact render to MP4. Two cuts: 16:9 (1920×1080) and 9:16 (1080×1920).

Nothing in it is a mock-up. Every screen is the real app running on synthetic sample data
(`capture/sf-seed.mjs`: five subjects, ten weeks of sessions and this week’s plan, written to guest-mode localStorage), captured at 2× or 3× pixel density.

## Direction

- **Style:** dark keynote. Near-black stage, one brand accent, real UI floating in 3D with slow
  push-ins, one hero zoom per scene, whip transitions on the beat.
- **Structure:** hook (one bold number) → problem → reveal → three features → proof → name + URL.
- **Sound:** 120 BPM score, every cut on the beat, hits on the spoken numbers, voice-ducked mix
  normalized to −14 LUFS.

## Beat sheet

| Time | Beat | On screen | Voice |
|---|---|---|---|
| 0:00 | Hook | PLANNED TODAY 6h 00m · ACTUALLY STUDIED, digits rolling, never settling | “You planned six hours today. How many did you actually study?” |
| 0:04 | Problem | Three disconnected apps: Timer, Plans, Progress (“No data yet”) falling apart | “Timers in one app. Plans in another. Progress… nowhere.” |
| 0:08.5 | Reveal | Mark, StudyFlow, PLAN · FOCUS · REVIEW | “This is StudyFlow.” |
| 0:11.5 | Plan | Real weekly planner in 3D; highlight sweeps the days, lands on weekly progress | “Plan your week, subject by subject, with a goal for each one.” |
| 0:17 | Focus | Real smart timer on a phone: Pomodoro → Stopwatch on the word, then 52 minutes time-lapsed into 3 seconds | “When it’s time to focus, start the smart timer. Pomodoro, countdown, or stopwatch.” |
| 0:24 | Save | Real session-complete sheet with focus rating; weekly goal progress moves 59% → 62% | “Save the session with a focus rating, and every minute moves your goal.” |
| 0:30 | Stats | Statistics page rises; weekly trend; streak; activity | “Then see the whole picture. Weekly trends. Streaks. When you focus best…” |
| 0:36.5 | Where hours go | Time distribution + subject breakdown in depth | “…and where your hours really go.” |
| 0:41.5 | The wall | Every view in one 3D field, lit on the beat | (music) |
| 0:47 | Proof | The loop: Plan → Focus → Review → Repeat, a light orbiting it | “Plan. Focus. Review. Repeat.” |
| 0:53 | CTA | Mark, StudyFlow, “Deep work, measured.”, studyflow-v1r4v.vercel.app | “StudyFlow. Deep work, measured.” |

## Rebuild

From this folder, with the app running locally (see the app's own README):

```bash
npm install                      # also copies the self-hosted fonts into comp/fonts
# start the app on :5180 with placeholder VITE_FIREBASE_* values (guest mode, no network), then:
(cd capture && node sf-scenes.mjs && node sf-stills.mjs 1440 900 2 d && node cards.mjs sf)
pip install kokoro-onnx soundfile scipy
# Kokoro model files (Apache-2.0), from github.com/thewh1teagle/kokoro-onnx releases:
#   /opt/tts/kokoro-v1.0.onnx and /opt/tts/voices-v1.0.bin
# CC0 samples: git clone --depth 1 --filter=blob:none --sparse https://github.com/sonic-pi-net/sonic-pi /opt/samples/sonic-pi
#              (cd /opt/samples/sonic-pi && git sparse-checkout set etc/samples)
(cd audio && python3 vo.py studyflow && python3 onsets.py && python3 score.py studyflow)
npm run serve &                  # http://127.0.0.1:8777/comp/index.html?p=studyflow&ar=h  (ar=v for 9:16)
node render.mjs studyflow h --at 5,20,40          # spot-check frames -> out/check-a/
node render.mjs studyflow h && node render.mjs studyflow v   # -> out/*.mp4
```

Open `comp/index.html?p=studyflow&ar=h&t=30&still` to freeze any moment; drop `&still` to play.

## Credits and licences

- Voice: [Kokoro-82M](https://github.com/hexgrad/kokoro) (Apache-2.0), run offline via kokoro-onnx.
- Music and SFX: sequenced from the [Sonic Pi sample library](https://github.com/sonic-pi-net/sonic-pi/tree/main/etc/samples), all CC0 (public domain).
- Fonts: Inter, Instrument Serif, Plus Jakarta Sans (SIL OFL) via @fontsource.
- Built with Playwright (capture and render) and FFmpeg (encode).
