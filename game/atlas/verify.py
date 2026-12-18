"""Read the deployed file formats, verify geometry bounds and sample coverage."""
import math,struct,json,gzip
from collections import Counter
from pathlib import Path
import numpy as np
dest=Path('output')
dem=np.fromfile(dest/'dem.bin','u1').reshape(2101,2401)
towns=json.load(open(dest/'towns.json'))
assert 3137==len(towns)
roads=(dest/'roads.bin').read_bytes()
pos=0
counts=Counter()
lines=[]
while pos<len(roads):
 k,n=struct.unpack_from('<BH',roads,pos); pos+=3
 assert k in range(4) and n>=2
 counts[k]+=1
 p=np.frombuffer(roads,dtype='<u4',offset=pos,count=n*2).reshape(-1,2)
 pos+=8*n
 lines.append(p)
assert pos==len(roads)
assert sum(counts.values())==55117
xy=np.concatenate(lines)/1e5
lon,lat=xy.T
assert 36.5<=lon.min()<lon.max()<=40.5
assert 46.75<=lat.min()<lat.max()<=50.25
ix=np.round((lon-36.5)*600).astype(int);iy=np.round((50.25-lat)*600).astype(int)
z=dem[iy,ix]*2.0
print('DEM on roads, metres:',np.quantile(z,[0,.1,.5,.9,1]))
assert len(xy)==562910
for x,y,name,r in towns[:12]:
 dsq=((lon-x)*73700)**2+((lat-y)*111200)**2
 print(name,round(np.sqrt(dsq.min())),'m to nearest vertex, height',z[dsq.argmin()])
 assert dsq.min()<1000**2
print('Aggregate file bytes',sum(p.stat().st_size for p in dest.glob('*')))
print('Aggregate gzip bytes',sum(len(gzip.compress(p.read_bytes(),compresslevel=5)) for p in dest.glob('*')))
