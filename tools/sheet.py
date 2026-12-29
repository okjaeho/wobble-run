import sys
from PIL import Image
out, w, *fs = sys.argv[1:]
w = int(w)
ims = [Image.open(f).convert('RGB') for f in fs]
ims = [i.resize((w, i.height * w // i.width)) for i in ims]
s = Image.new('RGB', (sum(i.width + 6 for i in ims), max(i.height for i in ims)), 'black')
x = 0
for i in ims: s.paste(i, (x, 0)); x += i.width + 6
s.save(out)
