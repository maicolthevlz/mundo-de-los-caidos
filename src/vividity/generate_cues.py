"""Render the original Vividity combat cues into playable PCM files."""
from math import sin
from pathlib import Path
import random
import struct
import sys
import wave

SOUNDS = Path(__file__).resolve().parent / "cues"
SOUNDS.mkdir(exist_ok=True)

# PCM recordings generated once. Distinct strikes have their own curves and
# timbres. Fight playback uses the existing sample mixer and volume settings.
SFX = {
 "crescent": (91,42,.43,2), "risingfang": (75,420,.38,1),
 "piledriver": (91,28,.60,2), "talon": (326,49,.44,1),
 "cross": (360,100,.32,2), "skydance": (225,575,.32,2), "backdraft": (514,115,.39,2),
 "arc": (466,130,.27,1), "coil": (155,538,.51,2), "chain": (422,160,.47,3),
 "thunderfall": (383,74,.5,2), "horizon": (89,236,.95,3),
 "edict": (164,320,.73,2), "heaven": (100,508,.59,3),
 "cataclysm": (52,218,1.24,4), "wolfAir": (146,49,.36,1),
 "flashAir": (504,214,.31,2), "divineAir": (349,62,.41,2), "divineDown": (84,38,.54,2),
 "ascend": (112,481,1.3,3), "descend": (527,72,.9,2),
 "wolf": (117,43,.26,1), "flash": (275,552,.23,2), "divine": (210,370,.30,2),
 "fangContact": (164,52,.15,1),
 "mercuryContact": (1240,410,.16,2),
 "heavenContact": (82,280,.29,3),
 "heelContact": (126,34,.21,1),
}
RATE = 22050
for seed,(name,(low,high,length,bursts)) in enumerate(SFX.items()):
    if sys.argv[1:] and name not in sys.argv[1:]:
        continue
    rand = random.Random(6385+seed)
    phase = 0.
    last = 0.
    frames = bytearray()
    for j in range(int(length*RATE)):
        t = j/RATE
        u = t/length
        burst = max(0, 1 - ((u*bursts+.04)%1)*2.1)**4
        f = (low+(high-low)*u**.7)*(1+sin(t*62)*.07)
        phase += 6.2831853*f/RATE
        noise = rand.uniform(-1,1)
        last = .59*last+.41*noise
        sweep = sin(phase)*.36+sin(phase*2.51)*.13+sin(phase*.49)*.12
        pressure = (min(1,u*18)*(1-u)**1.65) * (sweep*.55+last*.33 + burst*(.44*sweep+.7*noise))
        frames.extend(struct.pack("<h",round(max(-1,min(1,pressure))*23500)))
    with wave.open(str(SOUNDS/f"{name}.wav"),"wb") as output:
        output.setparams((1,2,RATE,0,"NONE","not compressed"))
        output.writeframes(frames)
