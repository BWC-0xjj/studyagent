"""Read one validated teacher response from stdin, emit MP3 only. No files or network."""
import re
import sys
import lameenc
import numpy as np
import pyopenjtalk

def render(line):
    line = re.sub(r'(\d+)/(\d+)', r'\2ぶんの\1', line)
    for word, reading in [('cm³','立方センチメートル'), ('cm²','平方センチメートル'),
                          ('cm','センチメートル'), ('km','キロメートル'), ('mL','ミリリットル'),
                          ('m','メートル'), ('g','グラム'), ('％','パーセント'), ('%','パーセント'),
                          ('＋','たす'), ('÷','わる'), ('×','かける'), ('＝','イコール')]:
        line = line.replace(word, reading)
    pcm, rate = pyopenjtalk.tts(line, speed=0.93)
    encoder = lameenc.Encoder()
    encoder.set_in_sample_rate(rate)
    encoder.set_out_sample_rate(24000)
    encoder.set_channels(1)
    encoder.set_bit_rate(56)
    encoder.set_quality(3)
    pcm = (pcm * (26500/max(1,np.abs(pcm).max()))).astype('<i2')
    return encoder.encode(pcm.tobytes()) + encoder.flush()

if __name__ == '__main__':
    text = sys.stdin.buffer.read(2048).decode('utf-8')
    if 0 < len(text) <= 450:
        sys.stdout.buffer.write(render(text))
