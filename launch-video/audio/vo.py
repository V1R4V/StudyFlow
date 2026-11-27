# Offline narration with Kokoro (Apache-2.0 model). "Vyaya" is forced to /vjˈɑːjə/ = "Vya-ya".
import json, sys, soundfile as sf, numpy as np
from kokoro_onnx import Kokoro
from kokoro_onnx.tokenizer import Tokenizer
k = Kokoro('/opt/tts/kokoro-v1.0.onnx', '/opt/tts/voices-v1.0.bin'); tok = Tokenizer()
VYAYA = 'vjˈɑːjə'
LINES = {
 'vyaya': ('af_heart', 1.0, [
  ('hook',  'Four seventy-five. Eighteen eighty-four. Thirty-seven thirty-six.'),
  ('prob',  'By the end of the month, it’s all just… gone.'),
  ('meet',  'Meet Vyaya.'),
  ('log',   'Logging a purchase takes seconds. Your regulars are one tap away.'),
  ('asst',  'Or skip the typing. Tell the assistant what you bought, drop in a screenshot, and it drafts every entry for you to approve.'),
  ('viz1',  'Then watch your money come to life.'),
  ('viz2',  'Follow every dollar, from where it came in, to where it went.'),
  ('viz3',  'Break it down by category. In three dimensions.'),
  ('viz4',  'Month by month. Day by day.'),
  ('proof', 'Six months of spending, read in a single glance.'),
  ('cta',   'Vyaya. Know where your money goes.'),
 ]),
 'studyflow': ('af_bella', 1.0, [
  ('hook',  'You planned six hours today.'),
  ('hook2', 'How many did you actually study?'),
  ('prob',  'Timers in one app. Plans in another. Progress… nowhere.'),
  ('meet',  'This is StudyFlow.'),
  ('plan',  'Plan your week, subject by subject, with a goal for each one.'),
  ('focus', 'When it’s time to focus, start the smart timer. Pomodoro, countdown, or stopwatch.'),
  ('save',  'Save the session with a focus rating, and every minute moves your goal.'),
  ('stats1','Then see the whole picture.'),
  ('stats2','Weekly trends. Streaks. When you focus best, and where your hours really go.'),
  ('proof', 'Plan. Focus. Review. Repeat.'),
  ('cta',   'StudyFlow. Deep work, measured.'),
 ]),
}
def phon(text):
    parts = text.split('Vyaya')
    ph = [tok.phonemize(p, 'en-us') if p.strip() else '' for p in parts]
    out = ph[0]
    for p, raw in zip(ph[1:], parts[1:]):
        sep = ' ' if out and not out.endswith(' ') else ''
        out += sep + VYAYA + ('' if raw[:1] in '.,!?' else ' ') + p
    return out
prod = sys.argv[1]; voice, speed, lines = LINES[prod]; meta = []
for key, text in lines:
    ph = phon(text)
    s, sr = k.create(ph, voice=voice, speed=speed, lang='en-us', is_phonemes=True)
    # trim leading/trailing near-silence
    a = np.abs(s); idx = np.where(a > 0.01)[0]; s = s[max(0, idx[0]-240): idx[-1]+2400]
    sf.write(f'{prod}-{key}.wav', s, sr); meta.append({'key': key, 'text': text, 'phonemes': ph, 'dur': round(len(s)/sr, 3)})
    print(key, round(len(s)/sr, 2), ph)
json.dump(meta, open(f'{prod}-vo.json', 'w'), indent=1)
