"""Generate compact low-resolution relief for the offline atlas."""
import numpy as np,gzip
from pathlib import Path
bbox=(36.5,46.75,40.5,50.25)
west,south,east,north=bbox
width,height=2401,2101
pad=3
full=np.full(((height-1)*6+2*pad,(width-1)*6+2*pad),-999,dtype='i2')
for n in range(46,51):
 for e in range(36,41):
  name=f'N{n}E{e:03}.hgt.gz'
  z=np.frombuffer(gzip.open(name).read(),dtype='>i2').reshape((3601,3601))
  assert np.min(z)>-500
  y=round((north-n-1)*3600)+pad; x=round((e-west)*3600)+pad
  a,b=max(y,0),min(y+3601,len(full)); c,d=max(x,0),min(x+3601,full.shape[1])
  full[a:b,c:d]=z[a-y:b-y,c-x:d-x]
assert np.min(full)>-500
low=full.reshape((height,6,width,6)).mean(axis=(1,3))
assert low.max()<511
out=np.clip(np.round(low/2),0,255).astype('u1')
dest=Path('output')
dest.mkdir(exist_ok=True)
out.tofile(dest/'dem.bin')
print('Shape',out.shape,'elevation range',low.min(),low.max(),'compressed bytes',len(gzip.compress(out.tobytes())))
