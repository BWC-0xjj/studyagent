"""Offline build only. Reads the authored catalog, never any uploaded material."""
import sys
import json
import hashlib
import re
import subprocess
from pathlib import Path

import lameenc
import numpy as np
import pyopenjtalk

root = Path(__file__).resolve().parents[1]
dest = root / 'web' / 'audio'
dest.mkdir(exist_ok=True)
source = """const {catalog,lesson,variants}=require('./curriculum/lessons.js');
console.log(JSON.stringify(catalog.flatMap(l=>Array.from({length:variants},(_,v)=>lesson(l.id,v)))))"""
classroom = '--classroom' in sys.argv
if classroom:
    source = """const {catalog,lesson,variants}=require('./curriculum/lessons.js');
    const {classroomPlan}=require('./curriculum/classroom.js');
    const lines=catalog.flatMap(({id})=>Array.from({length:variants},(_,v)=>
      classroomPlan(lesson(id,v)).flatMap(s=>s.equation ? [s.line, s.line+' '+s.ask] : [s.line+' '+s.ask])).flat())
    console.log(JSON.stringify([...new Set(lines)].map(question=>({question}))))"""
tasks = json.loads(subprocess.check_output(['node','-e',source], cwd=root))

def reading(text):
    if classroom:
        text = text.replace('×','かける').replace('cm²','平方cm').replace('cm³','立方cm')
    text = re.sub(r'(\d+)/(\d+)', r'\2ぶんの\1',text)
    text = re.sub(r'(\d+)\s*：\s*(\d+)',r'\1たい\2',text)
    for key,value in [('平方cm','へいほうセンチメートル'),('立方cm','りっぽうセンチメートル'),('cm','センチメートル'),('g','グラム'),('（','かっこ、'),('）','、かっことじ、'),('＋','たす'),('÷','わる'),('㎡','へいほうメートル'),('km','キロメートル'),('mL','ミリリットル'),
                      ('m','メートル'),('L','リットル'),('%','パーセント'),('％','パーセント'),
                      ('何まい','なんまい'),('こずつ','個ずつ'),('何こ','なんこ')]:
        text=text.replace(key,value)
    text=re.sub(r'(\d)こ',r'\1個',text)
    return text.replace(' ','').replace('何m','なんメートル')

for item in tasks:
    if classroom:
        name = 'class-' + hashlib.sha256(item['question'].encode()).hexdigest()[:16] + '.mp3'
        if (dest/name).exists(): continue
    else:
        if len(sys.argv)>1 and item['id']<int(sys.argv[1]): continue
        name = f"{item['id']}-{item['v']}.mp3"
    pcm, rate = pyopenjtalk.tts(reading(item['question']),speed=0.93)
    encoder = lameenc.Encoder()
    encoder.set_in_sample_rate(rate)
    encoder.set_out_sample_rate(24000)
    encoder.set_channels(1)
    encoder.set_bit_rate(56)
    encoder.set_quality(3)
    pcm = (pcm * (26500/max(1,np.abs(pcm).max()))).astype('<i2')
    (dest/name).write_bytes(encoder.encode(pcm.tobytes())+encoder.flush())
    if classroom:
        with (dest/'README.md').open('a', encoding='utf8') as f:
            f.write(f"\n- {name}　{item['question']}\n")
    print(name,round(len(pcm)/rate,2),flush=True)
