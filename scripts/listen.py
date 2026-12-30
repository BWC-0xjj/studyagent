"""Recognize a short 16 kHz mono PCM answer locally. No temporary recording."""
import json
import sys
from pathlib import Path
import vosk
vosk.SetLogLevel(-1)
model = vosk.Model(str(Path(sys.prefix) / 'vosk-model-small-ja-0.22'))
speech = vosk.KaldiRecognizer(model, 16000)
pcm = sys.stdin.buffer.read(480000)
words = []
for i in range(0, len(pcm), 8000):
    if speech.AcceptWaveform(pcm[i:i+8000]):
        words.append(json.loads(speech.Result())['text'])
words.append(json.loads(speech.FinalResult())['text'])
sys.stdout.buffer.write(''.join(words).replace(' ', '').encode('utf-8'))
