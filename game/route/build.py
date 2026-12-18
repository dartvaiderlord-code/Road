"""Reproduce the example from the files listed in source.txt.
Requires extract.py to be run first. Dependencies: numpy, osmium.
"""
from explore import *
def sample_dem(roads):
 xys=np.array([p[1:] for r in roads for p in r])
 a,b=np.floor((xys.min(axis=0)-[37,48])*3600).astype(int)-[32,22]
 c,d=np.ceil((xys.max(axis=0)-[37,48])*3600).astype(int)+[32,22]
 raw=grid[3600-d:3601-b,a:c+1]
 if raw.min()<0 or raw.max()>1000: raise ValueError('Check elevation coverage')
 # Gaussian smoothing with physical sigma 25 m along each axis.
 g=raw
 for axis,m in [(0,30.9),(1,20.5)]:
  k=np.exp(-0.5*(np.arange(-5,6)*m/25)**2)
  g=np.apply_along_axis(lambda row:np.convolve(np.pad(row,(5,5),mode='edge'),k/k.sum(),'valid'),axis,g)
 g=np.round(g,1)
 h,w=g.shape
 west=37+a/3600
 north=48+d/3600
 def height(x,y):
  u=(x-west)*3600; v=(north-y)*3600
  i=int(u); j=int(v)
  return round(float((1-v+j)*((1-u+i)*g[j,i]+(u-i)*g[j,i+1])+(v-j)*((1-u+i)*g[j+1,i]+(u-i)*g[j+1,i+1])),1)
 return dict(west=west,north=north,w=w,h=h,step=1/3600,heights=g.ravel().tolist()),height
def sample_road(points,height):
 out=[]
 for a,b in zip(points,points[1:]):
  steps=math.ceil(dist(a,b)/20)
  for step in range(steps):
   t=step/steps
   x,y=(round(a[i]+t*(b[i]-a[i]),7) for i in [1,2])
   out.append([x,y,height(x,y)])
 n,x,y=points[-1]
 out.append([x,y,height(x,y)])
 return out
def make(name,lines,surfaces):
 dem,height=sample_dem(lines)
 ways=[sample_road(points,height) for points in lines]
 package=dict(name=name,source='© OpenStreetMap contributors · 2014 · Geofabrik / Mapzen · SRTM data courtesy of the U.S. Geological Survey',license='ODbL 1.0 · https://www.openstreetmap.org/copyright · https://opendatacommons.org/licenses/odbl/1-0/',roads=ways,dem=dem,surfaces=surfaces)
 for i,r in enumerate(lines):
  e=np.array(ways[i])[:,2]
  print(i,len(ways[i]),round(length(r)),min(e),max(e),round(max(abs(np.diff(e))/np.linalg.norm(np.diff(np.array(ways[i])[:,:2],axis=0)*[73700,111200],axis=1)),3))
  if i and not set(map(tuple,ways[i])).intersection(set(tuple(pt) for prev in ways[:i] for pt in prev)): raise ValueError('Unconnected branch')
 print('DEM',dem['w'],dem['h'])
 json.dump(package,open('example.json','w'),separators=(',',':'),ensure_ascii=False)
def road(id):return rmap[id][-1]
if __name__=='__main__':
 lines=[
  road(182199021)[::-1],
  road(44867372)[13:24],
  road(180955796)[::-1],
  road(180955799)[::-1],
  road(183885170)[::-1],
  road(182198963)[::-1],
  road(182198964)[::-1],
  road(182211379),
  road(180955814)[:6:-1],
  road(182199004)[:16:-1],
  road(183022753)[::-1],
  road(182211375),
  road(127508187),
  road(206994159)[::-1],
 ]
 make('Райгородок — Донецкое', lines, ['asphalt','asphalt','asphalt','gravel','dirt','dirt','gravel','dirt','dirt','gravel','dirt','dirt','asphalt','asphalt'])
 print('Total length',sum(map(length,lines)))
