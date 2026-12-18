"""Pack civilian road lines and Russian place labels. No road names, metadata, or current data."""
import json,struct,math
from pathlib import Path
bbox=[3650000,4675000,4050000,5025000]
west,south,east,north=bbox
P,R=json.load(open('lines.json'))
def contains(p):
 return west<=p[0]<=east and south<=p[1]<=north
def clip(a,b):
 if contains(a) and contains(b):return a,b
 f,g=0,1
 for i in (0,1):
  d=b[i]-a[i]
  lo=bbox[i];hi=bbox[i+2]
  if not d:
   if not lo<=a[i]<=hi:return
   continue
  v=(lo-a[i])/d;w=(hi-a[i])/d
  f=max(f,min(v,w));g=min(g,max(v,w))
  if f>=g:return
 return ([round(x+(y-x)*t) for x,y in zip(a,b)] for t in (f,g))
def pieces(pts):
 line=[]
 for p,q in zip(pts,pts[1:]):
  cut=clip(p,q)
  if cut:
   a,b=cut
   if a==b:continue
   if line and a!=line[-1]:
    yield line
    line=[]
   if not line:line.append(a)
   line.append(b)
  elif line:
   yield line
   line=[]
 if line:yield line
dest=Path('output')
dest.mkdir(exist_ok=True)
roads=[(t,p) for t,pts in R for p in pieces(pts)]
# Major roads precede local lines for low-zoom rendering.
roads.sort(key=lambda r:r[0])
with open(dest/'roads.bin','wb') as out:
 for t,pts in roads:
  out.write(struct.pack('<BH',t,len(pts)))
  for x,y in pts:
   assert contains((x,y))
   out.write(struct.pack('<II',x,y))
P.sort(key=lambda p:(p[3],-p[5],p[2] or ''))
towns=[p[:4] for p in P if p[2]]
json.dump(towns,open(dest/'towns.json','w'),separators=(',',':'),ensure_ascii=False)
print('Lines',len(roads),'Vertices',sum(len(p) for t,p in roads),'Towns',len(towns))
print('Types',[(t,sum(k==t for k,p in roads)) for t in range(4)])
print('Top',towns[:12])
print('Length',sum(math.hypot((b[0]-a[0])*1.1132*math.cos(math.radians(a[1]/1e5)),(b[1]-a[1])*1.11193) for _,p in roads for a,b in zip(p,p[1:]))/1000)
