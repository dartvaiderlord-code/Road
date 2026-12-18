"""Static scenery for Terrikon, from Geofabrik 2014-01-01. Coordinates only."""
import osmium as o, struct, math, sys
from collections import Counter
bbox=o.osm.Box(36.5,46.75,40.5,50.25)
out=open(sys.argv[2] if len(sys.argv)>2 else 'scenery.bin','wb')
counts=Counter()
def writeVar(n):
 while n>=128:out.write(bytes([(n&127)|128]));n>>=7
 out.write(bytes([n]))
def pack(k,nodes,l=0):
 pts=[]
 for n in nodes:
  if not n.location.valid():return
  p=round(n.lon*1e6),round(n.lat*1e6)
  if not pts or p!=pts[-1]:pts.append(p)
 if pts and pts[-1]==pts[0]:pts.pop()
 if len(pts)<(2 if k in (7,8,9,10,11) else 3):return
 if not any(36500000<=x<=40500000 and 46750000<=y<=50250000 for x,y in pts):return
 counts[k]+=1
 out.write(struct.pack('<BBii',k,l,*pts[0]))
 writeVar(len(pts))
 for (x,y),(a,b) in zip(pts,pts[1:]):
  for d in (a-x,b-y):writeVar(2*d if d>=0 else -2*d-1)
def kind(t):
 b=t.get('building')
 if b and b not in ('no','demolished','construction','military','ruins','roof'):
  return 1
 if t.get('natural') in ('water','bay') or t.get('landuse') in ('reservoir','basin') or t.get('waterway') in ('riverbank','dock'):return 2
 if t.get('natural') in ('wood','scrub') or t.get('landuse') in ('forest','orchard'):return 3
 if t.get('leisure') in ('park','garden') or t.get('landuse') in ('grass','village_green','recreation_ground'):return 4
 if t.get('landuse') in ('residential','allotments','farmyard') or t.get('place')=='courtyard':return 5
 if t.get('amenity')=='parking' or t.get('area:highway') in ('parking','service','pedestrian'):return 6
def attrs(k,t):
 if k!=1:return 0
 b=t.get('building')
 style=1 if b in ('apartments','dormitory','residential') else 2 if b in ('shed','barn','garage','garages','hut','greenhouse') else 3 if b in ('retail','commercial','office','supermarket','shop') else 0
 try:h=min(51,max(0,round(float(t.get('building:levels','0').split(';')[0]))))
 except:h=0
 if not h:
  try:h=min(51,max(0,round(float(t.get('height','0').rstrip(' m'))/3.1)))
  except:h=0
 return style*64+h
def keyfilter():
 return o.filter.KeyFilter('building','landuse','natural','waterway','place','leisure','amenity','barrier','highway','area:highway')
f=o.FileProcessor(sys.argv[1]).with_locations().with_areas(keyfilter()).with_filter(o.filter.EntityFilter(o.osm.AREA|o.osm.WAY)).with_filter(keyfilter())
for obj in f:
 t=obj.tags
 if t.get('military') or t.get('landuse')=='military' or t.get('access') in ('military','restricted') or t.get('building')=='military':continue
 if obj.is_area():
  k=kind(t)
  if not k:continue
  for ring in obj.outer_rings():
   if not ring[0].location.valid() or not bbox.contains(ring[0].location):continue
   pack(k,ring,attrs(k,t))
   for hole in obj.inner_rings(ring):pack(16+k,hole)
 elif obj.is_way() and len(obj.nodes)>1 and obj.nodes[0].location.valid() and bbox.contains(obj.nodes[0].location):
  k=0
  if t.get('natural')=='tree_row' or t.get('barrier')=='hedge':k=7
  elif t.get('barrier') in ('fence','wall','retaining_wall'):k=8
  elif t.get('highway')=='service' and t.get('area')!='yes' and t.get('access') not in ('private','no','restricted','military'):k=9
  elif t.get('waterway') in ('river','canal','stream'):k=10
  elif t.get('highway') in ('footway','pedestrian','path','cycleway') and t.get('area')!='yes':k=11
  if k:pack(k,obj.nodes,1 if t.get('waterway') in ('river','canal') else 0)
out.close()
print(counts)
